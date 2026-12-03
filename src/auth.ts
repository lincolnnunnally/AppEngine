import NextAuth from "next-auth";
import PostgresAdapter from "@auth/pg-adapter";
import { Pool as NeonPool } from "@neondatabase/serverless";
import type { Pool as PgPool } from "pg";
import { getPgPool, isNeonUrl, sqlForUrl } from "@/lib/db/postgres";
import { headers } from "next/headers";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { getAuthSecret } from "@/lib/auth/config";
import { normalizeSignInEmail, resolveAuthEmailFrom } from "@/lib/auth/email";
import { generateSignInCode, signInEmail, SIGN_IN_CODE_MAX_AGE_SECONDS } from "@/lib/auth/sign-in-code";
import { githubProfile } from "@/lib/auth/github-profile";
import { hostFromHeader, isAllowedAuthOrigin, sessionCookieDomainForHost } from "@/lib/auth/hosts";
import { resolveRoleForSessionUser } from "@/lib/auth/roles";

type RoleSql = NonNullable<NonNullable<Parameters<typeof resolveRoleForSessionUser>[1]>["sql"]>;
import { toClientSession } from "@/lib/auth/session";
import { getConfiguredDatabaseUrl } from "@/lib/engine/local-mode";

// Two production hosts share this deploy. A pinned AUTH_URL makes every
// callback (and the verify-request page) jump to the factory — which drops
// the PKCE cookie issued on the desk and 500s the login.
function unpinAuthUrl() {
  process.env.AUTH_TRUST_HOST = "true";
  if (!process.env.APP_ENGINE_PUBLIC_ORIGIN && process.env.AUTH_URL) {
    process.env.APP_ENGINE_PUBLIC_ORIGIN = process.env.AUTH_URL;
  }
  delete process.env.AUTH_URL;
  delete process.env.NEXTAUTH_URL;
}

// Providers are built from configured credentials, so each one is dormant until
// its env vars exist — adding the keys (and, for the magic-link, a database) turns
// it on with no code change. Consumer-friendly options first (Google, email link);
// GitHub stays as a secondary/owner option.
function buildProviders(databaseUrl?: string) {
  const providers = [];

  if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
    providers.push(
      Google({ clientId: process.env.AUTH_GOOGLE_ID, clientSecret: process.env.AUTH_GOOGLE_SECRET })
    );
  }

  // Passwordless email magic-link. Requires the database adapter (it stores the
  // verification token), so it only activates when a database URL is also present.
  const emailFrom = resolveAuthEmailFrom();
  if (databaseUrl && process.env.AUTH_RESEND_KEY && emailFrom) {
    providers.push(
      Resend({
        apiKey: process.env.AUTH_RESEND_KEY,
        from: emailFrom,
        normalizeIdentifier(identifier) {
          return normalizeSignInEmail(identifier) ?? identifier;
        },
        // The token is a short code the email also shows, so a phone whose mail
        // app opens links in its own browser can type it into Safari instead
        // (/signin/check-email → /signin/code). See lib/auth/sign-in-code.ts.
        maxAge: SIGN_IN_CODE_MAX_AGE_SECONDS,
        generateVerificationToken: () => generateSignInCode(),
        async sendVerificationRequest({ identifier, url, provider, token }) {
          const { subject, text, html } = signInEmail({ url, host: new URL(url).host, code: token });
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${provider.apiKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({ from: provider.from, to: identifier, subject, text, html })
          });
          if (!res.ok) throw new Error("Resend error: " + JSON.stringify(await res.json()));
        }
      })
    );
  }

  // Existing GitHub OAuth App only. redirect_uri is host +
  // /api/auth/callback/github. OWNER STEP registers factory + desk only —
  // see PRODUCTION_GITHUB_OAUTH_CALLBACK_URLS. we-succeed is not soft-launch.
  if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
    providers.push(
      GitHub({
        clientId: process.env.AUTH_GITHUB_ID,
        clientSecret: process.env.AUTH_GITHUB_SECRET,
        // profile() loads /user/emails and keeps a verified address only.
        // Throwing here is the Auth.js reject path: no session is opened.
        profile: githubProfile
      })
    );
  }

  return providers;
}

async function sessionCookies() {
  if (process.env.NODE_ENV !== "production") {
    return undefined;
  }

  let host = "";

  try {
    host = hostFromHeader((await headers()).get("host"));
  } catch {
    host = "";
  }

  // Share the session across factory + desk on unitedundergod.org. Leftover-preview
  // and other Vercel hosts must stay host-only — a pinned .unitedundergod.org
  // Domain is rejected by the browser on *.vercel.app and the magic-link session
  // never sticks.
  const domain = sessionCookieDomainForHost(host);

  return {
    sessionToken: {
      name: "__Secure-authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: true,
        ...(domain ? { domain } : {})
      }
    }
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(async () => {
  unpinAuthUrl();
  const databaseUrl = getConfiguredDatabaseUrl();
  const sessionCookie = await sessionCookies();

  return {
    // Supabase (where the dashboard lives) goes through `pg`; Neon keeps its own driver.
    adapter: databaseUrl ? PostgresAdapter(isNeonUrl(databaseUrl) ? (new NeonPool({ connectionString: databaseUrl }) as unknown as PgPool) : getPgPool(databaseUrl)) : undefined,
    secret: getAuthSecret(),
    trustHost: true,
    providers: buildProviders(databaseUrl),
    pages: { signIn: "/signin", verifyRequest: "/signin/check-email", error: "/signin" },
    ...(sessionCookie ? { cookies: sessionCookie } : {}),
    callbacks: {
      async redirect({ url, baseUrl }) {
        try {
          const target = new URL(url, baseUrl);
          if (target.origin === new URL(baseUrl).origin || isAllowedAuthOrigin(target.origin)) {
            return `${target.origin}${target.pathname}${target.search}${target.hash}`;
          }
        } catch {
          // Fall through to the request origin.
        }
        return baseUrl;
      },
      async session({ session, user }) {
        if (session.user) {
          // The database handle is passed in from here (server only): roles.ts is
          // also bundled into browser code, where `pg` cannot load.
          session.user.role = await resolveRoleForSessionUser(
            {
              id: user?.id,
              email: session.user.email || user?.email,
              role: user?.role
            },
            { sql: databaseUrl ? (sqlForUrl(databaseUrl) as unknown as RoleSql) : undefined }
          );
        }
        // Return a whitelisted shape, never the raw `session` object. With the
        // database-session strategy that object is the AdapterSession row and
        // carries the sessionToken/userId, which must not reach the JSON body of
        // GET /api/auth/session (see src/lib/auth/session.ts).
        return toClientSession(session, user);
      }
    }
  };
});

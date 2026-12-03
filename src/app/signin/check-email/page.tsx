import { cookies } from "next/headers";
import { isDashboardRequest } from "@/lib/auth/hosts";
import { normalizeSignInEmail } from "@/lib/auth/email";
import { SIGN_IN_EMAIL_COOKIE } from "@/lib/auth/sign-in-code";

export const dynamic = "force-dynamic";

// After the email goes out. The code box is for phones: a mail app opens the
// link in its own built-in browser and signs you in there, not in Safari or
// Chrome. Typing the code here signs in THIS browser (lib/auth/sign-in-code.ts).
export default async function CheckEmailPage({
  searchParams
}: {
  searchParams?: Promise<{ error?: string | string[] }>;
}) {
  const desk = await isDashboardRequest();
  const params = searchParams ? await searchParams : undefined;
  const badCode = params?.error === "code";
  const email = normalizeSignInEmail((await cookies()).get(SIGN_IN_EMAIL_COOKIE)?.value) ?? "";

  return (
    <main className={desk ? "desk-auth" : "soft-launch"}>
      {desk ? <div className="desk-auth-glow" aria-hidden="true" /> : null}
      <section className={desk ? "desk-auth-card" : "soft-launch-panel"}>
        {desk ? (
          <div className="desk-auth-brand">
            <span className="desk-mark" aria-hidden="true">
              U
            </span>
            <span>
              United Under God
              <small>the businesses</small>
            </span>
          </div>
        ) : (
          <p className="soft-launch-kicker">AppEngine — app builder</p>
        )}
        <h1>Check your email</h1>
        <p>
          We sent a sign-in code{email ? ` to ${email}` : ""}. Type it below to sign in on this browser. On a phone, this
          is the way to go: tapping the link in a mail app often signs you in inside the mail app instead.
        </p>

        {badCode ? (
          <p className="signin-error" role="alert">
            That doesn&apos;t look like the code from the email. It&apos;s 8 letters and numbers, like ABCD-EFGH.
          </p>
        ) : null}

        <form className="signin-email" action="/signin/code" method="post">
          {email ? (
            <input type="hidden" name="email" value={email} />
          ) : (
            <>
              <label className="signin-label" htmlFor="signin-code-email">
                Email you used
              </label>
              <input
                id="signin-code-email"
                className={desk ? "desk-input" : "convo-input signin-input"}
                type="email"
                name="email"
                required
                autoComplete="email"
              />
            </>
          )}
          <label className="signin-label" htmlFor="signin-code">
            Sign-in code
          </label>
          <input
            id="signin-code"
            className={desk ? "desk-input signin-code" : "convo-input signin-input signin-code"}
            type="text"
            name="code"
            required
            placeholder="ABCD-EFGH"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={12}
          />
          <button className={desk ? "desk-btn desk-btn-primary signin-full" : "soft-launch-action signin-full"} type="submit">
            Sign in
          </button>
        </form>

        <p>The code and the link work once and expire in an hour.</p>
        <a className={desk ? "signin-secondary" : "soft-launch-action"} href="/signin">
          Use a different email
        </a>
      </section>
    </main>
  );
}

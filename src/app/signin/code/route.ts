import type { NextRequest } from "next/server";
import { normalizeSignInEmail } from "@/lib/auth/email";
import { normalizeSignInCode, SIGN_IN_EMAIL_COOKIE } from "@/lib/auth/sign-in-code";

// The typed sign-in code (from /signin/check-email). The code is the Auth.js
// verification token, so this hands it to the same callback the emailed link
// opens; Auth.js checks it, uses it up, and signs this browser in.
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const code = normalizeSignInCode(form.get("code"));
  const email = normalizeSignInEmail(form.get("email") || request.cookies.get(SIGN_IN_EMAIL_COOKIE)?.value);

  if (!code || !email) {
    return seeOther("/signin/check-email?error=code");
  }

  return seeOther(`/api/auth/callback/resend?${new URLSearchParams({ token: code, email })}`);
}

// A relative Location keeps the browser on the host it is on (desk or
// factory), whatever host the server thinks it is behind.
function seeOther(path: string) {
  return new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatSignInCode,
  generateSignInCode,
  normalizeSignInCode,
  SIGN_IN_CODE_ALPHABET,
  SIGN_IN_CODE_LENGTH,
  signInEmail
} from "./sign-in-code.ts";

describe("sign-in code", () => {
  it("issues 8 characters with no look-alikes", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateSignInCode();
      assert.equal(code.length, SIGN_IN_CODE_LENGTH);
      assert.match(code, /^[A-HJKMNP-Z2-9]+$/);
    }
    assert.ok(!/[01IOL]/.test(SIGN_IN_CODE_ALPHABET));
  });

  it("never favours a letter: bytes past the last full alphabet are thrown away", () => {
    let calls = 0;
    const code = generateSignInCode((bytes) => {
      calls++;
      bytes.fill(calls === 1 ? 255 : 0); // 255 is past 248, the cut-off for 31 letters
      return bytes;
    });
    assert.equal(code, "AAAAAAAA");
    assert.equal(calls, 2);
  });

  it("reads back what a person types, in any case, with or without the dash", () => {
    assert.equal(normalizeSignInCode("abcd-efgh"), "ABCDEFGH");
    assert.equal(normalizeSignInCode(" ABCD EFGH "), "ABCDEFGH");
    assert.equal(normalizeSignInCode("ABCDEFGH"), "ABCDEFGH");
    assert.equal(normalizeSignInCode("ABCD-EFG"), undefined);
    assert.equal(normalizeSignInCode("ABCD-EFG0"), undefined);
    assert.equal(normalizeSignInCode(null), undefined);
  });

  it("shows the code as ABCD-EFGH, in the subject and before the link", () => {
    assert.equal(formatSignInCode("ABCDEFGH"), "ABCD-EFGH");
    const mail = signInEmail({ url: "https://dashboard.unitedundergod.org/api/auth/callback/resend?token=ABCDEFGH&email=a%40b.co", host: "dashboard.unitedundergod.org", code: "ABCDEFGH" });
    assert.match(mail.subject, /ABCD-EFGH/);
    assert.ok(mail.text.indexOf("ABCD-EFGH") < mail.text.indexOf("https://"));
    assert.match(mail.html, /token=ABCDEFGH&amp;email=a%40b\.co/);
    assert.match(mail.text, /expire in 60 minutes/);
  });
});

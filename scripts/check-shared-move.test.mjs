import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveProblems } from './check-shared-move.mjs';

const client = { file: 'src/lib/shared-mail.ts', text: 'const URL = "https://x.supabase.co/functions/v1/shared-email/v1/send";' };
const direct = 'await fetch("https://api.resend.com/emails");';
const check = (files, own) => moveProblems({ capability: 'email', files, own });

test('an app that only calls the provider itself fails', () => {
  const problems = check([{ file: 'src/lib/mail.ts', text: direct }]);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /Nothing in this app calls the shared service/);
  assert.match(problems[1], /src\/lib\/mail\.ts still goes around it/);
});

test('its own sender may stay as the backup beside the client, in TypeScript and Python', () => {
  assert.deepEqual(check([client, { file: 'src/lib/mail.ts', text: `import { sendShared } from "@/lib/shared-mail";\n${direct}` }]), []);
  assert.deepEqual(check([client, { file: 'src/lib/mail.ts', text: `import { sendShared } from "./shared-mail.ts";\n${direct}` }]), []);
  const py = { file: 'backend/shared_mail.py', text: client.text };
  assert.deepEqual(check([py, { file: 'backend/mail.py', text: `from .shared_mail import send\n${direct}` }]), []);
});

test('a second sender someone forgot fails, unless it stays on purpose with a reason', () => {
  const files = [client, { file: 'src/lib/alerts.ts', text: direct }];
  assert.match(check(files)[0], /alerts\.ts/);
  assert.match(check(files, { 'src/lib/alerts.ts': 'later' })[0], /alerts\.ts/);
  assert.deepEqual(check(files, { 'src/lib/alerts.ts': 'reports that the shared database is down' }), []);
  assert.match(check([client], { 'src/gone.ts': 'reports that the shared database is down' })[0], /not in this app/);
});

test('tests are not senders, and an unknown service says so', () => {
  assert.deepEqual(check([client, { file: 'src/lib/mail.test.ts', text: direct }]), []);
  assert.match(moveProblems({ capability: 'crm', files: [] })[0], /no client pattern/);
});

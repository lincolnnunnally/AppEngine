// The page behind the "Unsubscribe" link in email sent by the shared email service
// (source-of-truth/shared-email.md). Opening it stops nothing: mail scanners open links. The button does.
export const metadata = {
  title: "Stop these emails",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const
};

const SERVICE = "https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/shared-email";

export default async function EmailStopPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = typeof params.t === "string" && /^[0-9a-f]{48}$/.test(params.t) ? params.t : "";
  const done = params.r === "done";

  return (
    <main className="shell help-shell">
      <section className="panel legal">
        <h1 className="dx-display">
          {done ? "You're unsubscribed" : token ? "Stop these emails?" : "That link didn't work"}
        </h1>
        {done ? (
          <p>We won&apos;t send you news or offers, from this app or our others. Receipts and answers to you still come.</p>
        ) : token ? (
          <>
            {params.r === "retry" ? <p role="alert">That didn&apos;t save. Please try again.</p> : null}
            <p>
              Press the button and we&apos;ll stop sending you news and offers, from this app and our others. Receipts
              and answers to you still come.
            </p>
            <form method="post" action={`${SERVICE}/u/${token}?page=1`}>
              <button className="button primary" type="submit">Unsubscribe</button>
            </form>
          </>
        ) : (
          <p>It may be old or cut short. Reply to the email and ask us to stop, and we will.</p>
        )}
      </section>
    </main>
  );
}

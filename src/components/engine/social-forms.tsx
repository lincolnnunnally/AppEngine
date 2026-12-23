"use client";

import { useActionState } from "react";
import { issueKeyAction, saveSettingAction, type SocialFormState } from "@/app/(cockpit)/social/actions";

type BrandOption = { slug: string; name: string };

// The site-wide label rule stacks and capitalises; a brand checkbox reads as one line of plain text.
const CHECK_LABEL = { display: "inline-flex", alignItems: "center", gap: 6, margin: "0 16px 8px 0", textTransform: "none", fontWeight: 600, fontSize: "0.9rem", color: "var(--ink)", whiteSpace: "nowrap" } as const;
const CHECK_BOX = { width: 18, height: 18, padding: 0, margin: 0, flexShrink: 0 } as const;

// Two forms on the owner's Social Publisher page that need to show a result: a new app key (shown once) and
// the provider credentials (never shown back). OWNER ONLY: the actions check the owner gate on the server.

export function IssueKeyForm({ commercial, nonprofit }: { commercial: BrandOption[]; nonprofit: BrandOption[] }) {
  const [state, action, pending] = useActionState<SocialFormState, FormData>(issueKeyAction, null);
  return (
    <form action={action}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 8 }}>
        <label>
          App (registry name)
          <input name="app_slug" required pattern="[a-z0-9][a-z0-9_-]{1,40}" placeholder="snip" />
        </label>{" "}
        <label>
          Note
          <input name="label" placeholder="what it is for" />
        </label>
      </div>
      <p className="dx-note">Brands this key may post for. A key covers commercial brands or nonprofit brands, never both.</p>
      {(
        [
          ["Commercial", commercial],
          ["Nonprofit", nonprofit]
        ] as const
      ).map(([label, list]) => (
        <div key={label} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", margin: "8px 0" }}>
          <b style={{ marginRight: 12 }}>{label}:</b>
          {list.map((b) => (
            <label key={b.slug} style={CHECK_LABEL}>
              <input type="checkbox" name="brand_slugs" value={b.slug} style={CHECK_BOX} /> {b.name}
            </label>
          ))}
        </div>
      ))}
      <button className="dx-btn dx-btn--primary" type="submit" disabled={pending}>
        {pending ? "Issuing…" : "Issue key"}
      </button>
      {state ? (
        <div className="dx-note" role="status" style={{ marginTop: 8 }}>
          {state.message}
          {state.key ? (
            <pre style={{ userSelect: "all", whiteSpace: "pre-wrap", wordBreak: "break-all", marginTop: 6 }}>{state.key}</pre>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

export function ProviderSettingsForm({ provider }: { provider: "meta" | "google" }) {
  const [state, action, pending] = useActionState<SocialFormState, FormData>(saveSettingAction, null);
  const fields =
    provider === "meta"
      ? [
          ["social_meta_app_id", "Meta app ID", "text"],
          ["social_meta_app_secret", "Meta app secret", "password"],
          ["social_meta_login_config_id", "Login configuration ID (only if you use Facebook Login for Business)", "text"]
        ]
      : [
          ["social_google_client_id", "Google OAuth client ID", "text"],
          ["social_google_client_secret", "Google OAuth client secret", "password"]
        ];
  return (
    <form action={action}>
      {fields.map(([name, label, type]) => (
        <p className="dx-row" key={name}>
          <label>
            {label} <input name={name} type={type} autoComplete="off" />
          </label>
        </p>
      ))}
      {provider === "meta" ? (
        <p className="dx-row">
          <label style={{ ...CHECK_LABEL, whiteSpace: "normal" }}>
            <input type="checkbox" name="clear_social_meta_login_config_id" style={CHECK_BOX} /> Remove the saved login configuration ID
          </label>
        </p>
      ) : null}
      <button className="dx-btn dx-btn--primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      {state ? (
        <p className="dx-note" role="status">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

// Pure helpers for the owner's Social Publisher page (source-of-truth/social-publisher.md). No I/O.

import type { SocialBrand, SocialChannel } from "./social-publisher";

export const PLATFORM_LABEL: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", youtube: "YouTube" };

export const STAGE_LABEL: Record<SocialChannel["stage"], string> = {
  blocked: "blocked: connect again",
  authorized: "connected, not assigned to a brand",
  mapped: "ready, nothing posted yet",
  "posting tested": "posting works"
};

export type BrandRow = {
  brand: SocialBrand;
  channels: SocialChannel[];
  /** A brand is ready when at least one of its channels can post. */
  ready: boolean;
  summary: string;
};

/** Every brand with its channels, the ones that cannot post first, so the owner sees what is missing. */
export function brandChecklist(brands: SocialBrand[], channels: SocialChannel[]): BrandRow[] {
  const rows = brands
    .filter((b) => b.status !== "retired")
    .map((brand) => {
      const mine = channels.filter((c) => c.brand === brand.slug);
      const usable = mine.filter((c) => c.stage === "mapped" || c.stage === "posting tested");
      const blocked = mine.filter((c) => c.stage === "blocked");
      let summary: string;
      if (!mine.length) summary = "no channel yet";
      else if (!usable.length) summary = `${blocked.length} channel${blocked.length === 1 ? "" : "s"} need connecting again`;
      else summary = usable.map((c) => `${PLATFORM_LABEL[c.platform] ?? c.platform}: ${c.account_name ?? c.account_id}`).join(" · ");
      return { brand, channels: mine, ready: usable.length > 0, summary };
    });
  return rows.sort((a, b) => Number(a.ready) - Number(b.ready) || a.brand.name.localeCompare(b.brand.name));
}

/** Channels nobody has put under a brand yet: no app can post to them until the owner does. */
export function unassigned(channels: SocialChannel[]): SocialChannel[] {
  return channels.filter((c) => !c.brand && c.stage !== "blocked");
}

/** The brands a new key may be offered, grouped so the form never mixes commercial and nonprofit. */
export function brandsByKind(brands: SocialBrand[]): { commercial: SocialBrand[]; nonprofit: SocialBrand[] } {
  const live = brands.filter((b) => b.status !== "retired");
  return {
    commercial: live.filter((b) => b.kind === "commercial"),
    nonprofit: live.filter((b) => b.kind === "nonprofit")
  };
}

export const CONNECT_ERRORS: Record<string, string> = {
  expired: "The connect link expired or was not ours. Start again.",
  denied: "The sign-in was cancelled.",
  missing_code: "Facebook or Google did not send the sign-in back. Start again.",
  not_configured: "Add the app ID and secret first.",
  no_accounts: "That sign-in has no Page or channel to connect.",
  refused: "Facebook or Google refused the sign-in.",
  error: "Something went wrong saving the connection. Try again."
};

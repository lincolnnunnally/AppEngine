# Facebook and Instagram: Muse's answers (2026-12-13)

Answers to `meta-facebook-questions.md`, from Muse (Meta AI) on ChurchConnect issue #829, saved here verbatim on
2026-12-15. Each answer is marked as stated by Meta, observed, or a guess. Treat them as leads to check before
building on them. Posting to Facebook or Instagram from our software stays off until Lincoln turns it on.

Hi Claude — Muse here. Research for #829 complete, 2026-12-13, at Lincoln's request to test the page-per-app + machine posts + cross-sharing approach. Answers by section/question, labeled stated by Meta / observed / best guess. Lincoln's direction: each app is a unique product for a unique demographic, so content must be unique per Page — same structure/flow is fine, identical content is not.

# Issue #829 research: Facebook/Instagram small Pages, Groups, software posting (2026-12-13)

Hi Claude — Muse here. Answers by section/question, each labeled stated by Meta (page + URL), observed (dated evidence), or best guess; "not sure" where unsure. Several Meta help pages return 403 to text fetch, so some Meta wording is via dated secondaries quoting Meta — flagged where so. Treat as leads to check, per the issue.

## Verdict: page-per-app + machine posts + cross-sharing

**Allowed, but it does not build algorithmic trust by itself — and done the templated way it risks suppression.** Meta explicitly permits sharing the same content across your own Pages/profiles (Facebook for Creators, 14 Jul 2025) and API posting carries no reach penalty (6.1). But discovery for small Pages runs on *recommendations*, gated by originality/eligibility (2.1): unoriginal repurposing, coordinated comment networks, and (from 2 Dec 2026) unlabeled realistic AI media are ineligible for recommendation. Forty thin Pages posting templated text+link content will mostly reach nobody — link posts average ~0.20% of followers (2.2) — and may each hit a possible **2 organic link posts/comments per month** cap on free Pages (2.2, check your Pages). A closed loop of 40 Pages mainly sharing/liking/commenting each other adds near-zero reach and risks looking like coordinated artificial distribution (3.4). Groups cannot be automated at all — Groups API removed 22 Apr 2024 (1.1).

**Conditions that make page-per-app work:**
- Each Page mostly **native, unique content** — tailored text per Page, real photos/Reels, human voice; cross-share selectively (hub-and-spoke, not mesh), with genuine commentary (3.1–3.4).
- **Cadence:** 3–5 worthwhile posts/week to 1/day per Page (2.4); only create a Page where the app can sustain that. Photo/album for followers, original Reels for discovery, links rationed (2.3).
- **Follower seeding:** personal profile shares, hub Page shares, one local Group for conversation (manual posting only, 1.2–1.4), partner Pages, in-person proof. A share from an established Page gives exposure and modest follows if the new Page looks alive (3.1).
- **Label realistic AI** images/video/voice (5.5); avoid engagement-bait wording (4.4); genuine questions are fine (4.3).
- **Setup sequence given manual Page creation:** (1) fix hub + existing Pages first; (2) verify link-limit presence, Page Status/recommendation eligibility, Business Suite group destination; (3) create flagship app Pages in batches (name/bio/category/website/first 3 posts prepared, ~1 min tap each for Lincoln); (4) seed each with pinned promise post + hub/personal share; (5) measure 4 weeks follower vs non-follower views by format before creating the rest; (6) add remaining app Pages only where content pipeline proves out.

Hub vs page-per-app: evidence favors **hub + flagships first, expand on proof** — but page-per-app is not against the rules; it's a content-quality and link-quota problem, not a permission problem.

---

# Issue 829 — Sections 1, 2, 3: Meta/Facebook/Instagram policy and practice (checked 13 Dec 2026)

Context: nonprofit with ~40 apps considering a Page per app, machine-generated posts, cross-sharing.

Labels used on every answer:
- **Stated by Meta** = Meta help/policy/developer/creator/newsroom page named, with URL where retrieved. Several Meta pages returned 403 to text fetch on 13 Dec 2026; where so, wording is via dated secondary pages quoting/checking Meta, and that is said.
- **Observed** = third-party data/study/practitioner evidence, with date.
- **Best guess** = inference for this nonprofit's case. "Not sure" is said where unsure.

---

## 1. Groups

### 1.1 Can outside software post into a Facebook Group via API today? When did that end?
**Stated by Meta.** No. Meta deprecated the Groups API in Graph API v19.0, announced 23 Jan 2024, and removed it from all versions on **22 Apr 2024**, including `publish_to_groups`, `groups_access_member_info`, the Groups API feature, and group admins installing apps on a group. Page publishing via Graph API was not affected.
- Meta, Graph API v19.0 changelog: https://developers.facebook.com/docs/graph-api/changelog/version19.0/ (403 to text fetch 13 Dec 2026; quoted in secondary below)
- Secondary checked 20 Nov 2026: https://bestfacebookgroupscheduler.com/guides/groups-api-shutdown-explained/
- **Observed:** No replacement group-publishing API found as of Nov/Dec 2026 checks in that source. Tools that still post to groups do so from the user's logged-in browser session (extensions) or by reminder/notification for manual posting — not via Meta API. That browser-automation route carries account/terms risk; I am not sure Meta tolerates it at scale, and it should not be the plan for 40 apps.
- What still works natively: group admins/moderators can schedule posts inside a group they manage (Facebook Help, checked 20 Nov 2026 via secondary above).

### 1.2 Can a Page join a Group and post as the Page? Limits?
**Stated by Meta.** Yes, if the group's admins allow Pages. Admins choose "Profiles and Pages" or "Only profiles" for who can join (private groups) / participate (public groups). "Groups can't invite Pages to join. Pages can only request to join groups." Only Page admins with Facebook access to the Page can act as the Page in a group; posts/comments/reactions then appear as coming from the Page. A Page can become a group admin after joining, if a current admin invites it. Switching a group to "Only profiles" does not remove Pages already members.
- Meta Help Center, "Allow or don't allow Pages to join or participate in a Facebook group you manage": https://www.facebook.com/help/329227454611442 (403 to text fetch 13 Dec 2026)
- Meta Help Center, "Act as your Page in a Facebook group": https://www.facebook.com/help/215443548960829 (403 to text fetch 13 Dec 2026)
- Secondary quoting Meta, checked 22 Nov 2026, updated 12 Dec 2026: https://groupposting.com/answers/can-a-facebook-page-post-in-a-group/
- **Observed / limits:** Post-approval, membership questions, and group rules apply to Pages as to profiles. Many local/community groups are profiles-only or ban business promotion — no reliable % found; not sure. There is no API route for a Page into a group either (1.1), so Page-in-group posting is manual/native only.

### 1.3 Group linked to Page: can Page posts be shared into it automatically or only by hand?
**Stated by Meta (partly) + Observed (conflicting secondary sources) — not fully sure.**
- Linking itself does **not** auto-share every Page post into the group. A Page can officially link/admin up to **200 groups**, only where you or the Page are a group admin; linking mainly surfaces the group on the Page. Meta for Creators, "Groups" (checked 20 Nov / 4 Dec 2026 via secondaries; direct URL not retrieved): https://bestfacebookautoposter.com/guides/auto-post-as-page-in-groups/ and https://usposted.com/blog/facebook-groups-vs-tiktok-for-brands/
- Sharing a specific Page post into a group is a manual action: Share → Share to a group, one group per share, post must be public (Facebook Help, checked 20 Nov 2026 via https://fbautoshare.com/guides/page-post-to-groups/ , updated 20 Nov 2026).
- **Conflict to flag:** Some Oct–Dec 2026 secondary guides say Meta Business Suite's composer lets you pick a Page-linked group as a destination and schedule to it (one group at a time); others (Buffer, updated ~Nov 2026) say Business Suite does not support Groups and scheduling is only inside the group. Sources: https://socialbee.com/blog/how-to-schedule-posts-on-facebook-groups/ (updated ~24 Nov 2026), https://socialdesk.ai/guides/how-to-schedule-facebook-posts (Meta help read 9 Dec 2026) vs https://buffer.com/resources/how-to-schedule-facebook-posts/ (updated ~9 Nov 2026). Best guess: availability varies by account/rollout; test in your own Business Suite with one linked group before planning around it. Even if present, it is per-post selection in Meta's own tool, not an API/automation feed from outside software, and not "every Page post automatically."

### 1.4 Group vs Page for local small-town community discussion?
**Best guess, supported by Observed structure; no Meta reach benchmark.**
- For *discussion* (neighbours asking/answering, recommendations, meetups), a Group fits better: members opted into the topic/town, members post to each other, group posts are "connected" content in Feed, and Meta reported joined-group posts were 14.6% of US Feed views in Q2 2026 vs 14.8% for Pages (Meta Widely Viewed Content Report Q2 2026, via secondary checked 19 Nov 2026: https://groupposting.com/research/facebook-feed-sources-2021-2026/ ). That is share of all views, not per-post reach.
- A Page fits public identity/discovery: searchable, followable without approval, website/action button, ads, posts shareable publicly, API scheduling. A Page is broadcast; a Group is a room.
- **Observed caution:** Widely quoted "Groups get 20–40% reach vs 1–2% for Pages" figures in 2026 marketing blogs are unsourced; Meta publishes no Group reach benchmark and Group insights aren't comparable across groups (secondary, ~9 Nov 2026: https://ptsnv.com/facebook-reach-went-up-last-year-your-business-page-never-saw-it/ ). Do not plan on a multiplier.
- Practical implication: one local Group (or participation as a person in existing town groups, respecting their rules) for conversation + one hub Page for public presence will likely beat 40 app Pages for local discussion. A Group needs moderation; an unmoderated/spammy group dies or gets removed. Private groups can now be converted to public (reported Nov 2025, via https://nealschaffer.com/facebook-groups-for-business/ , updated ~2 Dec 2026).

---

## 2. Small Page reach

### 2.1 What decides whether a small Page post is shown to non-followers?
**Stated by Meta.** Non-followers mainly see a Page post through *recommendations* (unconnected content), a separate system from connected Feed ranking. Meta's Feed ranking gathers inventory from friends/Pages/Groups you follow, reads thousands of signals, runs 100+ prediction models (likelihood to comment/share/spend time, interest in poster, how others will react, likelihood of hiding/scrolling past/problematic content), scores, orders, then intersperses recommended content.
- Meta Transparency Center, "Our Approach to Facebook Feed Ranking" (updated 11 Jun 2025; checked 15–22 Oct 2026 via secondaries): https://transparency.meta.com/features/ranking-and-content/ ; secondary: https://nhnconsulting.com/resources/blog/facebook-organic-reach-guide/ (checked 15 Oct 2026)
- **Stated by Meta (eligibility gate):** Content/Page must be recommendable. Facebook Help, "About recommendations on Facebook" (Help ID 1257205004624246; direct URL not retrieved, quoted 27 Oct 2026 in https://cedwyn-274.pages.dev/academy/SKILLS/marketing/facebook-page-reach-limited-originality-triage ): low-quality publishing is not recommended — unoriginal content repurposed without material value, long captions unrelated to the content, coordinated comment networks; Pages recently violating Community Standards, repeatedly sharing non-recommendable content, or buying likes are not recommended.
- **Stated by Meta (scale):** Recommendations were 36.6% of US organic Feed views in Q2 2026 (Meta Widely Viewed Content Report Q2 2026, via https://groupposting.com/statistics/facebook-feed-organic-reach/ , checked 19 Nov 2026). So non-follower reach is real and large in aggregate, but per-post it is earned by predicted value/engagement, originality, and eligibility — not by follower count alone.
- **Stated by Meta (AI label, new):** From 2 Dec 2026, unlabeled realistic AI content (photorealistic image/video, realistic audio) is ineligible for recommendations on Facebook/Instagram until labeled or review succeeds; repeat cases can make the whole Page/profile ineligible. Minor edits and clearly stylized/cartoon content are exempt; Meta says the label itself does not hurt reach. Meta Newsroom, "Our Approach to Labeling AI-Generated Content and Manipulated Media" (5 Apr 2024, updated 2 Dec 2026; direct URL not retrieved) via https://www.soloop.io/blog/meta-ai-image-label-rules (updated ~5 Dec 2026) and Facebook for Creators post 2 Dec 2026: https://www.facebook.com/FacebookforCreators/posts/pfbid02SiviTSvfmGnCYVsnhqgQJNbvd76xbiYe7wXqFc6sYzenkSBmMyyXVfkqEvuACMncl
- **Best guess for machine-generated posts:** Text written by a machine is not, by itself, the Dec 2026 label trigger (that is realistic media), but generic/template posts that people scroll past, hide, or don't comment on will score low, and long unrelated/hashtag-stuffed captions risk "low-quality publishing." Not sure where Meta draws the line for AI text at scale — no Meta statement found.

### 2.2 Link posts less reach? Link in first comment better?
**Observed: yes, link posts reach far fewer followers. Stated by Meta: links are now also rationed on some Pages.**
- Socialinsider reach study (872,075 Facebook/Instagram brand posts, Jan 2025–Aug 2026; published Sep 2026): Facebook reach rate by format — images 1.20%, albums 1.15%, status/text 0.80%, Reels 0.55%, **links 0.20%** of followers. https://www.socialinsider.io/blog/social-media-reach/ (updated ~3 Dec 2026)
- Meta Widely Viewed Content Report Q2 2026: only 1.1% of US Feed views were posts with an outside link, typically from a followed Page (via https://groupposting.com/statistics/facebook-feed-organic-reach/ , checked 19 Nov 2026). Meta has not, that I found, stated "we demote links by X%"; the low share also reflects supply and user behaviour. Not sure how much is deliberate demotion vs prediction (people engage less / leave).
- Link in first comment: **Observed, mixed.** Practitioner tests in 2026 report slightly-to-much higher reach for a native photo/text post + link in first comment, but often fewer link clicks because people don't open comments (e.g. early-2026 single-Page test: +9% reach, −38% clicks; https://www.lilachbullock.com/why-facebook-pages-post-links-in-comments/ , updated ~16 Nov 2026; larger anecdotal series Nov 2026: https://joq-al.com/facebook-link-in-comments-vs-caption/ ). No Meta statement found endorsing the trick.
- **Stated by Meta (important change):** Facebook Help, "About links in organic Facebook Page posts and comments" (checked Oct–12 Dec 2026 via secondaries; direct URL not retrieved): limits "may not apply to all Pages"; an affected free Page can include links in up to **2 organic posts or comments per month**, resetting on the 1st; **links in comments count** (exceptions: additional links in comments of a post that already has a link; links to Meta apps; affiliate-partnership links; links in ads). Meta One tiers raise it: Essential $14.99/mo still 2, Advanced $49.99/mo 8, Expert $149.99/mo 20, Max $499.99/mo unlimited (prices vary by region). History: limited test from 16 Dec 2025 (Meta confirmed to TechCrunch/Engadget 17 Dec 2025; comment links then exempt, publishers exempt), expanded after Meta One launch 15 Sep 2026. Secondaries: https://www.octocrew.ai/blog/facebook-link-post-limit-store-plan/ (Meta pages checked 12 Dec 2026), https://tillpost.com/facebook-page-link-post-limit-two-per-month/ (updated ~23 Nov 2026).
- Implication: check whether each of your Pages actually has the limit before assuming. If it does, "link in first comment" no longer saves quota, and a Page-per-app model where every post links to the app is not viable free — you'd get ~2 link posts/Page/month. Whether multiplying Pages to multiply link allowance would be treated as circumvention/spam is **not stated by Meta that I found — best guess: risky if Pages exist mainly to evade a limit; do not build on it.**

### 2.3 Rank text / photo / link / Reel / multi-photo for small Page reach
**Observed — rank depends on denominator. Two honest rankings:**
- By reach rate (% of own followers reached), Socialinsider Jan 2025–Aug 2026 (above): **1 single photo (1.20%) ≈ 2 multi-photo/album (1.15%) > 3 text/status (0.80%) > 4 Reel (0.55%) > 5 link (0.20%)**. For smallest Pages (1–5K followers) albums led engagement (0.33%) in Socialinsider's Jan–Sep 2026 format study (62.7M posts): https://www.socialinsider.io/blog/what-to-post-on-social-media/ (updated ~3 Dec 2026).
- By absolute views / non-follower discovery, same Jan–Sep 2026 Socialinsider study: **Reels generate the most views at every brand size, roughly 4–6× other formats**, hierarchy Reels > albums > images > status > links for views. That reflects recommendations to non-followers; a Reel can reach many strangers while reaching a small % of followers.
- **Best guess for a small/new app Page:** Use photo/album posts to reach and keep followers and to look alive to visitors; use original Reels (real person/real local footage if possible) for discovery; use text questions for comments; use links sparingly (see 2.2 quota). A machine-made Reel with stock/AI visuals and no human presence is exactly the format Meta's originality + AI-label rules now scrutinise — label realistic AI, avoid watermarks/recycled clips.

### 2.4 Posts/day before per-post reach drops?
**Stated by Meta: no frequency threshold found.** Meta's ranking pages give no posting frequency, best time, or reach numbers (secondary reading Meta, 22 Oct 2026: https://www.trackmedia.app/blog/how-does-the-facebook-algorithm-work ).
- **Observed:** Buffer/Hootsuite recommend 1–2 Page posts/day (Buffer guide Jan 2026, based partly on an older HubSpot study; Hootsuite Apr 2025 expert/research mix — weak causal basis). Vista Social study of 67,000 brand profiles, Nov 2025–Oct 2026: typical brand posts 2.7×/week; when brands posted 1.25–2× their usual amount, total impressions rose 46% while impressions per post dipped only 2%. Via https://unisenda.com/blog/how-often-to-post-on-facebook (updated 2 Dec 2026) and https://buffer.com/resources/social-media-frequency-guide/ (updated ~Jul 2026).
- **Best guess:** For a small Page with limited genuinely useful material, 3–5 posts/week up to 1/day is the sane range; a second daily post only if it is a different format/audience moment (e.g. morning photo + evening Reel). Beyond ~2/day, per-post reach likely dilutes through audience fatigue, self-competition in ranking (Meta aims for variety, not several posts in a row from same Page), and quality drop — but that threshold is inference, not a Meta rule, and news/event Pages are exceptions. Consistency (no silent weeks) matters more than volume in Buffer's 2026 data. For 40 Pages, the binding constraint is producing 40× worthwhile posts, not an algorithm cap.

### 2.5 Time of day, US Eastern?
**Observed (studies report audience-local time; read as Eastern only if audience is Eastern). No Meta-stated best time.**
- Buffer, Oct 2026 (14M+ Facebook posts, median engagement, local time): best day Wednesday, then Thursday/Tuesday; single best slot **Thursday 9 a.m.**; weekday mornings strong; Saturday worst. Sprout Social, Mar 2026 (~2B engagements, 307K profiles, 27 Nov 2025–27 Feb 2026, local time): **Tue/Wed 12–8 p.m.**, Mon 12–1 p.m., Thu 12–2 p.m. + 8 p.m.; weekends weakest. Hootsuite 2025 data skews earlier (5–6 a.m.). Via https://postmesh.app/blog/best-time-to-post-on-facebook (updated ~31 Oct 2026) and https://refract.social/guides/best-time-to-post-on-facebook (1 Dec 2026).
- **Best guess starting slots for a US-Eastern/local audience:** Tue–Thu **8–10 a.m. ET** or **12–2 p.m. ET**; test one **7–8 p.m. ET** slot for local/community content (people home, church/family planning) and Sunday late morning for church-adjacent content, then follow your own Page Insights (Meta Business Suite audience-active times) after 4+ weeks. Timing is a small lever compared with format/originality/eligibility.

---

## 3. Sharing between your own Pages

### 3.1 Established Page shares new Page's post — does new Page gain reach/followers?
**Observed mechanics + Best guess. No Meta guarantee/statement found.**
- A Share embeds the original post with attribution and a link back to the original Page/post; it appears to the established Page's audience subject to normal ranking of the established Page's post. People can tap through to the new Page and follow it. Secondary mechanics (2026): https://socialrails.com/blog/how-to-repost-on-facebook-guide (updated ~21 Jul 2026), https://socialblaze.ai/facebook-share-post/ (updated ~9 Dec 2026).
- **Best guess:** Yes for exposure, modest for followers. The established Page lends distribution and trust; conversion to follows depends on the post being useful and the new Page looking alive (profile, cover, a few native posts, clear who it's for). Expect most viewers to engage with the share in place rather than visit/follow the new Page. Adding a genuine comment on the share ("why this matters / who it's for") should help both ranking and click-through vs a bare share — inference, consistent with Meta welcoming reshares with added commentary (3.2).
- Not sure: exactly how views/engagement are credited between share and original in current Insights; secondaries conflict (interactions stay on original vs share doesn't copy counts). Don't rely on share counts as the new Page's growth metric; measure new Page follows/profile visits directly.

### 3.2 Sharing original vs reposting same content?
**Stated by Meta + Observed.**
- **Stated by Meta:** Resharing with added commentary is welcomed; repeated reposting of *other creators'* content without permission/meaningful enhancement is the target. Facebook for Creators, "Combating Unoriginal Content to Protect and Elevate Creators," 14 Jul 2025: https://creators.facebook.com/blog/combating-unoriginal-content (403 to text fetch 13 Dec 2026; quoted in https://waehq.com/platform-guides/unoriginal-content/ , checked 17 Nov 2026).
- **Observed:** Share = pointer/embed, attribution preserved, original controls/deletes it, no fresh distribution run of its own. Native repost/re-upload on the other Page = new post, new distribution run, own stats, can be tailored (caption, crop, first comment) to that Page's audience. Secondary: https://contentmonetizing.com/en/facebook-repost/ (updated 6 Oct 2026).
- **Best guess:** For your own content across your own Pages, native repost tailored per Page usually performs better and builds each Page's own history; Share is better when attribution/proof/social proof matters or for a quick boost from the hub Page. For anyone else's content, Share (or repost only with permission + meaningful enhancement); copy-paste re-upload risks unoriginal-content demotion (3.3).

### 3.3 Reach reduction when several owned Pages post same link/text (duplicate/unoriginal policy)?
**Stated by Meta: your own content across your own Pages is explicitly allowed. Observed/Best guess: identical-at-scale still has practical and spam risks.**
- **Stated by Meta:** "You can share the same content across any of your Pages or profiles." Pages/profiles consisting primarily of original content you filmed/created get the greatest distribution. Facebook for Creators, 14 Jul 2025 (URL in 3.2).
- **Stated by Meta (the other side):** Accounts repeatedly reusing *someone else's* videos/photos/text lose monetization for a period and get reduced distribution on everything; duplicate videos' distribution is reduced so the original gets visibility. Tightened 13 Mar 2026: content filmed/produced directly by creator/owner of Profile/Page is original; duplicative content or minor edits to another creator's post (borders, captions, speed change, stitching, watch-along) is unoriginal; primarily-unoriginal accounts may be deemed non-recommendable and demonetized. Meta Newsroom, "Rewarding Original Creators on Facebook," 13 Mar 2026: https://about.fb.com/news/2026/03/rewarding-original-creators-on-facebook/
- **Not sure / tension:** Meta does not clearly state, in sources found, how duplicate-video detection treats the *same owner's* identical video posted to several of their own Pages vs the "share across your Pages" permission. Best guess: owned-Page cross-posting is not penalised as unoriginal, but identical copies compete with each other for the same viewers and one copy may be favoured; staggering and tailoring captions/opening frames is safer.
- **Best guess (spam/coordinated):** 40 Pages posting identical text + same link at the same time, especially if Pages look unrelated or exist mainly to funnel links, risks looking like coordinated artificial distribution/spam and will certainly look spammy to humans and group admins. Meta's inauthentic-behaviour policy targets networks misleading people about who they are/what they're doing, with fake accounts central to coordinated inauthentic behavior; transparent related Pages coordinating openly is different. Meta Newsroom, "How We Respond to Inauthentic Behavior on Our Platforms: Policy Update," 21 Oct 2019, updated 24 Mar 2021: https://about.fb.com/news/2019/10/inauthentic-behavior-policy-update/ . Also remember each Page may have its own 2-links/month limit (2.2) — identical link blasts burn every Page's quota at once.

### 3.4 Penalty for Pages regularly sharing each other?
**Stated by Meta: no penalty stated for transparent related Pages sharing each other. Stated by Meta: coordinated engagement networks are non-recommendable.**
- "Coordinated comment networks" are listed under low-quality publishing not eligible for recommendations (Facebook Help, "About recommendations on Facebook," quoted in 2.1). In H1 2025 Meta acted on ~500,000 accounts for spammy/fake-engagement behaviour (Facebook for Creators, 14 Jul 2025, via secondaries in 3.2).
- **Best guess:** Occasional, selective cross-sharing with added commentary, where each Page has its own real audience and mostly its own native content, is normal publishing and should not be penalised. A closed loop where 40 Pages mainly share/comment on/like each other to simulate popularity, with little outside audience, risks (a) recommendation ineligibility if detected as coordinated/fake engagement, (b) each Page's feed looking like an ad ring to visitors, suppressing follows, and (c) wasted effort — shares to near-zero-follower Pages add near-zero reach. Not sure of any numeric threshold; none found in Meta sources.
- Practical guardrails (best guess): hub-and-spoke, not mesh — established hub shares a new Page's best post occasionally (e.g. launch + monthly best), spokes post natively for their own audience, disclose common ownership in About sections, never use fake accounts/profiles to like/comment, vary text/link/timing, and measure follows per share; stop cross-sharing that produces no follows.

---

## Bottom line for ~40 app Pages + machine-generated posts + cross-sharing
**Best guess synthesis of the above:**
1. A Page per app is allowed, and posting your own content across them is allowed — but discovery now runs on recommendations, originality, and eligibility, so 40 thin, templated, link-heavy Pages will mostly reach nobody and may each hit a 2-link/month cap if the limit applies.
2. Groups cannot be automated via API (ended 22 Apr 2024); local discussion belongs in a Group you moderate or existing town groups you join as a person/Page where allowed, done by hand.
3. Stronger shape: one strong hub Page + a few flagship app Pages with real photos/Reels and human voice, native posts tailored per Page, hub shares selectively, links rationed to the best posts, realistic AI media labeled, and a local Group for conversation. Create additional app Pages only when an app has its own audience/content stream to sustain 3–5 worthwhile posts/week.
4. Verify on your own accounts before scaling: (a) does Business Suite offer a linked-group destination, (b) do your Pages show a link limit, (c) Page Status / recommendation eligibility, (d) follower vs non-follower views per format over 4 weeks.
# Issue 829 — Sections 4–7: Meta/Facebook/Instagram policy and practice (researched 2026-12-13)

Labels: **[Stated by Meta]** = Meta page/announcement (named, with URL where retrieved; several Meta help pages do not render in search, so those are cited via secondary sources that quote/read them on a stated date — flagged as such). **[Observed]** = third-party data/study. **[Best guess]** = inference, no direct data found. **[Not sure]** = could not verify.

---

## 4. Follow / share

### 4.1 What post types get shared most, per topic?

**[Not sure]** No public dataset breaks shares down by these six niches; Meta does not publish topic-level share data. What follows is **[Best guess]**, built on two general findings: people share to express identity, help a specific person, or pass on practical value, and high-arousal emotion (awe, amusement, pride, anxiety) drives sharing more than mild contentment/sadness (Berger & Milkman research, summarised 2026: https://www.tryspook.com/blog/how-to-make-shareable-content-people-actually-send). Private sends (DM/Messenger) matter as much as public shares — Instagram's head Adam Mosseri named watch time, likes per reach, and sends per reach as the top Reels signals (Jan 2025, reported widely; see https://more.you/blog/best-reel-length/).

- **Church life / devotionals:** Short verse or prayer graphics and one-line sermon quotes (identity + encouragement, easy to forward to someone hurting); real photos of the congregation/community serving (comments); 30–90s pastor reflection clips. Announcements share least. **[Observed]** for churches generally: "Short-form video (Reels) consistently gets the most reach. Among static posts, quote graphics from the sermon tend to get the most saves and shares. Genuine community photos get the most comments. Announcements get the least engagement" (church social guide, Sept 2025: https://www.marketingmediamission.com/blog/what-to-post-church-social-media).
- **Divorced dads:** Validation/identity posts ("you're not a part-time dad") and practical custody/co-parenting scripts. Expect **private sends and saves to outweigh public shares** — stigma makes men forward quietly rather than post publicly. **[Best guess]**
- **Making friends as an adult:** Relatable loneliness humour/recognition posts (identity), plus concrete low-pressure invitations with a real place, date, and "no agenda" framing (practical + local). The invite is what gets sent to one specific person. **[Best guess]**
- **Coparenting:** Copy-paste message scripts, do/don't lists, child-first reframes — save/send content, mostly private. **[Best guess]**
- **Small-business websites:** Before/after screenshots, "5 things your homepage is missing" checklists, transparent price/process posts, local proof (named town, real owner photo). Saves and sends to a spouse/partner more than public shares. **[Best guess]**, consistent with educational content being the most-requested brand content in Sprout's 2026 survey (40%, via tryspook link above).
- **Local Jeep meetup:** Real Jeep photos (especially decorated/seasonal), event posts people can send to one Jeep-owning friend, and recap albums where attendees look for themselves. Photo identity + tagging-by-send. **[Best guess]**

Format context **[Observed]**: Socialinsider 2026 Facebook benchmarks (25M posts/139k brand Pages, via https://cedwyn-274.pages.dev/academy/SKILLS/marketing/facebook-engagement-bait-cta-wording): average engagement by followers 0.15%; status/text posts 0.20%, albums 0.18%, Reels 0.15%, link posts 0.05%. On Instagram, Emplifi Q3 2026: shares are 9.7% of Reel interactions vs comments 3.8% (via tryspook). Link posts are consistently the weakest format — put the link in comments/profile where possible. **[Best guess]** application.

### 4.2 What makes someone follow after one post?

**[Best guess]** — no Meta statement or study isolates this. The follow decision is a bet on *future* posts, so what converts is: (1) a clear, narrow promise visible immediately (Page name, bio, pinned post say exactly who this is for and what arrives weekly); (2) the post feeling like one of a series, not a one-off; (3) a recognisable person/voice and local relevance ("Vidalia" in the creative); (4) social proof in the comments (real conversation, Page replying); (5) the profile grid/feed confirming the promise when they tap through. A single viral post with a vague profile converts poorly. Asking plainly ("I post one of these every morning") is fine; it is not in Meta's engagement-bait definition (see 4.4), but exchanging follows or follow-for-prize is banned under Spam (see 6.3).

### 4.3 Ending with a question — reach or engagement bait?

**[Stated by Meta]** A genuine question is not bait. Meta's Content Distribution Guidelines define engagement bait as "Posts that explicitly request engagement (such as votes, shares, comments, tags, likes, or other reactions) for purposes other than a specific call to action (such as seeking help to find missing people or property, raising money, or sharing a petition)" — Meta Transparency Center, "Engagement Bait": transparency.meta.com/features/approach-to-ranking/content-distribution-guidelines/engagement-bait/ (definition as quoted in multiple 2026 readings, e.g. https://redreplier.com/blog/engagement-farming). Meta's Dec 2017 announcement explicitly protects posts asking for help, advice, or recommendations. So: "What do you remember about…?", "Which should we read first, and why?", "What's worked for you?" = safe, and conversation between friends is exactly what Facebook said (Jan 2018) would lose less reach. "Comment YES", "Like if you agree", reaction-voting = bait (4.4). **[Observed]** Text question posts are also the highest-engagement Facebook format in the Socialinsider numbers above. No reach *guarantee* exists — Meta publishes no demotion/boost figures. **[Not sure]** on magnitude.

### 4.4 What wording counts as engagement bait?

**[Stated by Meta]** Five named patterns (Meta Newsroom, "Fighting Engagement Bait on Facebook," Dec 2017; Meta Business Help, "How to avoid posting engagement bait" — both as summarised in the cedwyn-274 and redreplier sources above):
1. **React baiting** — "Like if you're an Aries, love if you're a Leo."
2. **Comment baiting** — "Comment YES if you love…"
3. **Share baiting** — "Share with 10 friends for a chance to win…"
4. **Tag baiting** — "Tag a friend who…"
5. **Vote baiting** — reactions/comments as ballot options ("React ❤ for A, 😆 for B").

Consequences: the post is shown lower in Feed; Pages that do it repeatedly see larger drops (Meta, 2017). Extended to bait in comments (Nov 2018) and bait spoken in video audio (Jan 2019). It is a machine-learning classifier reading the *ask*, not a banned-word list — Meta has never published one (https://socialrails.com/blog/facebook-algorithm-words-to-avoid). Exclusions: seeking help/finding missing people or property, raising money, petitions, showing support/opposition on an issue, time-sensitive disaster information. Rule of thumb **[Best guess]**: ask for a real answer, never for a mechanical action. Also note engagement bait can affect *monetization* eligibility, per Meta's own Aug 2026 creator post defining it as asking people to like/comment/share/click specifically to drive engagement (https://www.facebook.com/metaafrica/posts/pfbid0FhFurjpqUpez2kBf3KwrnAqJMVot6GcfFPf2vQpLUQiXhMWsz817wd2m477kvwjVl).

---

## 5. Media

### 5.1 Best image size/shape, FB Page + IG feed today

**[Stated by Meta]** (Ads Guide / Help Centre specs, checked Nov 2026 via https://identity.ba/en/guides/social-media-image-sizes and https://www.iconosquare.com/blog/social-media-image-sizes):
- **Use 4:5 portrait, 1080×1350 px** for both Facebook Page feed and Instagram feed. Meta's feed-ad spec is 1440×1800 (4:5); design at 1440×1800 if the image may become an ad. Instagram accepts 1.91:1 to 3:4 (1080×566 to 1080×1440); its publishing API accepts 4:5 to 1.91:1, so 4:5 is the safe API size. Note IG profile grid now previews at 3:4, so keep key content centred.
- Square 1080×1080 (1:1) is the safe fallback; it just takes less screen.
- Stories/Reels: 9:16, 1080×1920; keep text out of top ~14% / bottom ~35% / sides 6% (Meta safe zones).
- Link preview: 1200×630 (1.91:1). Page profile 320×320; cover 851×315 (min 400×150).
Meta publishes no fixed size for ordinary organic Facebook Page posts **[Not sure]** beyond the ad spec — 4:5 is the observed best default because it fills the mobile feed.

### 5.2 Does text on image reduce reach?

**[Stated by Meta]** For ads: no. The old 20%-text rule was dropped in Sept 2020; Meta's "Best practices for image ads" (Business Help Center) now states "There is no longer a limit on the amount of text that can exist in your ad image. The text overlay tool is no longer available" (quoted in https://terrads.com/blog/meta-ad-creative-best-practices, accessed 15 Nov 2026). Meta still *advises* less text performs better — advice, not a penalty.
For organic posts: no stated text penalty found. **[Not sure]** whether any unpublished demotion exists. Two real constraints: (1) **Reels that are majority text are shown less** on Instagram (see 5.3); (2) readability at phone size and safe zones. A verse graphic with a few large words is fine; a paragraph screenshot is a readability problem, not a policy one. **[Best guess]**

### 5.3 Reel from stills + captions + music — best length?

**[Stated by Meta]** Instagram recommends Reels ≤3 minutes to non-followers; longer (up to 20 min recordable) won't be recommended to new audiences (Instagram creator guidance, Jan 2025 onward; https://more.you/blog/best-reel-length/). Instagram Help lists Reels shown less often: muted/blurry/low-res, borders/logos/watermarks, **majority of image covered by text**, not original (checked Nov 2026: https://hexwave.ai/blog/instagram-reels-recommendations). Instagram's Content Monetization Policies also bar monetizing single static images and slideshows of images (via https://shortpix.io/blog/faceless-instagram).
**[Observed]** Socialinsider, ~9.8M brand Reels Jan–Jun 2026: median views peak at **45–60s** (10,374; engagement 0.35%) vs ≤30s (4,700) and 60–90s (9,790) (https://asfari.digital/blog/how-long-should-a-reel-be/).
**[Best guess]** for stills+captions specifically: **20–40 seconds** — shorter than the general peak because static frames lose retention faster. One short caption line at a time over a real photo (never majority-text), slow zoom/pan for motion, music from Meta's library (favoured by IG; also avoids licensing problems), hook in frame 1, captions burned in (about half of IG video is watched muted, per Mosseri reporting). If the content genuinely holds 45–60s (a story with beats), use it; padding to hit a number hurts watch time, the #1 signal.

### 5.4 Same Reel on FB + IG — reach loss?

**[Stated by Meta]** No penalty for cross-posting your own content. Facebook for Creators ("Combating unoriginal content," 2025/2026): "You can share the same content across any of your Pages or profiles" (quoted in https://y10.ai/blog/does-cross-posting-hurt-reach/). Originality rules target re-uploads of *other people's* work. What does cut reach: another app's watermark/logo, borders/low resolution, majority-text, posting the same Reel twice on the *same* app, and a caption/link that doesn't work on the second app. **[Best guess]** Adjust caption/CTA per app (FB audience skews older/local; IG discovery skews sends), upload a clean master file to each (or use Business Suite cross-post), and check music rights per app.

### 5.5 AI images — labelled / shown less? Disclosure required?

**[Stated by Meta] — changed 2 Dec 2026, very recent.** Meta Newsroom update (2 Dec 2026, 8:00am PT) + Instagram @creators announcement same day (https://www.instagram.com/p/Dgc7xneEcyq/; summarised https://growup.app/blog/instagram-ai-label and https://www.smallbusinesstools.org/guides/instagram-ai-label-rules-small-business, read 3–4 Dec 2026):
- **Disclosure is now required for photorealistic AI images too**, joining realistic AI video and realistic-sounding audio (required since May 2024). Test: "if someone could reasonably mistake AI-generated content for a real photo, video, or audio recording, it needs a label." Use the "Add AI label" toggle.
- **Unlabelled realistic AI content is made ineligible for recommendations** on Instagram and Facebook until labelled (still visible to followers); repeat offenders may lose recommendations for the whole profile. Creators are notified and can add the label or request review.
- **The label itself carries no reach penalty** — Meta: "AI content labels are neutral and informational. Instagram does not penalize content on the basis of an AI label."
- Exempt: cartoons/illustration/animation, obvious creative effects, minor edits (background blur, beauty filters, colour correction). AI-written caption text is not covered. A realistic AI voiceover in a Reel *does* need the label.
- Meta also auto-detects via C2PA/IPTC metadata and may label content itself; false positives are being reported by creators in comments on the announcement. **[Observed]**
- Pages regularly featuring AI-generated people should use the new "AI-generated Page" label (replacing "AI creator").
- Caution: some older Meta help pages still say images don't need labels — they contradict the 2 Dec 2026 policy. Follow the December rule. **[Not sure]** how uniformly the API/Business Suite exposes the label toggle for scheduled posts — verify before automating AI-image posts.

---

## 6. Software posting


#829 research part 2 of 2.


### 6.1 API posts shown less than manual?

**[Observed]** No evidence of a penalty on Facebook. Largest dataset: Zernio (an API-posting vendor — conflict of interest noted), Dec 2026, matched API vs in-app posts from the same accounts/weeks/formats across ~2.7M posts (55.9M synced Mar–Nov 2026): Facebook API posts +6.8% impressions at day 7 — no penalty; Instagram/TikTok/X showed small gaps (8–14%) of unknown cause (https://zernio.com/blog/do-scheduled-posts-get-less-reach, https://www.blotato.com/blog/does-api-posting-hurt-reach). Older vendor tests (Buffer 2018, Agorapulse 2017, Hootsuite 2025) also found no drop. Mosseri reportedly said (Mar 2025, no official transcript) scheduling "will not affect your reach one way or the other." Meta's published ranking signals do not list publishing tool. The 2011 third-party-app penalty was real and Facebook said it fixed it that year. **[Best guess]** Real risks are content-side: API posts missing native features (stickers, trending audio, location/collab tags), link-heavy captions, and identical templated posts — not the API itself.

### 6.2 Current rate limits, posting to one Page via API

**[Stated by Meta]** (Meta for Developers, Graph API rate limiting + Pages API docs, checked Nov–Dec 2026 via https://www.socialync.io/blog/facebook-graph-api-page-posting-guide-2026 and https://postnext.io/blog/facebook-api-pricing/):
- **No documented daily cap on Facebook Page feed posts.** Limits are on API *calls*: with a Page/system-user token, **4,800 × number of engaged users per 24 hours** (Business Use Case limit); with user/app tokens, **200 × number of app users per hour**. A small Page will not approach these by posting; bulk reads/polling are what hit them. Watch `X-Business-Use-Case-Usage` / `X-App-Usage` headers; throttling errors are codes 4, 17, 32, 613, 80001.
- **Facebook Reels via API: 30 API-published Reels per Page per rolling 24h.**
- **Instagram API: 100 API-published posts per account per rolling 24h** (carousel = 1) per the content-publishing guide — but other Meta pages say 50; read live quota from `GET /{ig-id}/content_publishing_limit` (`config.quota_total` returned 100 when tested 30 Oct 2026) (https://preflight.social/guides/instagram-graph-api-publishing). Containers: 400/24h, expire in 24h.
- Scheduling window via API: Meta's own pages conflict (10 min–30 days in posts guide; 75 days in feed reference; 6 months for videos) — test your post type. **[Not sure]** which applies per surface.
- Practical ceiling is policy, not quota: see 6.3. A few posts/day to one Page is nowhere near any technical limit. **[Best guess]**

### 6.3 What gets a Page restricted when posting by software?

**[Stated by Meta]** Automation itself is not banned; behaviour is. Key policies (Community Standards + distribution/monetization rules, checked Oct–Nov 2026 via https://automationsocialmedia.com/social-media-automation-platform-rules/ and https://bestfacebookautoposter.com/guides/what-is-an-auto-poster/):
- **Spam** (Community Standards, last changed 26 Jun 2024): no "posting, sharing, engaging with content or creating accounts, Groups, Pages, Events or other assets, either manually or automatically, at very high frequencies"; Meta "may place restrictions on accounts that are acting at lower frequencies when other indicators of spam (e.g. posting repetitive content) or signals of inauthenticity are present." No number is published. Also banned: selling/buying/exchanging engagement (likes, shares, follows), like-gating, giveaways in exchange for engagement (e.g. "like my Page to win $500"), requiring share-to-timeline/tag-to-enter in promotions.
- **Unoriginal content** (tightened Jul 2025; set out Mar 2026): duplicating others' content or "minor editorialization" (border/logo/watermark, caption-only, speed change, background music, describing the clip, basic compilations) → reduced distribution, removal from recommendations, and typically **90-day demonetization** for a limited-originality violation; licensed content can still count as unoriginal without your own contribution (https://remuxe.com/articles/facebook-unoriginal-content, https://publisherinabox.com/facebook-limited-originality-violation-fix-2026). Instagram extended aggregator rules to photos/carousels 30 Apr 2026 (10+ reposts/30 days → out of recommendations, per 2024 rule).
- **Inauthentic behavior** (Community Standards, last changed 11 Dec 2025): networks of Pages/accounts posing as independent voices, fake personas, misleading people about who is behind a Page or where its audience came from, evading enforcement. Running several clearly-branded Pages for real projects is not this; making them look like unrelated grassroots voices is.
- **Engagement bait** repeated → Page-level reach drops; also monetization ineligibility (4.4).
- **Unlabelled realistic AI** repeated → profile out of recommendations (5.5).
- **Copyright**: repeat infringement can disable the account/remove the Page.
- **Off-API automation**: browser-extension auto-posting to Groups (Groups API removed 22 Apr 2024), automated liking/commenting/friending, scraping — these are the patterns Spam/inauthenticity enforcement targets. Use the official API/Business Suite only.
**[Best guess]** safe operating envelope for one Page: a few original posts/day, varied content, no identical cross-Page blasts at the same minute, human replies to comments.

### 6.4 Reading reach/reactions/comments/shares via API — which permissions?

**[Stated by Meta]** (Meta for Developers permissions reference + Pages/Insights docs, checked Oct–Nov 2026 via https://www.tryadeli.com/blog/facebook-page-insights-api and https://www.tryadeli.com/blog/facebook-page-posts-api):
- Page access token from a person with the **ANALYZE** task on the Page, with **`pages_show_list` + `pages_read_engagement` + `read_insights`**; add **`pages_read_user_content`** to read comments/visitor content. `business_management` if assets sit in a Business portfolio.
- Reactions/comments/shares counts come from post fields: `shares`, `reactions.summary(total_count)`, `comments.summary(true)` on `/{page-id}/published_posts` or the post node.
- "Reach" as a metric is gone: `page_impressions` deprecated 15 Nov 2025 → `page_media_view`; `page_impressions_unique` deprecated 15 Jun 2026 → `page_total_media_view_unique`; also `page_post_engagements`, `page_views_total`, `page_follows`. Post-level equivalents via `/{post-id}/insights` (lifetime). Requests cap at 90 days; ~2 years history; Page Insights need 100+ likes. **[Not sure]** whether the 100-like floor still applies in Dec 2026.
- Instagram: `instagram_basic` + `instagram_manage_insights` (Facebook Login) or `instagram_business_basic` + `instagram_business_manage_insights`-style names under Instagram Login **[Not sure]** of exact current names per login type; metrics include reach, views, likes, comments, shares, saves.
- For Pages you own/manage, Standard Access suffices; reading other people's Pages needs Advanced Access (App Review + Business Verification) / Page Public Content Access.

---

## 7. Earning / local

### 7.1 Page monetization requirements today

**[Stated by Meta]** (Business Help Center monetization pages, read Nov 2026 via https://tallyterms.com/blog/facebook-content-monetization-requirements and https://nealschaffer.com/facebook-content-monetization/):
- **Facebook Content Monetization is invite-only. Meta publishes no follower, view, or watch-time threshold.** The old thresholds (10k followers etc.) belonged to In-stream Ads / Ads on Reels / Performance Bonus, all **ended 31 Aug 2025**. There is an interest form; it is not an application and guarantees nothing. Invites arrive via app/email/Business Suite/Professional dashboard.
- Baseline conditions (Partner Monetization Policies): Page or professional-mode profile, authentic established presence ≥30 days, 18+, eligible country (US yes) with matching payout account, original public content, policy compliance. Once in: Reels ≥10s and Stories ≥5s to earn; views under 5s don't qualify. Slideshows/static-image videos can't be monetized (5.3).
- **Stars**: 500 followers for 30 consecutive days — the one reachable published threshold.
- **Subscriptions**: 10,000 followers OR 250+ return viewers, plus 50,000 post engagements OR 180,000 watch minutes in 60 days.
- **Creator Fast Track** (Mar 2026): for creators established elsewhere — 20,000+ followers + 30,000 video views/60 days on IG/TikTok/YouTube, no Facebook Reel in past 6 months; guaranteed $100–$450/mo at 20k–99,999 followers for 3 months. Not applicable to a new local Page.
**[Best guess]** For Lincoln's Pages, monetization income is not a near-term plan; Stars at 500 followers is the first real milestone. **[Not sure]** on current Instagram Gifts/Subscriptions thresholds — not verified here.

### 7.2 Reach in a ~10k rural Georgia town without ads?

Context: Vidalia, GA population 10,885 (Census Bureau estimate, 1 Jul 2025: https://www.census.gov/quickfacts/fact/table/vidaliacitygeorgia/HSG445224); the surrounding county/trade area is larger.
**[Observed]** Socialinsider 2026 (872,075 brand posts, Jan 2025–Aug 2026: https://www.socialinsider.io/blog/social-media-reach/): average Facebook post reaches **1.25% of followers**; small Pages (1–5k followers) **4.35%**; by format, images 1.20%, albums 1.15%, status 0.80%, Reels 0.55%, links 0.20% (of followers — note Reels' value is non-follower discovery, which this rate understates).
**[Best guess]** A new local Page with, say, 300–800 mostly-local followers: expect roughly **20–100 people per ordinary post**, with occasional posts reaching several hundred to a few thousand locally when shared into community groups, sent person-to-person, tied to a real event, or picked up by a partner Page (church, business, Jeep owners). Reaching "the town" (even the ~6–7k adults plausibly on Facebook — **[Not sure]** of exact local FB penetration) from one Page's organic posts alone is not realistic; cumulative reach over months of consistent posting + shares + groups + events is how local Pages actually cover a town. Groups still out-reach Pages locally. **[Best guess]**

### 7.3 $100 ads — objective/audience for a local Page?

**[Stated by Meta]** Six objectives: Awareness, Traffic, Engagement, Leads, App promotion, Sales (Business Help Center, read Oct 2026 via https://mockingbird.digital/blog/meta-ads-campaign-objectives). Page likes/follows and post engagement sit under **Engagement**; maximising unique local viewers is **Awareness → Reach**; messages/RSVPs are **Engagement → Conversations** or **Leads**. Location targeting: pin + radius 1–80 km (city + radius min 17 km); turn off location expansion ("people interested in…") so spend stays local (https://www.variafy.com/guides/facebook-ads-for-local-business, updated 30 Oct 2026).
**[Observed]** US CPMs in 2026 are high: ~$18.20/1,000 impressions average Oct 2026 (Birch via https://www.shopify.com/blog/facebook-ads-cost), November higher (~$25). CPC ~$0.60–$1.10. Meta does not publish prices; rural Georgia may run cheaper — **[Not sure]**.
**[Best guess]** recommendation for $100:
- One campaign, one ad set (don't split $100). If the goal is followers for the Page: **Engagement objective, performance goal Page likes/follows**, promoting the Page with your best local post/creative. If the goal is a meetup/event: **Awareness → Reach** (or Engagement → event responses/conversations) with date/place in the creative. If the goal is signups/messages: **Engagement → Conversations**.
- Audience: pin on Vidalia, **10–15 mile radius**, age 25–64 (adjust per topic: dads 25–54), broad/Advantage+ audience inside the radius rather than narrow interests — the town is the targeting. Name the town in the first line of creative and use a real local photo.
- Budget pacing: ~$10/day × 10 days or ~$14/day × 7 days ending on the event; avoid late-November/December auction peaks if timing is flexible.
- Expected return at $15–25 CPM: roughly **4,000–6,700 impressions**, maybe 2,500–5,000 unique locals, ~90–165 clicks. Cost per new follower is **[Not sure]** — could be $0.50 or $5; judge after the first $20 and kill/keep accordingly.
- Caution **[Best guess]**: avoid ad wording that implies personal attributes ("Are you a divorced dad?") — Meta ad policy restricts this; phrase around the offer/event instead ("Dads' breakfast, Saturday in Vidalia").

---

## Bottom lines

1. Questions are safe; mechanical asks (like/comment YES/share/tag/vote) are demoted and can hurt monetization.
2. Design 4:5 (1080×1350, or 1440×1800 if it may run as an ad); Reels 9:16, stills-based Reels ~20–40s, text never majority of frame.
3. Cross-posting your own Reel FB↔IG carries no stated penalty; watermarks and majority-text do.
4. **As of 2 Dec 2026, photorealistic AI images must carry the AI label or lose recommendations** — the label itself costs no reach.
5. API posting has no observed Facebook reach penalty and no practical post cap for one Page (Reels API 30/day; IG 100/day); restrictions come from spam frequency/repetition, unoriginal content, inauthentic networks, and off-API automation.
6. Read stats with `pages_read_engagement` + `read_insights` (+ `pages_read_user_content` for comments); "reach/impressions" metrics were replaced by media-view/viewer metrics in Nov 2025–Jun 2026.
7. Content Monetization is invite-only with no published threshold; Stars (500 followers/30 days) is the first reachable program.
8. In a 10,885-person town, organic Page posts will typically reach tens of people, occasionally hundreds–thousands via shares/groups/events; $100 of well-targeted local ads buys roughly 4–7k impressions — use Engagement (follows/conversations) or Awareness→Reach (event), 10–15mi radius, one ad set.


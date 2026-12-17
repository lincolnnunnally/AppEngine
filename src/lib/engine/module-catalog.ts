// Module Catalog — the factory's reusable "Lego" build blocks.
//
// Companion to app_portfolio_registry (which catalogs whole APPS). This catalogs
// the reusable CAPABILITY modules that apps are composed from, so the factory
// reuses a block instead of rebuilding it in each app (the inventory's "build it
// once" rule). Distinct from life_core's data CONTRACTS (journey stage, feed).
//
// SEEDED FROM REAL CODE: primarySource points at the strongest existing
// implementation already built in a repo (mostly ChurchConnect, the most
// complete ecosystem app) — mine that first, never rebuild from scratch
// (THE ONE RULE). usedByApps slugs reference app_portfolio_registry entries.

export type ModuleCategory =
  | "foundation"
  | "connection"
  | "communication"
  | "intake"
  | "content"
  | "media"
  | "growth"
  | "care"
  | "operations"
  | "commerce"
  | "safety"
  | "web"
  | "design"
  | "ai"
  | "analytics";

export type ModuleStatus = "in_use" | "extractable" | "planned";

export type ModuleCatalogEntry = {
  slug: string;
  name: string;
  category: ModuleCategory;
  purpose: string;
  capabilities: string[];
  usedByApps: string[];
  // Where the strongest existing implementation lives — mine this first.
  primarySource: string;
  status: ModuleStatus;
};

export type ModuleCatalog = {
  kind: "module_catalog";
  schemaVersion: 1;
  modules: ModuleCatalogEntry[];
  guardrails: {
    reuseNeverRebuild: true;
    oneHomePerModule: true;
    customerDataStaysIsolated: true;
    noProviderNamesToUsers: true;
  };
};

// The Lego set, mined from the real repos (ChurchConnect unless noted).
const MODULES: ModuleCatalogEntry[] = [
  {
    slug: "identity-auth",
    name: "Identity & Auth",
    category: "foundation",
    purpose: "One login and one canonical person identity across the ecosystem, including phone/OTP and OAuth.",
    capabilities: ["login", "accounts", "person identity", "roles", "sessions", "phone otp", "oauth", "password reset"],
    usedByApps: ["churchconnect", "spark-of-hope", "live-on-mission", "best-life", "kindred-connections", "kids-need-dads", "childfirst-solutions"],
    primarySource: "ChurchConnect backend/routes/auth_phone.py + auth_custom.py + oauth.py + src/components/PasswordReset.tsx",
    status: "extractable"
  },
  {
    slug: "connection-engine",
    name: "Connection Engine (purpose + match)",
    category: "connection",
    purpose:
      "Purpose-first belonging: match people who are becoming someone and building something together — shared purpose and growth goals lead, values next, hobbies last; groups (pods) with an explicit purpose before pairs. Loneliness is welcomed, but healing routes through purpose, service, and mutual growth — not pairing lonely people as the fix. Powers Kindred (friendship), Aligned Souls (dating companions for who God designed you to be), and Community Connections / milstead.us (neighbors strengthening place).",
    capabilities: [
      "purpose-weighted matching",
      "belonging",
      "assessment",
      "relational posture",
      "purpose pods / groups",
      "growth pairing",
      "mutual improvement",
      "loneliness-to-service path",
      "coaching handoff"
    ],
    usedByApps: ["kindred-connections", "aligned-souls", "community-connections", "milstead", "churchconnect", "kids-need-dads"],
    primarySource: "Kindred-Connection (GitHub) backend/routers/soul_match.py + relational_posture.py + loneliness_prescription.py + pods.py — the canonical engine; AppEngine modules/connection-engine.ts is the installable extract",
    status: "extractable"
  },
  {
    slug: "purpose-onboarding",
    name: "Purpose Onboarding",
    category: "intake",
    purpose: "Deep first-run setup for purpose, values, goals, drivers, motivation, profile fields, and AI analysis before the app starts matching or guiding.",
    capabilities: ["onboarding", "purpose questionnaire", "values capture", "profile setup", "ai analysis", "motivation capture", "rebrandable setup flow"],
    usedByApps: ["kindred-connections", "best-life", "spark-of-hope", "kids-need-dads"],
    primarySource: "Kindred Connections backend/server.py + frontend/src/pages/Onboarding.js + Profile.js + design_guidelines.json",
    status: "extractable"
  },
  {
    slug: "becoming-growth-dashboard",
    name: "Becoming / Growth Dashboard",
    category: "growth",
    purpose: "A warm personal growth dashboard with reflection, goals, check-ins, readiness, ritual steps, alignment scoring, and streak protection.",
    capabilities: ["growth dashboard", "journal", "goals", "check-ins", "readiness sliders", "alignment score", "ritual steps", "streak pause"],
    usedByApps: ["kindred-connections", "best-life", "spark-of-hope", "kids-need-dads"],
    primarySource: "Kindred Connections backend/routers/becoming.py + streak.py + frontend/src/pages/Becoming.js + Journal.js + Goals.js",
    status: "extractable"
  },
  {
    slug: "public-invite-loop",
    name: "Public Invite Loop",
    category: "communication",
    purpose: "Trusted peer invitation with situational share messages, public invite landing pages, and signup attribution.",
    capabilities: ["invite codes", "referrals", "share messages", "public invite page", "signup attribution", "friend growth loop"],
    usedByApps: ["kindred-connections", "spark-of-hope", "churchconnect", "live-on-mission"],
    primarySource: "Kindred Connections backend/routers/invites.py + frontend/src/pages/Invite.js + PublicInvite.js + Auth.js",
    status: "extractable"
  },
  {
    slug: "public-profile-og-sharing",
    name: "Public Profile & Share Cards",
    category: "web",
    purpose: "Public profile pages and rich share previews, including generated Open Graph HTML and image cards.",
    capabilities: ["public profile", "share card", "og image", "social preview", "public handle", "profile sharing"],
    usedByApps: ["kindred-connections", "spark-of-hope", "churchconnect", "easy-peasy-website"],
    primarySource: "Kindred Connections backend/routers/public_profile.py + frontend/src/pages/PublicProfile.js + Settings.js",
    status: "extractable"
  },
  {
    slug: "event-curation-service-loop",
    name: "Event Curation & Service Loop",
    category: "operations",
    purpose: "Events, RSVP, attendance verification, admin curation, webhook imports, and recommendations that move personal need into service action.",
    capabilities: ["events", "rsvp", "attendance", "event import", "event curation", "webhooks", "service prescription", "admin event review"],
    usedByApps: ["kindred-connections", "live-on-mission", "churchconnect"],
    primarySource: "Kindred Connections backend/routers/events.py + event_curation.py + webhooks.py + loneliness_prescription.py + frontend/src/pages/Events.js + EventCreate.js + EventDetail.js + admin/AdminEventsCurate.js",
    status: "extractable"
  },
  {
    slug: "relationship-repair",
    name: "Relationship Repair & Mediation",
    category: "care",
    purpose: "Guided forgiveness, reflection, letter drafting, connection reflection, and two-person mediation.",
    capabilities: ["forgiveness", "mediation", "conflict reflection", "letter drafting", "repair journey", "connection reflection", "co-parenting support"],
    usedByApps: ["kindred-connections", "kids-need-dads", "childfirst-solutions"],
    primarySource: "Kindred Connections backend/routers/forgiveness.py + frontend/src/pages/Forgiveness.js + ForgivenessJourney.js + Mediation.js + ConnectionReflection.js",
    status: "extractable"
  },
  {
    slug: "admin-ops-moderation",
    name: "Admin Ops & Moderation",
    category: "operations",
    purpose: "Owner/admin console for users, reports, pods/events, operations, settings, AI usage, audit logs, suspension, and soft delete.",
    capabilities: ["admin dashboard", "user management", "reports", "moderation", "operations", "settings", "ai usage", "audit log", "soft delete"],
    usedByApps: ["kindred-connections", "churchconnect", "childfirst-solutions", "toner-management"],
    primarySource: "Kindred Connections backend/routers/admin.py + backend/core.py + frontend/src/pages/admin/*",
    status: "extractable"
  },
  {
    slug: "needs-helper-matching",
    name: "Needs ↔ Helper Matching",
    category: "connection",
    purpose: "Match a need with a helper (asymmetric) — one engine behind every needs/service/outreach feature.",
    capabilities: ["need matching", "helper matching", "service requests", "outreach", "pay it forward"],
    usedByApps: ["live-on-mission", "churchconnect"],
    primarySource: "ChurchConnect backend/routes/church_outreach.py + care.py + pay_it_forward.py",
    status: "extractable"
  },
  {
    slug: "communication",
    name: "Communication",
    category: "communication",
    purpose: "The pipes — messaging, SMS, email, broadcasts, notifications — shared by most apps.",
    capabilities: ["messaging", "sms", "email", "broadcast", "notifications", "campaigns", "recipient targeting"],
    usedByApps: ["churchconnect", "live-on-mission", "kindred-connections"],
    primarySource: "ChurchConnect src/components/BroadcastHub.tsx + backend/routes/broadcasting.py + church_sms.py + email_service.py",
    status: "extractable"
  },
  {
    slug: "directory-community",
    name: "Directory & Community",
    category: "communication",
    purpose: "Member directories, public community portals, and discovery.",
    capabilities: ["directory", "community portal", "discovery", "public profiles", "rosters"],
    usedByApps: ["churchconnect", "milstead-us"],
    primarySource: "ChurchConnect src/components/ChurchDirectory.tsx + CommunityPortal.tsx + ChurchDiscovery.tsx",
    status: "extractable"
  },
  {
    slug: "events-scheduling",
    name: "Events & Scheduling",
    category: "operations",
    purpose: "Create an event, book the room, and take RSVPs — one flow, two stages, not two jobs.",
    capabilities: ["events", "rsvp", "calendar", "booking", "scheduling", "facilities"],
    usedByApps: ["churchconnect", "live-on-mission"],
    primarySource: "ChurchConnect backend/routes/events.py + event_management.py + facilities.py",
    status: "extractable"
  },
  {
    slug: "event-signups",
    name: "Event Sign-ups (no account)",
    category: "operations",
    purpose: "One event replaces the sign-up sheet, the vendor spreadsheet, the reminder calls and the flyer QR code: going / interested, volunteer shifts with waiting lists, vendor and sponsor applications, confirmation and day-before reminder emails, and a private link to cancel. No account for the person signing up.",
    capabilities: ["event sign-up", "rsvp without account", "volunteer shifts", "waiting list", "vendor applications", "sponsor levels", "day-before reminder", "calendar file", "qr poster", "distribution pickup windows"],
    usedByApps: ["commons", "neighborly"],
    primarySource: "Commons src/lib/commons/events.ts (rules, tested) + events.server.ts + migrations/0015_event_signups.sql + components/commons/event-signup.tsx + event-desk.tsx; plan in docs/EVENTS.md. Shape mirrors ChurchConnect public RSVP + event_volunteers.",
    status: "in_use"
  },
  {
    slug: "checkin",
    name: "Check-in",
    category: "operations",
    purpose: "Open a session, share a code, and record who arrived.",
    capabilities: ["check-in", "childcare check-in", "attendance"],
    usedByApps: ["churchconnect"],
    primarySource: "ChurchConnect backend/routes/checkin.py",
    status: "extractable"
  },
  {
    slug: "staffing",
    name: "Staffing",
    category: "operations",
    purpose: "Define roles, post shifts, and let people sign up to serve.",
    capabilities: ["staffing", "shifts", "volunteer sign-up", "ratios"],
    usedByApps: ["churchconnect"],
    primarySource: "ChurchConnect backend/routes/childcare_staffing.py",
    status: "extractable"
  },
  {
    slug: "intake",
    name: "Intake",
    category: "intake",
    purpose: "Guided problem → structured profile. Opportunity is intake for people; AppEngine is intake for builders.",
    capabilities: ["intake", "clarification", "structured capture", "problem framing"],
    usedByApps: ["churchconnect", "appengine"],
    primarySource: "AppEngine conversational intake + src/lib/engine/modules/guided-intake.ts",
    status: "in_use"
  },
  {
    slug: "recommendation-navigator",
    name: "Recommendation / Navigator",
    category: "intake",
    purpose: "Suggest the next app, person, or resource for where someone is.",
    capabilities: ["recommendation", "routing", "next step", "navigator"],
    usedByApps: ["best-life"],
    primarySource: "AppEngine opportunity-solution-path router + src/lib/engine/modules/recommendation-navigator.ts",
    status: "in_use"
  },
  {
    slug: "testimony-engine",
    name: "Testimony Engine",
    category: "content",
    purpose: "Capture, store, surface, and review real stories — and close the loop from solved problem back to testimony.",
    capabilities: ["testimony", "stories", "encouragement", "review queue", "approval"],
    usedByApps: ["live-on-mission", "spark-of-hope", "churchconnect"],
    primarySource:
      "Live On Mission /testimonies (live factory composition) + ChurchConnect backend/routes/testimonies.py (lineage). Spark public find door is /hope-stories — not this module. ChurchConnect public /testimonies is not TestimonyHub.",
    status: "in_use"
  },
  {
    slug: "scripture-sermon-tools",
    name: "Scripture & Sermon Tools",
    category: "content",
    purpose: "Scripture library/search and AI-assisted sermon prep, research, and suggestions.",
    capabilities: ["scripture library", "scripture search", "sermon prep", "sermon research", "reading"],
    usedByApps: ["churchconnect"],
    primarySource: "ChurchConnect backend/routes/scripture_library.py + scripture_ai.py + sermon_prep.py + src/components/ScriptureLibrary.tsx",
    status: "extractable"
  },
  {
    slug: "discipleship-content",
    name: "Discipleship & Content",
    category: "content",
    purpose: "Reading plans, devotionals, daily motivation, and challenges that move people forward.",
    capabilities: ["reading plans", "devotionals", "daily motivation", "challenges", "discipleship"],
    usedByApps: ["churchconnect", "best-life", "spark-of-hope"],
    primarySource: "ChurchConnect backend/routes/reading_plans.py + devotionals.py + discipleship_routes.py + challenges.py",
    status: "extractable"
  },
  {
    slug: "live-service-streaming",
    name: "Live Service & Streaming",
    category: "media",
    purpose: "Live worship/service control, streaming, recording, and service planning.",
    capabilities: ["live streaming", "service control", "worship planning", "recording", "presentation"],
    usedByApps: ["churchconnect"],
    primarySource: "ChurchConnect src/components/LiveStreamManager.tsx + ServiceController.tsx + WorshipServicePlanner.tsx + backend/routes/streaming.py",
    status: "extractable"
  },
  {
    slug: "care-counseling",
    name: "Care & Counseling",
    category: "care",
    purpose: "Care requests, counseling, and encouragement loops so no one in crisis is missed.",
    capabilities: ["care requests", "counseling", "encouragement", "follow-up care"],
    usedByApps: ["churchconnect", "kids-need-dads"],
    primarySource: "ChurchConnect backend/routes/care.py + counselor.py + encouragement_loop.py",
    status: "extractable"
  },
  {
    slug: "mentorship-coaching",
    name: "Mentorship / Coaching",
    category: "growth",
    purpose: "Match mentors, run guidance/coaching, and pair people for growth.",
    capabilities: ["mentorship", "coaching", "guidance", "pairing"],
    usedByApps: ["spark-of-hope", "best-life", "kids-need-dads"],
    primarySource: "Kindred-Connection (GitHub) backend/routers/coaching.py + ChurchConnect backend/routes/counselor.py",
    status: "extractable"
  },
  {
    slug: "growth-tracking",
    name: "Growth Tracking",
    category: "growth",
    purpose: "Habits, goals, reading progress, skills, and milestones over time.",
    capabilities: ["habits", "goals", "progress", "skills", "tracking", "milestones"],
    usedByApps: ["best-life", "churchconnect"],
    primarySource: "ChurchConnect backend/routes/reading_plans.py + challenges.py (progress tracking)",
    status: "extractable"
  },
  {
    slug: "crm-follow-up",
    name: "CRM / Follow-up",
    category: "operations",
    purpose: "Track people and automate follow-up so no one falls through the cracks (guests, members, leads).",
    capabilities: ["crm", "follow-up", "guest management", "people records", "pipeline", "reminders"],
    usedByApps: ["churchconnect", "toner-management"],
    primarySource: "ChurchConnect backend/routes/church_crm.py + people.py + src/components/ConnectionInbox.tsx + GuestManagement.tsx",
    status: "extractable"
  },
  {
    slug: "volunteer-safety",
    name: "Volunteer & Safety",
    category: "safety",
    purpose: "Volunteer scheduling plus background checks and waivers for safe service.",
    capabilities: ["volunteer scheduling", "background checks", "waivers", "compliance", "availability"],
    usedByApps: ["churchconnect", "live-on-mission"],
    primarySource: "ChurchConnect backend/routes/volunteer_force.py + background_checks.py + src/components/VolunteerAvailability.tsx + WaiverManagement.tsx",
    status: "extractable"
  },
  {
    slug: "payments-billing",
    name: "Payments, Billing & Giving",
    category: "commerce",
    purpose: "Donations, online giving, subscriptions, and invoicing.",
    capabilities: ["payments", "online giving", "donations", "billing", "subscriptions", "invoicing", "stripe"],
    usedByApps: ["churchconnect", "toner-management", "laser-engrave-market"],
    primarySource: "ChurchConnect backend/routes/stripe_payments.py + stripe_billing.py + universal_giving.py + src/components/OnlineGiving.tsx",
    status: "extractable"
  },
  {
    slug: "website-builder",
    name: "Website Builder",
    category: "web",
    purpose: "Generate simple sites and branded landing pages fast.",
    capabilities: ["website builder", "landing pages", "site generation", "branded pages"],
    usedByApps: ["easy-peasy-website", "churchconnect", "milstead-us"],
    primarySource: "easypeazy (GitHub, Easy Peasy) src/components/WebsitesAndDomains.tsx + LandingPage.tsx + ChurchConnect src/components/WebsiteSetupWizard.tsx",
    status: "extractable"
  },
  {
    slug: "domains-publishing",
    name: "Domains & Publishing",
    category: "web",
    purpose: "Register domains and publish/hand off generated sites (incl. WordPress).",
    capabilities: ["domain registration", "publishing", "site handoff", "wordpress"],
    usedByApps: ["easy-peasy-website", "churchconnect"],
    primarySource: "easypeazy DomainSearchModal + AppEngine src/lib/engine/modules/domains-publishing.ts",
    status: "in_use"
  },
  {
    slug: "branding-design",
    name: "Branding & Design",
    category: "design",
    purpose: "In-app design editing, templates, branding settings, and logo/icon generation.",
    capabilities: ["design editor", "templates", "branding", "logo generation", "icons"],
    usedByApps: ["churchconnect", "iconium"],
    primarySource: "ChurchConnect src/components/CanvaDesignHub.tsx + InAppDesignEditor.tsx + ChurchBrandingSettings.tsx (Iconium is an early ~11KB stub, not a source yet)",
    status: "extractable"
  },
  {
    slug: "ai-assist",
    name: "AI Assist",
    category: "ai",
    purpose: "AI services for content generation, scripture/sermon help, and media analysis.",
    capabilities: ["ai content", "ai scripture", "video analysis", "summarization", "suggestions"],
    usedByApps: ["churchconnect", "iconium"],
    primarySource: "ChurchConnect backend/routes/ai_services.py + scripture_ai.py + church_video_analyzer.py",
    status: "extractable"
  },
  {
    slug: "analytics-hope-index",
    name: "Analytics / Hope Index",
    category: "analytics",
    purpose: "Reporting, engagement metrics, surveys, and a cross-app hope/belonging index.",
    capabilities: ["analytics", "reporting", "surveys", "user analytics", "hope index", "dashboards"],
    usedByApps: ["churchconnect", "spark-of-hope", "best-life"],
    primarySource: "ChurchConnect backend/routes/reporting.py + user_analytics.py + src/components/SurveyAnalytics.tsx",
    status: "extractable"
  },
  {
    slug: "idea-capture-forge",
    name: "Idea Capture & Content Forge",
    category: "intake",
    purpose: "Capture an idea by voice, photo, OCR, or text, then forge/polish it into an article, post, app, or video. AppEngine's idea front door.",
    capabilities: ["voice capture", "photo/ocr capture", "transcription", "idea forge", "content polish", "quick note"],
    usedByApps: ["churchconnect", "spark-of-hope"],
    primarySource: "ideas (GitHub) src/components/VoiceRecorderModal.jsx + OcrCard.jsx + TranscribeCard.jsx + ForgeModal.jsx + PolishModal.jsx + forge.js",
    status: "extractable"
  },
  {
    slug: "marketplace-orders",
    name: "Marketplace & Orders",
    category: "commerce",
    purpose: "Online store: product catalog, checkout that collects payment (Stripe), related items, customer price levels and per-customer prices, offers/negotiated prices, vendor/maker management.",
    capabilities: ["product catalog", "orders", "checkout", "online payment", "related items", "customer pricing", "wholesale pricing", "offers", "negotiated prices", "vendor management", "inventory", "marketplace"],
    usedByApps: ["laser-engrave-market"],
    primarySource: "LaserEngraving (GitHub) src/components/ProductCatalogEnhanced.tsx + OrderAllocation.tsx + CheckoutForm.tsx + MakerManagement.tsx + JeepFix PartsMarketplacePage.tsx",
    status: "extractable"
  },
  {
    slug: "design-studio",
    name: "Design Studio & File Upload",
    category: "design",
    purpose: "Custom design canvas, asset upload, fonts, mockup generation, and proof preview.",
    capabilities: ["design canvas", "file upload", "asset catalog", "mockup generation", "fonts", "proof preview"],
    usedByApps: ["laser-engrave-market", "iconium"],
    primarySource: "LaserEngraving (GitHub) src/components/CustomizationCanvas.tsx + DesignAssetUpload.tsx + FileUpload.tsx + MakerMockupGenerator.tsx + GoogleFontPicker.tsx",
    status: "extractable"
  },
  {
    slug: "case-management",
    name: "Case Management & Documentation",
    category: "operations",
    purpose: "Case timelines, document parsing, court-ready summaries, and agreement/attendance/exchange tracking.",
    capabilities: ["case timeline", "document center", "document parsing", "court-ready summary", "agreement tracking", "attendance tracking"],
    usedByApps: ["childfirst-solutions", "kids-need-dads"],
    primarySource: "childfirst-solutions (GitHub) src/components/CaseTimeline.tsx + DocumentCenter.tsx + CourtReadySummaryCard.tsx + AgreementTrackerCard.tsx + RebuildingDads CourtDocumentation.tsx",
    status: "extractable"
  },
  {
    slug: "mediated-communication",
    name: "Mediated Communication",
    category: "communication",
    purpose: "AI-assisted neutral, conflict-reducing communication with exchange notes and conflict tracking.",
    capabilities: ["neutral messaging", "conflict reduction", "communication insights", "exchange notes", "ai tone assist"],
    usedByApps: ["childfirst-solutions", "kids-need-dads"],
    primarySource: "childfirst-solutions (GitHub) src/components/CommunicationAssistant.tsx + ConflictReductionCard.tsx + CommunicationInsightsCard.tsx + ExchangeNotesCard.tsx",
    status: "extractable"
  },
  {
    slug: "knowledge-base",
    name: "Knowledge Base & Troubleshooting",
    category: "content",
    purpose: "Community Q&A, troubleshooting wizards, and solution guides with parts/resources.",
    capabilities: ["q&a", "troubleshooting wizard", "solution guides", "categories", "how-to"],
    usedByApps: ["churchconnect"],
    primarySource: "JeepFix (GitHub) src/components/TroubleshootingWizard.tsx + ProblemDetailPage.tsx + SolutionPartsList.tsx + CategoryPage.tsx",
    status: "extractable"
  },
  {
    slug: "mutual-aid-benevolence",
    name: "Mutual Aid & Benevolence",
    category: "care",
    purpose: "Community aid funds, aid applications, benevolence cases, and stewardship.",
    capabilities: ["aid applications", "benevolence fund", "benevolence cases", "stewardship", "financial assistance"],
    usedByApps: ["churchconnect", "kids-need-dads", "live-on-mission"],
    primarySource: "RebuildingDads (GitHub) src/components/MutualAidApplication.tsx + BrotherhoodFundSettings.tsx + honestly src/components/CreateCase.js + CaseDetail.js",
    status: "extractable"
  },
  {
    slug: "achievements-gamification",
    name: "Achievements & Gamification",
    category: "growth",
    purpose: "Badges, achievements, streaks, rewards, and leaderboards that reinforce momentum.",
    capabilities: ["badges", "achievements", "streaks", "rewards", "leaderboards"],
    usedByApps: ["best-life", "live-on-mission", "kids-need-dads"],
    primarySource: "RebuildingDads (GitHub) src/components/AchievementsBadge.tsx + JeepFix RewardsPage.tsx + LeaderboardPage.tsx + Kindred-Connection backend/routers/streak.py",
    status: "extractable"
  },
  {
    slug: "ratings-reviews",
    name: "Ratings & Reviews",
    category: "operations",
    purpose: "Ratings, reviews, and reputation for makers, content, and churches.",
    capabilities: ["ratings", "reviews", "reputation", "feedback"],
    usedByApps: ["laser-engrave-market", "churchconnect"],
    primarySource: "JeepFix (GitHub) src/components/RatingModal.tsx + LaserEngraving MakerReview.tsx + ChurchConnect backend/routes/church_reviews.py",
    status: "extractable"
  },
  {
    slug: "finance-accounting",
    name: "Finance & Accounting",
    category: "commerce",
    purpose: "Budgets, expense tracking, and giving/financial reports for an organization.",
    capabilities: ["budgets", "expense tracking", "giving reports", "financial reporting", "accounting"],
    usedByApps: ["churchconnect"],
    primarySource: "Association (GitHub) src/components/BudgetOverview.tsx + ExpenseTracking.tsx + GivingReports.tsx + Finances.tsx",
    status: "extractable"
  },
  {
    slug: "multi-org-association",
    name: "Multi-Org / Association",
    category: "operations",
    purpose: "Manage many organizations (e.g. churches) under one association, with profiles and rollups.",
    capabilities: ["multi-org", "association management", "org profiles", "rollups", "tiered access"],
    usedByApps: ["churchconnect"],
    primarySource: "Association (GitHub) src/components/AssociationManagement.tsx + ChurchManagement.tsx + ChurchProfileFields.tsx",
    status: "extractable"
  },
  {
    slug: "media-recording",
    name: "Media Recording & Clips",
    category: "media",
    purpose: "Record video/audio, capture quick recordings, and produce shareable clips.",
    capabilities: ["video recording", "audio recording", "quick record", "clips", "recordings library"],
    usedByApps: ["churchconnect", "spark-of-hope"],
    primarySource: "honestly (GitHub) src/components/VideoRecorder.js + QuickRecord.js + RecordingsTab.js + Snip.Show (clips)",
    status: "extractable"
  },
  {
    slug: "fleet-monitoring-agent",
    name: "Fleet Monitoring Agent",
    category: "operations",
    purpose: "Register customer devices, collect readings/heartbeats, detect toner status, and surface fleet health.",
    capabilities: ["device registration", "monitoring agent", "heartbeat", "readings", "fleet health", "printer status"],
    usedByApps: ["toner-management"],
    primarySource: "TonerTrackerPro monitoring installers + toner-management-app server/routes/agent.ts + customer inventory routes",
    status: "extractable"
  },
  {
    slug: "supplier-order-automation",
    name: "Supplier Ordering Automation",
    category: "commerce",
    purpose: "Forecast supply needs, compare vendor pricing, automate purchase/order flows, and reconcile fulfillment.",
    capabilities: ["supplier pricing", "auto ordering", "demand forecasts", "order reconciliation", "fulfillment", "shipment labels"],
    usedByApps: ["toner-management"],
    primarySource: "toner-management-app server/routes/supplier.ts + AutoOrderSettings.tsx + SupplierIntegration.tsx + TonerTrackerPro order automation services",
    status: "extractable"
  },
  {
    slug: "proof-approval-artifact",
    name: "Proof Approval Artifact",
    category: "safety",
    purpose: "Generate and preserve an immutable customer approval proof before customized physical work is produced.",
    capabilities: ["proof preview", "approval lock", "immutable artifact", "customer signoff", "production handoff"],
    usedByApps: ["laser-engrave-market"],
    primarySource: "LaserEngraving CustomizationCanvas.tsx + DesignPreview.tsx + ShareDesignDialog.tsx + SharedDesignLanding.tsx",
    status: "extractable"
  },
  {
    slug: "content-publishing-scheduler",
    name: "Content Publishing Scheduler",
    category: "media",
    purpose: "Plan, schedule, publish, and repurpose content across creator channels from one workflow.",
    capabilities: ["content scheduling", "auto publishing", "repurposing", "channel management", "campaigns", "calendar"],
    usedByApps: ["snip-show"],
    primarySource: "Live publisher: ChurchConnect backend/routes/meta_connect.py + youtube_connect.py + run_due_scheduled_posts + utils/library_share.py (see source-of-truth/creator-content-pipeline.md). UI ideas: emergent frontend/src/pages/AutoSchedulerPage.js + SchedulerPage.js + Campaigns.js + backend/routes/scheduler.py + repurpose.py",
    status: "extractable"
  },
  {
    slug: "creator-analytics-coaching",
    name: "Creator Analytics & Coaching",
    category: "analytics",
    purpose: "Analyze content performance, algorithm signals, growth patterns, and next best actions for creators.",
    capabilities: ["creator analytics", "algorithm insights", "growth dashboard", "coaching", "performance reports"],
    usedByApps: ["snip-show"],
    primarySource: "emergent frontend/src/pages/AlgorithmInsights.js + GrowthDashboardPage.js + CoachingReportPage.js + backend/services/advanced_analytics.py + algorithm_tracker.py",
    status: "extractable"
  },
  {
    slug: "business-formation-provisioning",
    name: "Business Formation & Provisioning",
    category: "web",
    purpose: "Guide customers from site purchase into domain, email, business formation, and service provisioning.",
    capabilities: ["business formation", "domain provisioning", "email provisioning", "client portal", "checkout", "service request"],
    usedByApps: ["easy-peasy-website"],
    primarySource: "Easy Peazy Websites backend/provisioner.py + BusinessFormation.jsx + SignupPage.jsx + ClientPortal.jsx + provisioning tests",
    status: "extractable"
  },
  {
    slug: "brand-kit-generator",
    name: "Brand Kit Generator",
    category: "design",
    purpose: "Turn brand prompts into logo concepts, SVG previews, palettes, and exportable starter identity assets.",
    capabilities: ["brand prompt", "logo generation", "svg export", "palette", "concept cards", "brand kit"],
    usedByApps: ["iconium", "easy-peasy-website"],
    primarySource: "Iconium src/components/BrandPrompt.tsx + ConceptCards.tsx + LogoPreview.tsx + src/lib/logo-generator.ts + svg-engine.ts",
    status: "extractable"
  },
  {
    slug: "location-proximity",
    name: "Location & Proximity",
    category: "foundation",
    purpose:
      "One shared place/geo layer: geocode once, store once, and answer \"what is near me\" for every app — churches, serving opportunities, community happenings, meetups, makers, and distance-based matching — with privacy tiers and write-time fuzzing baked in (bands only between people).",
    capabilities: ["geocoding cache", "device geolocation opt-in + clear", "radius search", "distance sort", "distance bands", "privacy tiers", "location fuzzing", "zip-centroid fallback"],
    usedByApps: ["churchconnect", "kindred-connections", "live-on-mission", "laser-engrave-market", "kids-need-dads"],
    primarySource: "AppEngine db/location-proximity-schema.sql + src/lib/geo/location-proximity.ts (PostGIS geo_places + RPCs); mined from ChurchConnect backend/utils/geo.py geocode-on-save + Kindred Connections frontend/src/pages/Settings.js device opt-in",
    status: "extractable"
  },
  {
    slug: "content-edit",
    name: "Click-to-edit content",
    category: "design",
    purpose: "Owner-gated inline edit of page text so a real person can fix copy without an agent round-trip.",
    capabilities: ["inline edit", "content overrides", "reset to original"],
    usedByApps: ["kids-need-dads", "united-under-god"],
    primarySource: "AppEngine src/lib/engine/modules/content-edit.ts",
    status: "in_use"
  },
  {
    slug: "membership-registry",
    name: "Membership registry",
    category: "operations",
    purpose: "Free membership statements, a public directory, and a verifiable badge.",
    capabilities: ["join", "directory", "badge", "approval queue"],
    usedByApps: ["united-under-god"],
    primarySource: "AppEngine src/lib/engine/modules/membership-registry.ts + uug-website /join",
    status: "in_use"
  },
  {
    slug: "asset-claim",
    name: "Asset claims",
    category: "operations",
    purpose: "Claim and track equipment or property so nothing is lost between people.",
    capabilities: ["claims", "status", "assignment"],
    usedByApps: ["toner-management"],
    primarySource: "AppEngine src/lib/engine/modules/asset-claim.ts",
    status: "in_use"
  },
  {
    slug: "growth-telemetry",
    name: "Growth telemetry",
    category: "analytics",
    purpose: "Honest, privacy-respecting usage so we can see if an app is actually helping.",
    capabilities: ["page beacons", "origin allowlist", "no PII"],
    usedByApps: ["appengine"],
    primarySource: "AppEngine src/lib/engine/modules/growth-telemetry.ts",
    status: "in_use"
  },
  {
    slug: "inventory-shelf",
    name: "Inventory shelf",
    category: "commerce",
    purpose: "Stock with quantity and use-by so short-dated goods go out first.",
    capabilities: ["shelf", "quantity", "use-by"],
    usedByApps: ["plenty"],
    primarySource: "Plenty pantry shelf (photo, quantity, use-by)",
    status: "in_use"
  },
  {
    slug: "donor-receipts",
    name: "Donor receipts",
    category: "commerce",
    purpose: "A plain record of what was given so donors can keep it — not tax advice.",
    capabilities: ["receipts", "in-kind", "donor record"],
    usedByApps: ["plenty", "churchconnect"],
    primarySource: "Plenty grocery-donor flow + ChurchConnect giving records",
    status: "in_use"
  },
  {
    slug: "waitlist-invites",
    name: "Waitlist invites",
    category: "connection",
    purpose: "Keep people who are waiting, then invite them when a door opens.",
    capabilities: ["waitlist", "ZIP invite", "open a door"],
    usedByApps: ["plenty"],
    primarySource: "Plenty bulk invites by ZIP / family traits",
    status: "in_use"
  },
  {
    slug: "feedback-pulse",
    name: "Pulse feedback",
    category: "operations",
    purpose: "Let people name a real issue so leaders are not flying blind.",
    capabilities: ["issues", "voice to leaders", "status"],
    usedByApps: ["pulse"],
    primarySource: "Pulse (issues board / seats)",
    status: "in_use"
  },
  {
    slug: "group-buy-campaigns",
    name: "Group buy",
    category: "commerce",
    purpose: "Lock a shared order so a group can buy together.",
    capabilities: ["campaigns", "lock date", "shared order"],
    usedByApps: ["united-under-god", "appengine"],
    primarySource: "AppEngine src/lib/group-buy + United Under God Connect",
    status: "in_use"
  }
];

export function loadModuleCatalog(): ModuleCatalog {
  return {
    kind: "module_catalog",
    schemaVersion: 1,
    modules: MODULES.map((module) => ({ ...module, capabilities: [...module.capabilities], usedByApps: [...module.usedByApps] })),
    guardrails: {
      reuseNeverRebuild: true,
      oneHomePerModule: true,
      customerDataStaysIsolated: true,
      noProviderNamesToUsers: true
    }
  };
}

export type ModuleMatch = {
  module: ModuleCatalogEntry;
  score: number;
  matchedOn: string[];
};

// Find reusable blocks for a described need, so a build reuses them instead of
// rebuilding. Matches the need's words against each module's name/capabilities/
// category/purpose. Returns highest-scoring first.
export function findModulesForNeed(need: string, catalog: ModuleCatalog = loadModuleCatalog()): ModuleMatch[] {
  const tokens = tokenize(need);
  if (!tokens.length) return [];

  const matches: ModuleMatch[] = [];
  for (const module of catalog.modules) {
    const haystack = [module.name, module.purpose, module.category, ...module.capabilities].join(" ").toLowerCase();
    const matchedOn: string[] = [];
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) {
        score += module.capabilities.some((capability) => capability.toLowerCase().includes(token)) ? 2 : 1;
        matchedOn.push(token);
      }
    }
    if (score > 0) {
      matches.push({ module, score, matchedOn });
    }
  }
  return matches.sort((a, b) => b.score - a.score);
}

function tokenize(value: string): string[] {
  const stop = new Set(["the", "a", "an", "and", "or", "for", "to", "of", "with", "need", "want", "help", "people", "app"]);
  return Array.from(
    new Set(
      value
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((token) => token.length > 2 && !stop.has(token))
    )
  );
}

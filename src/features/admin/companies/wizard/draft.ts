/**
 * The new-company wizard's draft and everything derived from it: the live
 * slug and initials, per-step validation, the scoped "what's inside" counts
 * and, at the end, a complete `Company` for `usePlatformStore.addCompany`.
 */
import { addDays } from "date-fns";
import { GHL_SCOPES } from "@/data/companies";
import { MODULE_BY_ID } from "@/data/modules";
import { companyMrr, PLAN_BY_ID } from "@/data/plans";
import { calcServiceInScope, priceBookItemInScope, templateInScope } from "@/lib/catalog";
import type { Company, GhlConnection, IndustryModule, ModuleId, PlanId } from "@/types";

export type StepId = "company" | "plan" | "industries" | "ghl" | "review";

export interface StepMeta {
  id: StepId;
  /** Short name in the stepper. */
  label: string;
  heading: string;
  description: string;
}

export const STEPS: readonly StepMeta[] = [
  {
    id: "company",
    label: "Company",
    heading: "Tell us about the company",
    description: "The account's name, where it works and who owns it. The owner gets the welcome email.",
  },
  {
    id: "plan",
    label: "Plan",
    heading: "Choose a plan",
    description: "Seats and included industries come with the plan. You can change it at any time.",
  },
  {
    id: "industries",
    label: "Industries",
    heading: "Activate industries",
    description:
      "Each industry brings its services, price book, estimate templates and calculator. Narrow one to the service lines a specialist sells.",
  },
  {
    id: "ghl",
    label: "GoHighLevel",
    heading: "Connect GoHighLevel",
    description: "One company, one GoHighLevel sub-account. Contacts, opportunities and appointments sync both ways.",
  },
  {
    id: "review",
    label: "Review",
    heading: "Review and create",
    description: "The workspace is created empty — the owner alone, the catalog copied in, calculators unpublished.",
  },
];

export type GhlMode = "now" | "later";

export interface CompanyDraft {
  name: string;
  city: string;
  state: string;
  phone: string;
  website: string;
  ownerName: string;
  ownerEmail: string;
  brandColor: string;
  plan: PlanId;
  trial: boolean;
  /** Live modules, in the order they were picked. */
  modules: ModuleId[];
  /** Modules narrowed to some service lines (category ids). Absent = all service lines. */
  scope: Partial<Record<ModuleId, string[]>>;
  ghlMode: GhlMode;
  locationId: string;
  token: string;
}

/** Eight calm brand colours that keep white initials readable in both themes. */
export const BRAND_SWATCHES: readonly { name: string; value: string }[] = [
  { name: "Blue", value: "oklch(0.53 0.17 260)" },
  { name: "Teal", value: "oklch(0.56 0.1 200)" },
  { name: "Green", value: "oklch(0.52 0.12 158)" },
  { name: "Sage", value: "oklch(0.57 0.1 128)" },
  { name: "Amber", value: "oklch(0.64 0.15 68)" },
  { name: "Terracotta", value: "oklch(0.56 0.15 36)" },
  { name: "Plum", value: "oklch(0.52 0.14 345)" },
  { name: "Violet", value: "oklch(0.52 0.16 292)" },
];

export const TRIAL_DAYS = 14;

export function emptyDraft(): CompanyDraft {
  return {
    name: "",
    city: "",
    state: "",
    phone: "",
    website: "",
    ownerName: "",
    ownerEmail: "",
    brandColor: BRAND_SWATCHES[0].value,
    plan: "growth",
    trial: true,
    modules: [],
    scope: {},
    ghlMode: "later",
    locationId: "",
    token: "",
  };
}

/* ── Derived identity ──────────────────────────────────────────────────── */

/** "Desert Bath & Tile Co." → "desert-bath-tile-co" */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

/** The slug, made unique against the slugs already taken ("-2", "-3" …). */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  const root = base || "company";
  if (!taken.has(root)) return root;
  for (let n = 2; ; n += 1) {
    const candidate = `${root}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

const SMALL_WORDS = new Set(["and", "the", "of", "a", "co", "inc", "llc"]);

/** "Summit Home Services" → "SH" · "Luxe Bath & Remodel" → "LB" · "Acme" → "AC" */
export function companyInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const meaningful = words.filter((word) => !SMALL_WORDS.has(word.toLowerCase()));
  const pick = meaningful.length > 0 ? meaningful : words;
  if (pick.length === 0) return "";
  if (pick.length === 1) return pick[0].slice(0, 2).toUpperCase();
  return (pick[0][0] + pick[1][0]).toUpperCase();
}

const TIMEZONES: Record<string, readonly string[]> = {
  "America/New_York": ["CT", "DC", "DE", "FL", "GA", "IN", "KY", "MA", "MD", "ME", "MI", "NC", "NH", "NJ", "NY", "OH", "PA", "RI", "SC", "VA", "VT", "WV"],
  "America/Chicago": ["AL", "AR", "IA", "IL", "KS", "LA", "MN", "MO", "MS", "ND", "NE", "OK", "SD", "TN", "TX", "WI"],
  "America/Denver": ["CO", "ID", "MT", "NM", "UT", "WY"],
  "America/Phoenix": ["AZ"],
  "America/Los_Angeles": ["CA", "NV", "OR", "WA"],
  "America/Anchorage": ["AK"],
  "Pacific/Honolulu": ["HI"],
};

/** The company's timezone from its state (Central when unknown). */
export function timezoneFor(state: string): string {
  const code = state.trim().toUpperCase();
  for (const [zone, states] of Object.entries(TIMEZONES)) {
    if (states.includes(code)) return zone;
  }
  return "America/Chicago";
}

/** "summithomeatx.com" → "https://summithomeatx.com"; empty stays empty. */
export function normalizeWebsite(website: string): string {
  const trimmed = website.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** "https://www.summithomeatx.com/about" → "summithomeatx.com" */
export function websiteDomain(website: string): string | undefined {
  try {
    const host = new URL(normalizeWebsite(website)).hostname.replace(/^www\./, "");
    return host.includes(".") ? host : undefined;
  } catch {
    return undefined;
  }
}

/* ── Industries and scope ──────────────────────────────────────────────── */

export interface ModuleContents {
  categories: number;
  templates: number;
  priceBook: number;
  /** Calculator flows (0 when the narrowed lines have none). */
  flows: number;
}

/** What a module brings in, narrowed to `categoryIds` when given. */
export function moduleContents(mod: IndustryModule, categoryIds?: readonly string[]): ModuleContents {
  if (!categoryIds) {
    return {
      categories: mod.serviceCategories.length,
      templates: mod.estimateTemplates.length,
      priceBook: mod.priceBook.length,
      flows: mod.calculator?.services.length ?? 0,
    };
  }
  const company = { serviceScope: { [mod.id]: [...categoryIds] } };
  return {
    categories: categoryIds.length,
    templates: mod.estimateTemplates.filter((template) => templateInScope(company, template)).length,
    priceBook: mod.priceBook.filter((item) => priceBookItemInScope(company, item)).length,
    flows: mod.calculator?.services.filter((service) => calcServiceInScope(company, mod.id, service)).length ?? 0,
  };
}

/** The draft's scope as `Company.serviceScope`: only real narrowings, never "every line". */
export function serviceScopeOf(draft: Pick<CompanyDraft, "modules" | "scope">): Company["serviceScope"] {
  const entries = draft.modules.flatMap((moduleId) => {
    const chosen = draft.scope[moduleId];
    const all = MODULE_BY_ID[moduleId].serviceCategories.length;
    return chosen && chosen.length > 0 && chosen.length < all ? [[moduleId, chosen] as const] : [];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function draftMrr(draft: Pick<CompanyDraft, "plan" | "modules">): number {
  return companyMrr(draft.plan, draft.modules);
}

/* ── GoHighLevel test ──────────────────────────────────────────────────── */

export type GhlTestState =
  | { status: "idle" }
  | { status: "testing"; passed: number }
  | { status: "passed" }
  | { status: "failed"; passed: number; error: string };

/** The checks "Test connection" runs, in order. */
export function ghlChecks(draft: Pick<CompanyDraft, "name">): string[] {
  return [
    "Private integration token accepted",
    `Sub-account found${draft.name.trim() ? ` · ${draft.name.trim()}` : ""}`,
    `${GHL_SCOPES.length} of ${GHL_SCOPES.length} scopes granted`,
    "Sales pipeline and calendar ready",
  ];
}

/** Which check fails for these credentials, and why — undefined when they all pass. */
export function ghlFailure(draft: Pick<CompanyDraft, "locationId" | "token">): { at: number; error: string } | undefined {
  const token = draft.token.trim();
  const location = draft.locationId.trim();
  if (!/^pit-[a-z0-9-]{12,}$/i.test(token)) {
    return { at: 0, error: "That isn't a private integration token — they start with “pit-”. Create one in GoHighLevel › Settings › Private integrations." };
  }
  if (!/^[A-Za-z0-9]{16,24}$/.test(location)) {
    return { at: 1, error: "No sub-account has that location ID. Copy it from GoHighLevel › Settings › Business profile." };
  }
  return undefined;
}

/** A plausible test sub-account, for demos. */
export function sampleCredentials(): Pick<CompanyDraft, "locationId" | "token"> {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789";
  const hex = "0123456789abcdef";
  const pick = (set: string, n: number): string =>
    Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join("");
  return {
    locationId: pick(chars, 20),
    token: `pit-${pick(hex, 8)}-${pick(hex, 4)}-${pick(hex, 4)}-${pick(hex, 4)}-${pick(hex, 12)}`,
  };
}

/* ── Validation ────────────────────────────────────────────────────────── */

export type DraftErrors = Record<string, string>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateStep(step: StepId, draft: CompanyDraft, test: GhlTestState): DraftErrors {
  const errors: DraftErrors = {};
  if (step === "company") {
    if (!draft.name.trim()) errors.name = "Enter the company's name";
    if (!draft.city.trim()) errors.city = "Enter a city";
    if (!/^[A-Za-z]{2}$/.test(draft.state.trim())) errors.state = "Two letters, like TX";
    if (!draft.ownerName.trim()) errors.ownerName = "Enter the owner's name";
    if (!EMAIL.test(draft.ownerEmail.trim())) errors.ownerEmail = "Enter an email like jordan@example.com";
    // Optional, but a part of a number would put a "Call" button on the estimator that reaches nobody.
    if (draft.phone.trim() && draft.phone.replace(/\D/g, "").length !== 10) {
      errors.phone = "Enter a 10-digit phone number, or leave it blank";
    }
    if (draft.website.trim() && !websiteDomain(draft.website)) errors.website = "Enter a web address like example.com";
  }
  if (step === "industries") {
    if (draft.modules.length === 0) errors.modules = "Pick at least one industry";
    for (const moduleId of draft.modules) {
      const chosen = draft.scope[moduleId];
      if (chosen && chosen.length === 0) errors[`scope:${moduleId}`] = "Pick at least one service line";
    }
  }
  if (step === "ghl" && draft.ghlMode === "now") {
    if (!draft.locationId.trim()) errors.locationId = "Paste the sub-account's location ID";
    if (!draft.token.trim()) errors.token = "Paste a private integration token";
    if (draft.locationId.trim() && draft.token.trim() && test.status !== "passed") {
      errors.ghl = "Test the connection first — or connect later";
    }
  }
  return errors;
}

/* ── The company ───────────────────────────────────────────────────────── */

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "Bathroom remodels in Scottsdale" · "HVAC and plumbing in Denver" */
export function draftTagline(draft: Pick<CompanyDraft, "modules" | "scope" | "city">): string {
  const parts = draft.modules.map((moduleId) => {
    const mod = MODULE_BY_ID[moduleId];
    const chosen = draft.scope[moduleId];
    if (chosen && chosen.length > 0 && chosen.length < mod.serviceCategories.length) {
      return joinNames(
        mod.serviceCategories.filter((category) => chosen.includes(category.id)).map((category) => category.name.toLowerCase()),
      );
    }
    return moduleId === "hvac" ? "HVAC" : mod.name.toLowerCase();
  });
  const what = joinNames(parts);
  const sentence = what.charAt(0).toUpperCase() + what.slice(1);
  return draft.city.trim() ? `${sentence} in ${draft.city.trim()}` : sentence;
}

/** A complete company account from the draft. Seat limit and MRR are recomputed by the store anyway. */
export function buildCompany(draft: CompanyDraft, existing: readonly Company[], test: GhlTestState, now: Date): Company {
  const name = draft.name.trim();
  const slug = uniqueSlug(slugify(name), new Set(existing.map((c) => c.slug)));
  const ids = new Set(existing.map((c) => c.id));
  let id = `co_${slug}`;
  for (let n = 2; ids.has(id); n += 1) id = `co_${slug}-${n}`;
  const at = now.toISOString();
  const website = normalizeWebsite(draft.website);
  const domain = websiteDomain(website);
  const ownerEmail = draft.ownerEmail.trim();
  const connected = draft.ghlMode === "now" && test.status === "passed";

  const ghl: GhlConnection = connected
    ? {
        status: "connected",
        locationId: draft.locationId.trim(),
        locationName: name,
        tokenLast4: draft.token.trim().slice(-4),
        scopes: [...GHL_SCOPES],
        connectedAt: at,
        lastSyncAt: at,
        pipelineName: "Sales Pipeline",
        calendarName: "Service Calendar",
        contactsSynced: 0,
        opportunitiesSynced: 0,
        appointmentsSynced: 0,
        errors24h: 0,
        avgLatencyMs: 214,
        webhooks: "healthy",
      }
    : {
        status: "pending",
        locationId: draft.locationId.trim(),
        locationName: name,
        tokenLast4: "",
        scopes: [],
        pipelineName: "Sales Pipeline",
        calendarName: "Service Calendar",
        contactsSynced: 0,
        opportunitiesSynced: 0,
        appointmentsSynced: 0,
        errors24h: 0,
        avgLatencyMs: 0,
        webhooks: "not_configured",
      };

  const serviceScope = serviceScopeOf(draft);
  return {
    id,
    slug,
    name,
    initials: companyInitials(name),
    brandColor: draft.brandColor,
    tagline: draftTagline(draft),
    city: draft.city.trim(),
    state: draft.state.trim().toUpperCase(),
    phone: draft.phone,
    email: domain ? `hello@${domain}` : ownerEmail,
    website,
    timezone: timezoneFor(draft.state),
    ownerName: draft.ownerName.trim(),
    ownerEmail,
    plan: draft.plan,
    status: draft.trial ? "trial" : "onboarding",
    modules: [...draft.modules],
    ...(serviceScope && { serviceScope }),
    seatsUsed: 1,
    seatLimit: PLAN_BY_ID[draft.plan].seatsIncluded,
    createdAt: at,
    ...(draft.trial && { trialEndsAt: addDays(now, TRIAL_DAYS).toISOString() }),
    mrr: companyMrr(draft.plan, draft.modules),
    health: connected ? 66 : 58,
    ghl,
  };
}

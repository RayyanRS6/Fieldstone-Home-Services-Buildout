/**
 * The seeded company accounts (tenants). All fictional.
 *
 * The first three are the client's stated scenarios — a multi-service company,
 * an HVAC-only company and a bathroom-renovation company. The other six make
 * the admin console feel lived-in: together the nine cover every account
 * status and every GoHighLevel connection state.
 *
 * Timestamps are computed relative to now so the demo never goes stale.
 */
import { addDays, set, sub, subDays, subMinutes } from "date-fns";
import type { Company, GhlConnection } from "@/types";
import { companyMrr, PLAN_BY_ID } from "./plans";

const NOW = new Date();

/** ISO timestamp of `date`, pinned to a time of day so records read like office hours. */
function pin(date: Date, hours: number, minutes: number): string {
  return set(date, { hours, minutes, seconds: 0, milliseconds: 0 }).toISOString();
}

function minutesAgo(minutes: number): string {
  return subMinutes(NOW, minutes).toISOString();
}

/** Scopes the platform asks for on a company's GoHighLevel private integration token. */
export const GHL_SCOPES: string[] = [
  "contacts.readonly",
  "contacts.write",
  "opportunities.readonly",
  "opportunities.write",
  "calendars.readonly",
  "calendars.write",
  "calendars/events.readonly",
  "calendars/events.write",
  "conversations.readonly",
  "conversations.write",
  "conversations/message.write",
  "workflows.readonly",
];

/** A healthy connection with every scope granted — seeds in another state override what differs. */
function connected(fields: Omit<GhlConnection, "status" | "scopes" | "webhooks">): GhlConnection {
  return { status: "connected", scopes: [...GHL_SCOPES], webhooks: "healthy", ...fields };
}

/** Adds the fields that follow from the plan, so seat limits and MRR can't drift from pricing. */
function company(seed: Omit<Company, "seatLimit" | "mrr">): Company {
  return {
    ...seed,
    seatLimit: PLAN_BY_ID[seed.plan].seatsIncluded,
    // A suspended account bills nothing; a trial shows what it will pay once it converts.
    mrr: seed.status === "suspended" ? 0 : companyMrr(seed.plan, seed.modules),
  };
}

/** Every company account on the platform at boot. */
export const SEED_COMPANIES: Company[] = [
  // Scenario 1 — the multi-service company, and the default workspace.
  company({
    id: "co_summit",
    slug: "summit-home-services",
    name: "Summit Home Services",
    initials: "SH",
    brandColor: "oklch(0.55 0.18 258)", // confident blue
    tagline: "One call for your whole home",
    city: "Austin",
    state: "TX",
    phone: "(512) 555-0142",
    email: "hello@summithomeatx.com",
    website: "https://summithomeatx.com",
    timezone: "America/Chicago",
    ownerName: "Marcus Hale",
    ownerEmail: "marcus@summithomeatx.com",
    plan: "scale",
    status: "active",
    modules: ["hvac", "plumbing", "renovation"],
    // "HVAC, plumbing and bathroom renovation": the renovation module is granted for bathrooms only.
    serviceScope: { renovation: ["renovation-bathroom"] },
    seatsUsed: 22,
    createdAt: pin(sub(NOW, { months: 20, days: 23 }), 10, 24),
    health: 94,
    ghl: connected({
      locationId: "Qm7XvR2kLp9TzW4sNc8B",
      locationName: "Summit Home Services",
      tokenLast4: "9f3c",
      connectedAt: pin(sub(NOW, { months: 20, days: 21 }), 15, 10),
      lastSyncAt: minutesAgo(1),
      pipelineName: "Sales Pipeline",
      calendarName: "Service & Estimates",
      contactsSynced: 6284,
      opportunitiesSynced: 1912,
      appointmentsSynced: 4376,
      errors24h: 1,
      avgLatencyMs: 236,
    }),
  }),

  // Scenario 2 — HVAC only.
  company({
    id: "co_northwind",
    slug: "northwind-heating-air",
    name: "Northwind Heating & Air",
    initials: "NH",
    brandColor: "oklch(0.62 0.1 205)", // icy teal
    tagline: "Keeping the Front Range comfortable, season after season",
    city: "Denver",
    state: "CO",
    phone: "(303) 555-0187",
    email: "service@northwindhvac.com",
    website: "https://northwindhvac.com",
    timezone: "America/Denver",
    ownerName: "Erin Kowalski",
    ownerEmail: "erin@northwindhvac.com",
    plan: "growth",
    status: "active",
    modules: ["hvac"],
    seatsUsed: 11,
    createdAt: pin(sub(NOW, { months: 17, days: 11 }), 9, 40),
    health: 91,
    ghl: connected({
      locationId: "t3YnWq6ZbKhe1VdR8uJx",
      locationName: "Northwind Heating & Air",
      tokenLast4: "b7e2",
      connectedAt: pin(sub(NOW, { months: 17, days: 10 }), 11, 5),
      lastSyncAt: minutesAgo(3),
      pipelineName: "HVAC Sales Pipeline",
      calendarName: "Comfort Consultations",
      contactsSynced: 3142,
      opportunitiesSynced: 864,
      appointmentsSynced: 2208,
      errors24h: 0,
      avgLatencyMs: 198,
    }),
  }),

  // Scenario 3 — bathroom renovation.
  company({
    id: "co_luxe",
    slug: "luxe-bath-remodel",
    name: "Luxe Bath & Remodel",
    initials: "LB",
    brandColor: "oklch(0.54 0.14 345)", // warm plum
    tagline: "Beautiful bathrooms, built on schedule",
    city: "Scottsdale",
    state: "AZ",
    phone: "(480) 555-0126",
    email: "studio@luxebathremodel.com",
    website: "https://luxebathremodel.com",
    timezone: "America/Phoenix",
    ownerName: "Sofia Navarro",
    ownerEmail: "sofia@luxebathremodel.com",
    plan: "growth",
    status: "active",
    modules: ["renovation"],
    // Bathrooms only: no kitchen, flooring, basement, carpentry or addition services, templates or calculator flows.
    serviceScope: { renovation: ["renovation-bathroom"] },
    seatsUsed: 9,
    createdAt: pin(sub(NOW, { months: 14, days: 27 }), 13, 15),
    health: 88,
    ghl: connected({
      locationId: "G5xBpLa9MrE2cYtH7oUd",
      locationName: "Luxe Bath & Remodel",
      tokenLast4: "41ad",
      connectedAt: pin(sub(NOW, { months: 14, days: 24 }), 10, 30),
      lastSyncAt: minutesAgo(2),
      pipelineName: "Remodel Projects",
      calendarName: "Design Consultations",
      contactsSynced: 1126,
      opportunitiesSynced: 318,
      appointmentsSynced: 742,
      errors24h: 0,
      avgLatencyMs: 274,
    }),
  }),

  // A one-trade crew sitting right at its Starter seat limit.
  company({
    id: "co_ironclad",
    slug: "ironclad-roofing-co",
    name: "Ironclad Roofing Co.",
    initials: "IR",
    brandColor: "oklch(0.56 0.15 28)", // oxide red
    tagline: "Roofs built for Florida weather",
    city: "Tampa",
    state: "FL",
    phone: "(813) 555-0164",
    email: "office@ironcladroofingco.com",
    website: "https://ironcladroofingco.com",
    timezone: "America/New_York",
    ownerName: "Dale Whitcomb",
    ownerEmail: "dale@ironcladroofingco.com",
    plan: "starter",
    status: "active",
    modules: ["roofing"],
    seatsUsed: 5,
    createdAt: pin(sub(NOW, { months: 12, days: 14 }), 14, 50),
    health: 79,
    ghl: connected({
      locationId: "z8RcFi4KnQw1SbJ6mAeV",
      locationName: "Ironclad Roofing Co.",
      tokenLast4: "c08e",
      connectedAt: pin(sub(NOW, { months: 12, days: 12 }), 9, 20),
      lastSyncAt: minutesAgo(6),
      pipelineName: "Roofing Sales",
      calendarName: "Roof Inspections",
      contactsSynced: 938,
      opportunitiesSynced: 276,
      appointmentsSynced: 512,
      errors24h: 2,
      avgLatencyMs: 318,
    }),
  }),

  // Five days into a 14-day trial.
  company({
    id: "co_brightwire",
    slug: "brightwire-electric",
    name: "BrightWire Electric",
    initials: "BW",
    brandColor: "oklch(0.65 0.15 72)", // amber
    tagline: "Licensed electricians, on time and up to code",
    city: "Charlotte",
    state: "NC",
    phone: "(704) 555-0119",
    email: "hello@brightwireelectric.com",
    website: "https://brightwireelectric.com",
    timezone: "America/New_York",
    ownerName: "Andre Mitchell",
    ownerEmail: "andre@brightwireelectric.com",
    plan: "growth",
    status: "trial",
    modules: ["electrical"],
    seatsUsed: 6,
    createdAt: pin(subDays(NOW, 5), 14, 8),
    trialEndsAt: pin(addDays(NOW, 9), 14, 8),
    health: 71,
    ghl: connected({
      locationId: "N2wEtB7yHq5ZkC9xLrPd",
      locationName: "BrightWire Electric",
      tokenLast4: "7d5a",
      connectedAt: pin(subDays(NOW, 5), 14, 31),
      lastSyncAt: minutesAgo(4),
      pipelineName: "Sales Pipeline",
      calendarName: "Service Calls",
      contactsSynced: 412,
      opportunitiesSynced: 37,
      appointmentsSynced: 58,
      errors24h: 0,
      avgLatencyMs: 221,
    }),
  }),

  // Card declined, and its GoHighLevel webhooks have started failing.
  company({
    id: "co_clearwater",
    slug: "clearwater-plumbing-drain",
    name: "Clearwater Plumbing & Drain",
    initials: "CP",
    brandColor: "oklch(0.62 0.13 235)", // clear azure
    tagline: "Leaks fixed and drains cleared, same day",
    city: "Portland",
    state: "OR",
    phone: "(503) 555-0173",
    email: "dispatch@clearwaterplumbingpdx.com",
    website: "https://clearwaterplumbingpdx.com",
    timezone: "America/Los_Angeles",
    ownerName: "Grace Tanaka",
    ownerEmail: "grace@clearwaterplumbingpdx.com",
    plan: "starter",
    status: "past_due",
    modules: ["plumbing"],
    seatsUsed: 5,
    createdAt: pin(sub(NOW, { months: 5, days: 9 }), 11, 35),
    health: 38,
    ghl: {
      ...connected({
        locationId: "p6WcDn3XuTg8JvYa1KsM",
        locationName: "Clearwater Plumbing & Drain",
        tokenLast4: "e936",
        connectedAt: pin(sub(NOW, { months: 5, days: 7 }), 16, 45),
        // Webhooks are failing, so only the scheduled pull keeps it current: within its 15 minutes.
        lastSyncAt: minutesAgo(12),
        pipelineName: "Service Pipeline",
        calendarName: "Dispatch Calendar",
        contactsSynced: 1087,
        opportunitiesSynced: 341,
        appointmentsSynced: 893,
        errors24h: 14,
        avgLatencyMs: 1180,
      }),
      status: "degraded",
      webhooks: "failing",
    },
  }),

  // Outgrew Growth: 18 seats and a second trade.
  company({
    id: "co_peak",
    slug: "peak-roofing-exteriors",
    name: "Peak Roofing & Exteriors",
    initials: "PR",
    brandColor: "oklch(0.55 0.16 292)", // dusk violet
    tagline: "Roofing, siding and gutters that last",
    city: "Nashville",
    state: "TN",
    phone: "(615) 555-0158",
    email: "office@peakroofingexteriors.com",
    website: "https://peakroofingexteriors.com",
    timezone: "America/Chicago",
    ownerName: "Wyatt Calloway",
    ownerEmail: "wyatt@peakroofingexteriors.com",
    plan: "scale",
    status: "active",
    modules: ["roofing", "renovation"],
    seatsUsed: 18,
    createdAt: pin(sub(NOW, { months: 10, days: 4 }), 10, 5),
    health: 86,
    ghl: connected({
      locationId: "f9kRPXe4TmB7hZqW2nLc",
      locationName: "Peak Roofing & Exteriors",
      tokenLast4: "2fb1",
      connectedAt: pin(sub(NOW, { months: 10, days: 3 }), 13, 40),
      lastSyncAt: minutesAgo(1),
      pipelineName: "Roofing & Exteriors Pipeline",
      calendarName: "Inspections & Estimates",
      contactsSynced: 3865,
      opportunitiesSynced: 1204,
      appointmentsSynced: 2147,
      errors24h: 1,
      avgLatencyMs: 257,
    }),
  }),

  // Signed up two days ago. The GoHighLevel sub-account exists, but no token has been connected yet.
  company({
    id: "co_harbor",
    slug: "harbor-home-pros",
    name: "Harbor Home Pros",
    initials: "HH",
    brandColor: "oklch(0.6 0.11 122)", // coastal sage
    tagline: "Heating, plumbing and electrical under one roof",
    city: "San Diego",
    state: "CA",
    phone: "(619) 555-0135",
    email: "hello@harborhomepros.com",
    website: "https://harborhomepros.com",
    timezone: "America/Los_Angeles",
    ownerName: "Jordan Ellis",
    ownerEmail: "jordan@harborhomepros.com",
    plan: "growth",
    status: "onboarding",
    modules: ["hvac", "plumbing", "electrical"],
    seatsUsed: 4,
    createdAt: pin(subDays(NOW, 2), 10, 14),
    health: 54,
    ghl: {
      status: "pending",
      locationId: "V4bHpHs8QyN3jGdK6wTz",
      locationName: "Harbor Home Pros",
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
    },
  }),

  // Suspended for non-payment 12 days ago; its token was revoked and sync has been off since.
  company({
    id: "co_evergreen",
    slug: "evergreen-comfort-systems",
    name: "Evergreen Comfort Systems",
    initials: "EC",
    brandColor: "oklch(0.55 0.12 160)", // evergreen
    tagline: "Efficient heating and cooling for Minnesota homes",
    city: "Minneapolis",
    state: "MN",
    phone: "(612) 555-0191",
    email: "service@evergreencomfort.com",
    website: "https://evergreencomfort.com",
    timezone: "America/Chicago",
    ownerName: "Nils Bergstrom",
    ownerEmail: "nils@evergreencomfort.com",
    plan: "growth",
    status: "suspended",
    modules: ["hvac", "electrical"],
    seatsUsed: 7,
    createdAt: pin(sub(NOW, { months: 8, days: 24 }), 15, 20),
    health: 12,
    ghl: {
      ...connected({
        locationId: "S1GceM5FxR9bWtU3nJpA",
        locationName: "Evergreen Comfort Systems",
        tokenLast4: "5d1a",
        connectedAt: pin(sub(NOW, { months: 8, days: 20 }), 10, 15),
        lastSyncAt: pin(subDays(NOW, 12), 10, 36),
        pipelineName: "Sales Pipeline",
        calendarName: "Service & Maintenance",
        contactsSynced: 1538,
        opportunitiesSynced: 402,
        appointmentsSynced: 1164,
        // Nothing has been attempted since sync was switched off.
        errors24h: 0,
        avgLatencyMs: 0,
      }),
      status: "disconnected",
      webhooks: "failing",
    },
  }),
];

/** The workspace opened by default (the multi-module company). */
export const DEFAULT_COMPANY_ID = "co_summit";

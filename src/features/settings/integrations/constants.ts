/**
 * Static facts about the GoHighLevel integration: the tab's sections, the
 * scopes a token needs, the objects that sync and the default mappings.
 */
import type { AppointmentType } from "@/types";

/* ── page sections ─────────────────────────────────────────────────────── */

/** The tab's sections in page order — the anchors and the in-page nav read this. */
export const SECTIONS = [
  { id: "ghl-connection", label: "Connection" },
  { id: "ghl-what-syncs", label: "What syncs" },
  { id: "ghl-mapping", label: "Mapping" },
  { id: "ghl-conflicts", label: "Conflicts" },
  { id: "ghl-sync-log", label: "Sync log" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/* ── token scopes ──────────────────────────────────────────────────────── */

export type ScopeAreaId = "contacts" | "opportunities" | "calendars" | "conversations" | "workflows";

export interface ScopeArea {
  id: ScopeAreaId;
  label: string;
  /** What Fieldstone does with it, in a few words. */
  purpose: string;
}

/** The five areas of GoHighLevel the token must reach; each scope belongs to the area its name starts with. */
export const SCOPE_AREAS: ScopeArea[] = [
  { id: "contacts", label: "Contacts", purpose: "Customers and their details" },
  { id: "opportunities", label: "Opportunities", purpose: "Leads and pipeline stages" },
  { id: "calendars", label: "Calendars", purpose: "Appointments, both ways" },
  { id: "conversations", label: "Conversations", purpose: "Texts and emails in the inbox" },
  { id: "workflows", label: "Workflows", purpose: "Automations your updates start" },
];

/* ── what syncs ────────────────────────────────────────────────────────── */

/** two_way: both directions · push: Fieldstone → GoHighLevel only · paused: nothing moves. */
export type SyncMode = "two_way" | "push" | "paused";

export type SyncObjectId =
  | "contacts"
  | "opportunities"
  | "appointments"
  | "conversations"
  | "notes"
  | "workflows"
  | "estimates";

export interface SyncObject {
  id: SyncObjectId;
  /** The record as Fieldstone calls it. */
  label: string;
  /** Where it lands in GoHighLevel. */
  ghlLabel: string;
  detail: string;
  /** Objects GoHighLevel can also change: they sync both ways by default. */
  twoWay: boolean;
}

export const SYNC_OBJECTS: SyncObject[] = [
  {
    id: "contacts",
    label: "Customers",
    ghlLabel: "Contacts",
    detail: "Names, phones, emails and addresses",
    twoWay: true,
  },
  {
    id: "opportunities",
    label: "Leads & pipeline stages",
    ghlLabel: "Opportunities",
    detail: "Move a card here, it moves there",
    twoWay: true,
  },
  {
    id: "appointments",
    label: "Appointments",
    ghlLabel: "Calendar appointments",
    detail: "Bookings and reschedules, automatically",
    twoWay: true,
  },
  {
    id: "conversations",
    label: "Inbox",
    ghlLabel: "Conversations",
    detail: "Texts and emails, in and out",
    twoWay: true,
  },
  {
    id: "notes",
    label: "Notes & photos",
    ghlLabel: "Contact notes",
    detail: "Job notes and site photos from the field",
    twoWay: false,
  },
  {
    id: "workflows",
    label: "Status changes",
    ghlLabel: "Workflow triggers",
    detail: "New stages and job statuses start workflows",
    twoWay: false,
  },
  {
    id: "estimates",
    label: "Estimates",
    ghlLabel: "Custom fields",
    detail: "Totals and links on the opportunity",
    twoWay: false,
  },
];

export const SYNC_MODE_LABEL: Record<SyncMode, string> = {
  two_way: "Two-way",
  push: "To GHL only",
  paused: "Paused",
};

/* ── mapping ───────────────────────────────────────────────────────────── */

/** Stages a GoHighLevel pipeline often has besides the ones Fieldstone mirrors. */
export const EXTRA_GHL_STAGES = ["Qualified", "Follow Up", "On Hold"];

export const APPOINTMENT_TYPES: AppointmentType[] = ["site_visit", "job", "maintenance", "follow_up"];

export const APPOINTMENT_TYPE_HINT: Record<AppointmentType, string> = {
  site_visit: "Estimates and consultations",
  job: "Crew days on a job",
  maintenance: "Plan visits and tune-ups",
  follow_up: "Check-ins after the work",
};

/** Calendars a sub-account typically has next to its main one. */
export const CREW_CALENDAR = "Crew Schedule";
export const EXTRA_CALENDARS = [CREW_CALENDAR, "Maintenance Plans"];
/** The calendar choice that keeps an appointment type out of GoHighLevel. */
export const DO_NOT_SYNC = "Don’t sync";

export interface CustomFieldMapping {
  id: "industry" | "category" | "estimate_total" | "estimate_link" | "job_number" | "lead_source";
  label: string;
  /** The custom field's key in GoHighLevel. */
  key: string;
  object: "Contact" | "Opportunity";
  type: "Dropdown" | "Monetary" | "URL" | "Text";
}

export const CUSTOM_FIELDS: CustomFieldMapping[] = [
  { id: "industry", label: "Industry", key: "service_industry", object: "Opportunity", type: "Dropdown" },
  { id: "category", label: "Service category", key: "service_type", object: "Opportunity", type: "Dropdown" },
  { id: "estimate_total", label: "Estimate total", key: "estimate_value", object: "Opportunity", type: "Monetary" },
  { id: "estimate_link", label: "Estimate link", key: "estimate_url", object: "Opportunity", type: "URL" },
  { id: "job_number", label: "Job number", key: "job_number", object: "Opportunity", type: "Text" },
  { id: "lead_source", label: "Lead source", key: "lead_source", object: "Contact", type: "Dropdown" },
];

/* ── connect wizard ────────────────────────────────────────────────────── */

/** Pipelines and calendars a fresh sub-account offers in the "Map" step (the company's own names come first). */
export const PIPELINE_CHOICES = ["Sales Pipeline", "Service Pipeline", "Replacements & Installs"];
export const CALENDAR_CHOICES = ["Service Calendar", "Estimates & Site Visits", CREW_CALENDAR];

/** What the "Test" step checks, in order. */
export const CONNECTION_CHECKS = [
  "Token valid",
  "Scopes granted",
  "Contacts readable",
  "Calendars readable",
  "Webhooks registered",
] as const;

/** The shorter run when only the token changes. */
export const TOKEN_CHECKS = ["Token valid", "Scopes granted", "Webhooks re-signed"] as const;

/**
 * Human labels + semantic tones for every enum in the domain model.
 * UI should never print a raw enum value — look it up here.
 */
import type {
  ActivityKind,
  AppointmentStatus,
  AppointmentType,
  AutomationCategory,
  Channel,
  CompanyStatus,
  EstimateStatus,
  Expense,
  ExpenseCategory,
  GhlStatus,
  JobStatus,
  LeadSource,
  LineItemKind,
  MemberStatus,
  Priority,
  SyncEntity,
  SyncStatus,
  TeamRole,
} from "@/types";

/** Maps onto Badge variants: neutral→secondary, info, success, warning, error, brand (custom). */
export type Tone = "neutral" | "info" | "success" | "warning" | "error" | "brand";

/** The same status accent drives dots, progress bars and rings in every view. */
export const TONE_COLOR: Record<Tone, string> = {
  neutral: "color-mix(in srgb, var(--muted-foreground) 56%, transparent)",
  info: "var(--info)",
  success: "var(--success)",
  warning: "var(--warning)",
  error: "var(--destructive)",
  brand: "var(--brand)",
};

export interface StatusMeta {
  label: string;
  tone: Tone;
}

export const JOB_STATUS: Record<JobStatus, StatusMeta> = {
  scheduled: { label: "Scheduled", tone: "info" },
  in_progress: { label: "In progress", tone: "brand" },
  on_hold: { label: "On hold", tone: "warning" },
  completed: { label: "Completed", tone: "success" },
  invoiced: { label: "Invoiced", tone: "success" },
  cancelled: { label: "Cancelled", tone: "error" },
};

export const APPOINTMENT_STATUS: Record<AppointmentStatus, StatusMeta> = {
  scheduled: { label: "Scheduled", tone: "neutral" },
  confirmed: { label: "Confirmed", tone: "info" },
  en_route: { label: "En route", tone: "warning" },
  in_progress: { label: "In progress", tone: "info" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "error" },
  no_show: { label: "No-show", tone: "error" },
};

export const APPOINTMENT_TYPE: Record<AppointmentType, { label: string; short: string }> = {
  site_visit: { label: "Site visit", short: "Visit" },
  job: { label: "Job", short: "Job" },
  maintenance: { label: "Maintenance", short: "Maint." },
  follow_up: { label: "Follow-up", short: "Follow-up" },
};

export const ESTIMATE_STATUS: Record<EstimateStatus, StatusMeta> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "info" },
  viewed: { label: "Viewed", tone: "warning" },
  accepted: { label: "Accepted", tone: "success" },
  declined: { label: "Declined", tone: "error" },
  expired: { label: "Expired", tone: "neutral" },
};

export const COMPANY_STATUS: Record<CompanyStatus, StatusMeta> = {
  active: { label: "Active", tone: "success" },
  trial: { label: "Trial", tone: "info" },
  onboarding: { label: "Onboarding", tone: "warning" },
  past_due: { label: "Past due", tone: "error" },
  suspended: { label: "Suspended", tone: "neutral" },
};

export const GHL_STATUS: Record<GhlStatus, StatusMeta> = {
  connected: { label: "Connected", tone: "success" },
  degraded: { label: "Degraded", tone: "warning" },
  disconnected: { label: "Disconnected", tone: "error" },
  pending: { label: "Not connected", tone: "neutral" },
};

export const SYNC_STATUS: Record<SyncStatus, StatusMeta> = {
  syncing: { label: "Syncing", tone: "info" },
  success: { label: "Synced", tone: "success" },
  retrying: { label: "Retrying", tone: "warning" },
  failed: { label: "Failed", tone: "error" },
  conflict: { label: "Conflict", tone: "warning" },
};

/** The GoHighLevel connection as a whole (useSyncStatus().state), for pills and status rows. */
export const SYNC_STATE: Record<"syncing" | "synced" | "attention" | "disconnected" | "pending", StatusMeta> = {
  syncing: { label: "Syncing", tone: "info" },
  synced: { label: "Synced", tone: "success" },
  attention: { label: "Needs review", tone: "warning" },
  disconnected: { label: "Disconnected", tone: "error" },
  pending: { label: "Not connected", tone: "neutral" },
};

export const SYNC_ENTITY: Record<SyncEntity, string> = {
  contact: "Contact",
  opportunity: "Opportunity",
  appointment: "Appointment",
  conversation: "Conversation",
  workflow: "Workflow",
  note: "Note",
  estimate: "Estimate",
};

export const MEMBER_STATUS: Record<MemberStatus, StatusMeta> = {
  available: { label: "Available", tone: "success" },
  en_route: { label: "En route", tone: "warning" },
  on_job: { label: "On a job", tone: "info" },
  off_duty: { label: "Off duty", tone: "neutral" },
};

export const ROLE: Record<TeamRole, { label: string; description: string }> = {
  owner: { label: "Owner", description: "Full access, billing and integrations" },
  admin: { label: "Admin", description: "Everything except the GoHighLevel connection" },
  dispatcher: { label: "Dispatcher", description: "Schedules crews and manages the board" },
  sales: { label: "Sales", description: "Works leads, estimates and follow-ups" },
  technician: { label: "Technician", description: "Field app: visits, jobs, notes and photos" },
};

export const PRIORITY: Record<Priority, StatusMeta> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "info" },
  high: { label: "High", tone: "warning" },
};

export const EXPENSE_STATUS: Record<"approved" | "pending" | "rejected", StatusMeta> = {
  approved: { label: "Approved", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  rejected: { label: "Rejected", tone: "error" },
};

export const EXPENSE_CATEGORY: Record<ExpenseCategory, { label: string; jobCost: boolean }> = {
  materials: { label: "Materials", jobCost: true },
  labor: { label: "Labor", jobCost: true },
  subcontractor: { label: "Subcontractors", jobCost: true },
  fuel: { label: "Fuel & vehicles", jobCost: false },
  equipment: { label: "Tools & equipment", jobCost: false },
  marketing: { label: "Marketing", jobCost: false },
  insurance: { label: "Insurance", jobCost: false },
  software: { label: "Software", jobCost: false },
  office: { label: "Office & admin", jobCost: false },
  other: { label: "Other", jobCost: false },
};

export const PAYMENT_METHOD: Record<Expense["paymentMethod"], string> = {
  card: "Card",
  ach: "ACH",
  check: "Check",
  cash: "Cash",
};

export const LEAD_SOURCE: Record<LeadSource, string> = {
  calculator: "Price calculator",
  website: "Website form",
  google_ads: "Google Ads",
  facebook: "Facebook",
  referral: "Referral",
  phone: "Phone call",
  repeat: "Repeat customer",
};

export const LINE_ITEM_KIND: Record<LineItemKind, string> = {
  labor: "Labor",
  material: "Materials",
  equipment: "Equipment",
  permit: "Permits & fees",
  other: "Other",
};

export const CHANNEL: Record<Channel, string> = {
  sms: "SMS",
  email: "Email",
  call: "Call",
};

export const AUTOMATION_CATEGORY: Record<AutomationCategory, string> = {
  follow_up: "Follow-ups",
  reminder: "Reminders",
  notification: "Customer updates",
  review: "Reviews",
  internal: "Internal",
};

export const ACTIVITY_KIND: Record<ActivityKind, string> = {
  lead: "Lead",
  appointment: "Appointment",
  estimate: "Estimate",
  job: "Job",
  expense: "Expense",
  message: "Message",
  automation: "Automation",
  team: "Team",
  sync: "Sync",
};

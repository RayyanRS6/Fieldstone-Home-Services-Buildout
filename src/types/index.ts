/**
 * Domain model for the whole prototype. Every surface (platform admin, company
 * workspace, technician field app, customer estimator) reads these types.
 *
 * Conventions
 * - All ids are strings. All timestamps are ISO-8601 strings.
 * - Money is a plain number in USD (whole dollars unless noted).
 * - `ghl*` fields mirror the GoHighLevel object the record syncs with.
 */
import type { LucideIcon } from "lucide-react";

/* ────────────────────────────────────────────────────────────────────────────
   Platform: industry modules, plans, companies (tenants)
   ──────────────────────────────────────────────────────────────────────────── */

export type ModuleId =
  | "hvac"
  | "plumbing"
  | "roofing"
  | "renovation"
  | "electrical"
  | "landscaping"
  | "pest_control"
  | "cleaning"
  | "garage_door"
  | "painting";

export type ModuleStatus = "live" | "coming_soon";

/** Static Tailwind class strings + a CSS color so a module looks the same everywhere. */
export interface ModuleTone {
  /** Text color class, e.g. "text-sky-700 dark:text-sky-300" */
  text: string;
  /** Tinted background class, e.g. "bg-sky-500/10" */
  bg: string;
  /** Solid dot / bar class, e.g. "bg-module-hvac" */
  solid: string;
  /** Subtle border class, e.g. "border-sky-500/20" */
  border: string;
  /** CSS color for charts, e.g. "var(--module-hvac)" */
  color: string;
}

export interface JobType {
  id: string;
  name: string;
  typicalHours: number;
  priceFrom: number;
  priceTo: number;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description: string;
  jobTypes: JobType[];
}

export type LineItemKind = "labor" | "material" | "equipment" | "permit" | "other";

export interface PriceBookItem {
  id: string;
  moduleId: ModuleId;
  kind: LineItemKind;
  name: string;
  description?: string;
  /** e.g. "hr", "ea", "sq ft", "ton", "lf" */
  unit: string;
  /** What the customer pays per unit. */
  unitPrice: number;
  /** What it costs the business per unit (drives margin). */
  unitCost: number;
  /** Grouping label inside the price book, e.g. "Equipment", "Tile" */
  group: string;
  active: boolean;
  /**
   * Service categories (ServiceCategory.id) this item belongs to. Absent for
   * general items every job of the trade can use (labor rates, permits, haul-away)
   * and for items a company added itself.
   */
  categoryIds?: string[];
}

export interface EstimateLineItem {
  id: string;
  kind: LineItemKind;
  name: string;
  description?: string;
  qty: number;
  unit: string;
  unitPrice: number;
  unitCost: number;
  /** Optional items can be toggled by the customer on the proposal. */
  optional?: boolean;
}

export interface EstimateTemplate {
  id: string;
  moduleId: ModuleId;
  name: string;
  description: string;
  /** Template rows (ids are regenerated when applied). */
  lineItems: Omit<EstimateLineItem, "id">[];
  /** Customer-facing scope text. */
  scope: string;
  usageCount: number;
  /** The service category (ServiceCategory.id) this template quotes. Absent for templates a company wrote itself. */
  categoryId?: string;
}

/** A step in an industry's job workflow, e.g. "Rough-in", "Inspection". */
export interface WorkflowStage {
  id: string;
  name: string;
  description: string;
  /** Checklist items a technician completes in this stage. */
  checklist: string[];
}

export interface IndustryModule {
  id: ModuleId;
  /** Short name: "HVAC" */
  name: string;
  /** "Heating, ventilation & air conditioning" (sentence case) */
  longName: string;
  tagline: string;
  description: string;
  status: ModuleStatus;
  icon: LucideIcon;
  tone: ModuleTone;
  /** Add-on price per month on top of the plan. */
  monthlyPrice: number;
  serviceCategories: ServiceCategory[];
  /** Default job workflow for this industry. */
  workflow: WorkflowStage[];
  /** Default price book (copied per company, then customised). */
  priceBook: PriceBookItem[];
  /** Default estimate templates (copied per company, then customised). */
  estimateTemplates: EstimateTemplate[];
  /** Default customer-facing calculator (copied per company, then customised). Absent for coming-soon modules. */
  calculator?: CalculatorConfig;
  /** Marketing-style highlights shown in the module catalog. */
  highlights: string[];
}

export type PlanId = "starter" | "growth" | "scale" | "enterprise";

export interface Plan {
  id: PlanId;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  seatsIncluded: number;
  /** Number of industry modules included before add-on pricing. */
  modulesIncluded: number;
  features: string[];
  highlighted?: boolean;
}

export type CompanyStatus = "active" | "trial" | "onboarding" | "past_due" | "suspended";

export type GhlStatus = "connected" | "degraded" | "disconnected" | "pending";

/** One company ↔ one GoHighLevel sub-account (location), authenticated with a Private Integration Token. */
export interface GhlConnection {
  status: GhlStatus;
  locationId: string;
  locationName: string;
  /** Last 4 chars of the PIT — the full token is never shown. */
  tokenLast4: string;
  scopes: string[];
  connectedAt?: string;
  lastSyncAt?: string;
  pipelineName: string;
  calendarName: string;
  contactsSynced: number;
  opportunitiesSynced: number;
  appointmentsSynced: number;
  errors24h: number;
  avgLatencyMs: number;
  webhooks: "healthy" | "failing" | "not_configured";
}

export interface Company {
  id: string;
  /** Used in the public estimator URL: /estimate/:slug */
  slug: string;
  name: string;
  initials: string;
  /** Any CSS color. Tints the company avatar and its customer-facing estimator. */
  brandColor: string;
  tagline: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  website: string;
  timezone: string;
  ownerName: string;
  ownerEmail: string;
  plan: PlanId;
  status: CompanyStatus;
  /** Industry modules activated for this company by the platform admin. */
  modules: ModuleId[];
  /**
   * Narrows an activated module to some of its service categories
   * (ServiceCategory.id). A module without an entry is available in full.
   * Example: a bathroom remodeler gets `{ renovation: ["renovation-bathroom"] }`
   * and sees only bathroom services, templates, pricing and calculator flows.
   * Read the result through `useCatalog()` — never filter by hand.
   */
  serviceScope?: Partial<Record<ModuleId, string[]>>;
  seatsUsed: number;
  seatLimit: number;
  createdAt: string;
  trialEndsAt?: string;
  /** Monthly recurring revenue this company pays the platform. */
  mrr: number;
  /** 0–100 account health score shown in the admin console. */
  health: number;
  ghl: GhlConnection;
}

/* ────────────────────────────────────────────────────────────────────────────
   Workspace: people
   ──────────────────────────────────────────────────────────────────────────── */

export type TeamRole = "owner" | "admin" | "dispatcher" | "sales" | "technician";

export type MemberStatus = "available" | "en_route" | "on_job" | "off_duty";

export interface MemberStats {
  jobsCompleted: number;
  visitsCompleted: number;
  revenueMtd: number;
  /** 0–5 */
  rating: number;
  /** 0–1 */
  onTimeRate: number;
  /** 0–1 share of scheduled hours that were billable */
  utilization: number;
  /** 0–1 share of estimates won (sales + techs who quote) */
  closeRate: number;
}

export interface TeamMember {
  id: string;
  companyId: string;
  name: string;
  initials: string;
  /** 0–360, drives the avatar tint. */
  hue: number;
  role: TeamRole;
  /** Job title, e.g. "Lead HVAC Technician" */
  title: string;
  email: string;
  phone: string;
  /** Industry modules this person is skilled in. */
  skills: ModuleId[];
  status: MemberStatus;
  joinedAt: string;
  hourlyRate: number;
  stats: MemberStats;
}

export type PermissionKey =
  | "leads.view"
  | "leads.edit"
  | "leads.assign"
  | "estimates.view"
  | "estimates.create"
  | "estimates.approve"
  | "jobs.view"
  | "jobs.update"
  | "jobs.assign"
  | "schedule.view"
  | "schedule.manage"
  | "finance.view"
  | "finance.manage"
  | "team.view"
  | "team.manage"
  | "reports.view"
  | "settings.manage"
  | "integrations.manage";

export interface PermissionGroup {
  id: string;
  label: string;
  permissions: { key: PermissionKey; label: string; description: string }[];
}

export type RolePermissions = Record<TeamRole, PermissionKey[]>;

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  zip: string;
}

export type LeadSource =
  | "calculator"
  | "website"
  | "google_ads"
  | "facebook"
  | "referral"
  | "phone"
  | "repeat";

export interface Customer {
  id: string;
  companyId: string;
  name: string;
  initials: string;
  hue: number;
  email: string;
  phone: string;
  address: Address;
  type: "residential" | "commercial";
  tags: string[];
  source: LeadSource;
  createdAt: string;
  lastContactAt: string;
  lifetimeValue: number;
  jobsCount: number;
  /** Free-form property notes, e.g. "2,400 sq ft · built 1998 · gas furnace" */
  property: string;
  ghlContactId: string;
}

/* ────────────────────────────────────────────────────────────────────────────
   Workspace: leads & pipeline
   ──────────────────────────────────────────────────────────────────────────── */

export type LeadStageId =
  | "new"
  | "contacted"
  | "visit_scheduled"
  | "estimate_sent"
  | "negotiation"
  | "won"
  | "lost";

export interface PipelineStage {
  id: LeadStageId;
  name: string;
  description: string;
  /** 0–1 win probability used for weighted pipeline value. */
  probability: number;
  /** Matching GoHighLevel pipeline stage. */
  ghlStageName: string;
  /** Tailwind class for the stage dot, e.g. "bg-sky-500" */
  dot: string;
}

export type Priority = "low" | "medium" | "high";

export interface Lead {
  id: string;
  companyId: string;
  customerId: string;
  /** Short description of the opportunity, e.g. "Replace 3-ton AC + furnace" */
  title: string;
  moduleId: ModuleId;
  serviceCategory: string;
  stage: LeadStageId;
  /** Sort position inside its stage column (ascending). */
  order: number;
  value: number;
  source: LeadSource;
  priority: Priority;
  /** Team member who owns the lead. */
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  stageEnteredAt: string;
  nextAction?: { label: string; dueAt: string };
  tags: string[];
  notes: string;
  lostReason?: string;
  estimateId?: string;
  ghlOpportunityId: string;
}

/* ────────────────────────────────────────────────────────────────────────────
   Workspace: schedule
   ──────────────────────────────────────────────────────────────────────────── */

export type AppointmentType = "site_visit" | "job" | "maintenance" | "follow_up";

export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "en_route"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show";

export interface VisitOutcome {
  summary: string;
  /** Free-form measurements / findings captured on site. */
  findings: string[];
  photosCount: number;
  /** The photos taken on the visit, when the technician app recorded them (rendered as tinted placeholders). */
  photos?: { hue: number; kind: "before" | "progress" | "after"; caption: string }[];
  recommendedNextStep: string;
  completedAt: string;
}

export interface Appointment {
  id: string;
  companyId: string;
  type: AppointmentType;
  title: string;
  customerId: string;
  leadId?: string;
  jobId?: string;
  moduleId: ModuleId;
  /** Team members assigned (first is the lead tech). */
  assigneeIds: string[];
  start: string;
  end: string;
  status: AppointmentStatus;
  address: Address;
  notes: string;
  checklist: { id: string; label: string; done: boolean }[];
  outcome?: VisitOutcome;
  /** When the appointment was booked. */
  bookedAt?: string;
  /** Why a cancelled or no-show appointment did not happen, as the technician or office recorded it. */
  closingReason?: string;
  ghlAppointmentId: string;
}

/* ────────────────────────────────────────────────────────────────────────────
   Workspace: estimates
   ──────────────────────────────────────────────────────────────────────────── */

export type EstimateStatus = "draft" | "sent" | "viewed" | "accepted" | "declined" | "expired";

export interface Estimate {
  id: string;
  companyId: string;
  /** Human number, e.g. "EST-1042" */
  number: string;
  title: string;
  customerId: string;
  leadId?: string;
  moduleId: ModuleId;
  templateId?: string;
  status: EstimateStatus;
  /** "manual" = built by staff in the Job Estimator, "calculator" = built by the customer. */
  origin: "manual" | "calculator";
  lineItems: EstimateLineItem[];
  /** Flat discount in dollars. */
  discount: number;
  /** e.g. 0.0825 */
  taxRate: number;
  scope: string;
  terms: string;
  createdAt: string;
  sentAt?: string;
  viewedAt?: string;
  decidedAt?: string;
  validUntil: string;
  createdById: string;
}

/* ────────────────────────────────────────────────────────────────────────────
   Workspace: jobs
   ──────────────────────────────────────────────────────────────────────────── */

export type JobStatus = "scheduled" | "in_progress" | "on_hold" | "completed" | "invoiced" | "cancelled";

export interface JobTask {
  id: string;
  label: string;
  /** Workflow stage this task belongs to. */
  stageId: string;
  done: boolean;
  doneAt?: string;
  doneById?: string;
}

export interface JobNote {
  id: string;
  authorId: string;
  at: string;
  body: string;
  kind: "note" | "update" | "issue";
}

export interface JobPhoto {
  id: string;
  authorId: string;
  at: string;
  caption: string;
  kind: "before" | "progress" | "after";
  /** 0–360 — photos are rendered as tinted placeholders in the prototype. */
  hue: number;
}

export interface JobCosts {
  labor: number;
  materials: number;
  subcontractors: number;
  other: number;
}

export interface Job {
  id: string;
  companyId: string;
  /** Human number, e.g. "JOB-2087" */
  number: string;
  title: string;
  customerId: string;
  estimateId?: string;
  leadId?: string;
  moduleId: ModuleId;
  serviceCategory: string;
  status: JobStatus;
  priority: Priority;
  /** Index into the module's workflow stages. */
  stageIndex: number;
  /** 0–100 */
  progress: number;
  leadTechId: string;
  crewIds: string[];
  scheduledStart: string;
  scheduledEnd: string;
  completedAt?: string;
  address: Address;
  /** Contract value. */
  revenue: number;
  /** Amount invoiced / collected so far. */
  invoiced: number;
  paid: number;
  /** Budgeted costs from the estimate. */
  budget: JobCosts;
  /** Actual costs to date. */
  costs: JobCosts;
  tasks: JobTask[];
  notes: JobNote[];
  photos: JobPhoto[];
  ghlOpportunityId: string;
}

/* ────────────────────────────────────────────────────────────────────────────
   Workspace: money
   ──────────────────────────────────────────────────────────────────────────── */

export type ExpenseCategory =
  | "materials"
  | "labor"
  | "subcontractor"
  | "fuel"
  | "equipment"
  | "marketing"
  | "insurance"
  | "software"
  | "office"
  | "other";

export interface Expense {
  id: string;
  companyId: string;
  date: string;
  category: ExpenseCategory;
  vendor: string;
  description: string;
  amount: number;
  /** Set when the expense is a job cost; absent for overhead. */
  jobId?: string;
  /** Who logged it. */
  memberId: string;
  status: "approved" | "pending" | "rejected";
  hasReceipt: boolean;
  paymentMethod: "card" | "ach" | "cash" | "check";
}

/* ────────────────────────────────────────────────────────────────────────────
   Workspace: conversations (GoHighLevel conversations)
   ──────────────────────────────────────────────────────────────────────────── */

export type Channel = "sms" | "email" | "call";

export interface Message {
  id: string;
  direction: "inbound" | "outbound";
  channel: Channel;
  body: string;
  at: string;
  /** Team member who sent it. Absent for inbound and automated messages. */
  authorId?: string;
  /** Sent by a GoHighLevel workflow rather than a person. */
  automated?: boolean;
  /** Name of the workflow that sent it, when automated. */
  workflowName?: string;
  status?: "sending" | "sent" | "delivered" | "read" | "failed";
}

export interface Conversation {
  id: string;
  companyId: string;
  customerId: string;
  channel: Channel;
  unreadCount: number;
  lastMessageAt: string;
  assigneeId?: string;
  starred: boolean;
  messages: Message[];
  ghlConversationId: string;
}

/* ────────────────────────────────────────────────────────────────────────────
   Workspace: GoHighLevel automations + sync
   ──────────────────────────────────────────────────────────────────────────── */

export type AutomationCategory = "follow_up" | "reminder" | "notification" | "review" | "internal";

export type AutomationTriggerType =
  | "lead_created"
  | "lead_stage_changed"
  | "appointment_booked"
  | "appointment_reminder"
  | "site_visit_completed"
  | "estimate_sent"
  | "estimate_not_viewed"
  | "estimate_accepted"
  | "job_scheduled"
  | "job_status_changed"
  | "job_completed"
  | "invoice_overdue";

export type AutomationStepType = "sms" | "email" | "wait" | "task" | "tag" | "condition" | "notify_team";

export interface AutomationStep {
  id: string;
  type: AutomationStepType;
  label: string;
  /** Message preview, wait duration, tag name, etc. */
  detail: string;
}

export interface Automation {
  id: string;
  companyId: string;
  name: string;
  description: string;
  category: AutomationCategory;
  trigger: {
    type: AutomationTriggerType;
    label: string;
    /** For `lead_stage_changed`: only fire when the lead enters this stage. */
    stage?: LeadStageId;
    /** For `job_status_changed`: only fire when the job enters this status. */
    jobStatus?: JobStatus;
  };
  steps: AutomationStep[];
  enabled: boolean;
  /** The GoHighLevel workflow this maps to. */
  ghlWorkflowId: string;
  ghlWorkflowName: string;
  runs30d: number;
  /** 0–1 */
  successRate: number;
  lastRunAt?: string;
}

export type SyncEntity =
  | "contact"
  | "opportunity"
  | "appointment"
  | "conversation"
  | "workflow"
  | "note"
  | "estimate";

export type SyncStatus = "syncing" | "success" | "retrying" | "failed" | "conflict";

export interface SyncConflict {
  field: string;
  appValue: string;
  ghlValue: string;
  appUpdatedAt: string;
  ghlUpdatedAt: string;
  resolved?: "app" | "ghl";
}

/** One push (app → GHL) or pull (GHL → app) in the two-way sync log. */
export interface SyncEvent {
  id: string;
  companyId: string;
  at: string;
  direction: "push" | "pull";
  entity: SyncEntity;
  /** Short verb phrase, e.g. "Stage updated" */
  action: string;
  /** Human sentence, e.g. "Dana Whitfield moved to Estimate sent" */
  summary: string;
  /**
   * The app record the event is about: the customer for contact, conversation and contact-note events, the lead
   * for opportunity events (the job for job events and job notes / photos), the appointment, the estimate, the
   * automation for workflow events. Lets a record show its own sync history.
   */
  recordId?: string;
  status: SyncStatus;
  durationMs: number;
  /** HTTP-ish detail for the log, e.g. "PUT /opportunities/:id · 200" */
  detail: string;
  error?: string;
  conflict?: SyncConflict;
}

export type ActivityKind =
  | "lead"
  | "appointment"
  | "estimate"
  | "job"
  | "expense"
  | "message"
  | "automation"
  | "team"
  | "sync";

export interface ActivityItem {
  id: string;
  companyId: string;
  at: string;
  kind: ActivityKind;
  /** Team member who did it; absent for system / customer events. */
  actorId?: string;
  /** Sentence fragment after the actor, e.g. "moved Dana Whitfield to Estimate sent" */
  text: string;
  /** In-app path to open, when relevant. */
  href?: string;
}

export interface AppNotification {
  id: string;
  companyId: string;
  at: string;
  kind: ActivityKind;
  title: string;
  body: string;
  read: boolean;
  href?: string;
}

/* ────────────────────────────────────────────────────────────────────────────
   Analytics (pre-aggregated series so charts stay fast)
   ──────────────────────────────────────────────────────────────────────────── */

export interface MonthlyMetric {
  /** "2026-07" */
  month: string;
  /** "Jul" */
  label: string;
  leads: number;
  siteVisits: number;
  estimatesSent: number;
  estimatesAccepted: number;
  jobsCompleted: number;
  revenue: number;
  expenses: number;
  /** Revenue split by industry module (only enabled modules have values). */
  revenueByModule: Partial<Record<ModuleId, number>>;
}

export interface DailyMetric {
  /** "2026-12-03" */
  date: string;
  /** "Dec 3" */
  label: string;
  leads: number;
  revenue: number;
  jobsCompleted: number;
}

export interface WorkspaceAnalytics {
  /**
   * The moment these series were produced. They describe the whole business up
   * to here; records created after it (live activity in the app) come on top.
   */
  generatedAt: string;
  /** Last 12 months, oldest first. The last entry is the current month-to-date. */
  monthly: MonthlyMetric[];
  /** Last 30 days, oldest first. */
  daily: DailyMetric[];
  leadsBySource: { source: LeadSource; count: number; won: number }[];
}

/* ────────────────────────────────────────────────────────────────────────────
   Everything one company owns
   ──────────────────────────────────────────────────────────────────────────── */

export interface WorkspaceSettings {
  taxRate: number;
  estimateValidDays: number;
  estimatePrefix: string;
  jobPrefix: string;
  businessHours: { start: number; end: number };
  /** Service ids (ServiceCategory.id) the company has switched off. */
  disabledServiceCategoryIds: string[];
  rolePermissions: RolePermissions;
}

export interface WorkspaceData {
  companyId: string;
  team: TeamMember[];
  customers: Customer[];
  leads: Lead[];
  appointments: Appointment[];
  estimates: Estimate[];
  jobs: Job[];
  expenses: Expense[];
  conversations: Conversation[];
  automations: Automation[];
  syncEvents: SyncEvent[];
  activity: ActivityItem[];
  notifications: AppNotification[];
  analytics: WorkspaceAnalytics;
  /** Company-specific copies of the module defaults — editable per company. */
  priceBook: PriceBookItem[];
  estimateTemplates: EstimateTemplate[];
  calculators: Partial<Record<ModuleId, CalculatorConfig>>;
  settings: WorkspaceSettings;
}

/* ────────────────────────────────────────────────────────────────────────────
   Interactive price calculator (customer-facing guided questionnaire)
   ──────────────────────────────────────────────────────────────────────────── */

/**
 * How picking an option (or entering a number) changes the running price.
 * - flat: add a fixed amount
 * - per_unit: add amount × the numeric answer of question `unitQuestionId`
 * - multiplier: multiply the running subtotal accumulated so far (e.g. premium finish ×1.2)
 */
export type CalcPriceEffect =
  | { type: "flat"; amount: number }
  | { type: "per_unit"; amount: number; unitQuestionId: string }
  | { type: "multiplier"; factor: number };

export interface CalcOption {
  id: string;
  label: string;
  description?: string;
  icon?: LucideIcon;
  /** Small tag on the option card, e.g. "Most popular" */
  badge?: string;
  /**
   * How this choice reads as a line on the estimate, when the customer-facing
   * label would not ("I'm flexible" → "Flexible scheduling discount").
   * Defaults to "<question summary> — <label>".
   */
  lineLabel?: string;
  price?: CalcPriceEffect;
  /** Branch: jump to this question next instead of the question's default `next`. */
  next?: string;
}

interface CalcQuestionBase {
  id: string;
  /** The question as the customer reads it: "What kind of shower would you like?" */
  title: string;
  /**
   * The same thing as a short noun phrase: "Shower type". Used wherever the
   * answer is listed rather than asked — price lines, the review step, lead
   * notes and the estimate. Falls back to `title`.
   */
  summary?: string;
  subtitle?: string;
  /** Short "why we ask" helper shown under the question. */
  help?: string;
  /** Default next question id. `null`/absent on the last question ends the flow. */
  next?: string | null;
}

export interface CalcSingleQuestion extends CalcQuestionBase {
  type: "single";
  options: CalcOption[];
}

export interface CalcMultiQuestion extends CalcQuestionBase {
  type: "multi";
  options: CalcOption[];
  /** Minimum selections required to continue (default 0 = optional). */
  min?: number;
}

export interface CalcNumberQuestion extends CalcQuestionBase {
  type: "number";
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  /** Adds value × pricePerUnit to the price when set. */
  pricePerUnit?: number;
  presets?: { label: string; value: number }[];
}

export type CalcQuestion = CalcSingleQuestion | CalcMultiQuestion | CalcNumberQuestion;

export interface CalcService {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  /** The service category (ServiceCategory.id) this flow sells — leads and estimates it creates are filed under it. */
  categoryId?: string;
  /** Starting price before any answers. */
  basePrice: number;
  /** Label for the base line, e.g. "Standard installation" */
  baseLabel: string;
  /** e.g. "1–2 days" */
  duration: string;
  popular?: boolean;
  firstQuestionId: string;
  questions: CalcQuestion[];
}

export interface CalculatorConfig {
  moduleId: ModuleId;
  headline: string;
  intro: string;
  services: CalcService[];
  /** Estimate is shown as a range: total × (1 ± rangePct). e.g. 0.1 */
  rangePct: number;
  disclaimer: string;
  /** Whether the company has published this calculator on its public page. */
  published: boolean;
}

/** questionId → selected option id, option ids, or a number. */
export type CalcAnswers = Record<string, string | string[] | number>;

export interface CalcLine {
  id: string;
  label: string;
  detail?: string;
  amount: number;
}

export interface CalcResult {
  /** Questions on the current branch, in order, up to and including the first unanswered one. */
  path: CalcQuestion[];
  /** First unanswered question on the branch, if any. */
  current?: CalcQuestion;
  /** True when every question on the branch has a valid answer. */
  complete: boolean;
  /** 0–1 progress along the branch. */
  progress: number;
  lines: CalcLine[];
  total: number;
  low: number;
  high: number;
}

/* ────────────────────────────────────────────────────────────────────────────
   Platform admin analytics
   ──────────────────────────────────────────────────────────────────────────── */

export interface PlatformMonthlyMetric {
  month: string;
  label: string;
  mrr: number;
  companies: number;
  newCompanies: number;
  churned: number;
  activeUsers: number;
  /** API calls to GoHighLevel across all tenants. */
  syncCalls: number;
  syncErrorRate: number;
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  companyId?: string;
  kind: "company" | "module" | "billing" | "integration" | "user" | "security";
}

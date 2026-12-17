/**
 * Domain actions for one company workspace.
 *
 * Every mutation that would touch GoHighLevel in production records a
 * SyncEvent (two-way sync log), an ActivityItem (feed) and shows the shared
 * "Syncing → Synced to GoHighLevel" toast. Status changes also fire the
 * matching enabled automations (GHL workflows).
 *
 * In components use `useWorkspaceActions()` from `@/store`.
 */
import { addBusinessDays, addDays } from "date-fns";
import { paths } from "@/app/paths";
import { OFFICE_HOURS } from "@/data/gen/clock";
import { APPOINTMENT_STATUS, JOB_STATUS, MEMBER_STATUS, ROLE } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import { STAGE_BY_ID } from "@/data/pipeline";
import { PLAN_BY_ID } from "@/data/plans";
import { isHolidayDate } from "@/lib/calendar";
import { estimateTotals, lineCost } from "@/lib/estimate";
import { money, plural } from "@/lib/format";
import { ghlId, uid } from "@/lib/id";
import { notify } from "@/lib/notify";
import type {
  ActivityItem,
  ActivityKind,
  Address,
  AppNotification,
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AutomationTriggerType,
  CalculatorConfig,
  Channel,
  Conversation,
  Customer,
  Estimate,
  EstimateLineItem,
  EstimateStatus,
  EstimateTemplate,
  Expense,
  Job,
  JobCosts,
  JobNote,
  JobPhoto,
  JobStatus,
  JobTask,
  Lead,
  LeadSource,
  LeadStageId,
  Message,
  ModuleId,
  PermissionKey,
  PriceBookItem,
  Priority,
  SyncEntity,
  SyncEvent,
  TeamMember,
  TeamRole,
  VisitOutcome,
  WorkspaceData,
  WorkspaceSettings,
} from "@/types";
import { planJob } from "./job-plan";
import { usePlatformStore } from "./platform";
import { useWorkspaceStore } from "./workspace";

/* ── Inputs ────────────────────────────────────────────────────────────── */

export interface NewCustomerInput {
  name: string;
  email: string;
  phone: string;
  address: Address;
  source: LeadSource;
  type?: Customer["type"];
  tags?: string[];
  property?: string;
}

export interface NewLeadInput {
  customerId: string;
  title: string;
  moduleId: ModuleId;
  serviceCategory: string;
  value: number;
  source: LeadSource;
  stage?: LeadStageId;
  priority?: Priority;
  ownerId?: string;
  notes?: string;
  tags?: string[];
  estimateId?: string;
}

/** 8:30 on the next working day: weekends and the business calendar's holidays skipped. */
function nextWorkdayMorning(from: Date): Date {
  let day = addBusinessDays(from, 1);
  while (isHolidayDate(day)) day = addBusinessDays(day, 1);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 8, 30);
}

/** The latest a "within the hour" follow-up may fall (17:30), as in the seeded leads. */
const LAST_CALL_MINUTES = 17 * 60 + 30;

/**
 * A new lead's first task, worded and timed like the seeded leads (src/data/gen/leads.ts): by where it came
 * from, due within the hour while the office is open, otherwise first thing next working day.
 */
function firstContact(source: LeadSource, now: Date): NonNullable<Lead["nextAction"]> {
  const label =
    source === "calculator"
      ? "Review the calculator estimate and call"
      : source === "website"
        ? "Reply to the web form"
        : source === "phone"
          ? "Call back about the request"
          : "Make first contact";
  const minutes = now.getHours() * 60 + now.getMinutes();
  const soon = new Date(now.getTime() + 45 * 60_000);
  const open = !isHolidayDate(now) && minutes >= OFFICE_HOURS.start && minutes + 45 <= LAST_CALL_MINUTES;
  return { label, dueAt: (open ? soon : nextWorkdayMorning(now)).toISOString() };
}

export interface NewAppointmentInput {
  type: AppointmentType;
  title: string;
  customerId: string;
  moduleId: ModuleId;
  assigneeIds: string[];
  start: string;
  end: string;
  leadId?: string;
  jobId?: string;
  notes?: string;
  address?: Address;
}

export interface NewEstimateInput {
  title: string;
  customerId: string;
  moduleId: ModuleId;
  lineItems: EstimateLineItem[];
  leadId?: string;
  templateId?: string;
  discount?: number;
  taxRate?: number;
  scope?: string;
  terms?: string;
  origin?: Estimate["origin"];
  status?: EstimateStatus;
  /** ISO date the price is good until. Defaults to `settings.estimateValidDays` from today. */
  validUntil?: string;
}

export interface NewExpenseInput {
  date: string;
  category: Expense["category"];
  vendor: string;
  description: string;
  amount: number;
  jobId?: string;
  hasReceipt?: boolean;
  paymentMethod?: Expense["paymentMethod"];
  status?: Expense["status"];
}

export interface NewMemberInput {
  name: string;
  email: string;
  phone: string;
  role: TeamRole;
  title: string;
  skills: ModuleId[];
  hourlyRate?: number;
}

interface SyncInput {
  entity: SyncEntity;
  action: string;
  summary: string;
  detail: string;
  /** The app record the event is about (see `SyncEvent.recordId`). */
  recordId?: string;
  direction?: "push" | "pull";
  /** Log the event without showing a toast. */
  silent?: boolean;
}

export interface CompleteVisitOptions {
  /** The checklist as the technician left it. Defaults to the ticks already on the appointment. */
  checklist?: Appointment["checklist"];
  /** The lead's next action in the office. Defaults to "Send estimate", due tomorrow. */
  nextAction?: Lead["nextAction"];
}

export interface AppointmentStatusOptions {
  /** Why a cancelled or no-show appointment did not happen. Ignored for other statuses. */
  closingReason?: string;
}

interface Trigger {
  type: AutomationTriggerType;
  /** Who/what the workflow runs for, e.g. the customer's name. */
  context: string;
  stage?: LeadStageId;
  jobStatus?: JobStatus;
}

const DEFAULT_VISIT_CHECKLIST = [
  "Confirm scope with the customer",
  "Take measurements",
  "Photograph existing conditions",
  "Note access, parking and hazards",
  "Discuss budget and timeline",
];

/** Permission changes for one role within this long are one office-feed entry. */
const PERMISSION_BURST_MS = 60_000;

const DEFAULT_TERMS =
  "50% deposit to schedule, balance due on completion. Pricing valid for 30 days. Work is warrantied for 12 months from completion.";

const nowIso = (): string => new Date().toISOString();

const initialsOf = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase();
};

const hueOf = (text: string): number => {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
};

const costBucket = (category: Expense["category"]): keyof JobCosts => {
  if (category === "materials") return "materials";
  if (category === "labor") return "labor";
  if (category === "subcontractor") return "subcontractors";
  return "other";
};

/** What an expense adds to its job's costs: its amount in its bucket, unless it was rejected or is not tied to a job. */
const jobCostOf = (expense: Pick<Expense, "jobId" | "status" | "category" | "amount">): Partial<JobCosts> =>
  expense.jobId && expense.status !== "rejected" ? { [costBucket(expense.category)]: expense.amount } : {};

/** "the $1,262.67 expense at Lennox Stores" — an expense in the middle of an activity line. */
const expenseNoun = (expense: Pick<Expense, "amount" | "vendor">): string =>
  `the ${money(expense.amount, { cents: true })} expense at ${expense.vendor}`;

/** A job's costs with one expense's share taken out (`sign` -1) or put in (`sign` 1). Never below zero. */
const shiftCosts = (costs: JobCosts, share: Partial<JobCosts>, sign: 1 | -1): JobCosts => {
  const next = { ...costs };
  for (const [bucket, amount] of Object.entries(share) as Array<[keyof JobCosts, number]>) {
    next[bucket] = Math.max(0, next[bucket] + sign * amount);
  }
  return next;
};

interface CustomerTouch {
  /** A contact with the customer at this moment (moves `lastContactAt` forward, never back). */
  at?: string;
  /** Jobs added for them. */
  jobs?: number;
  /** Delivered work added (+) or taken back (−), in dollars. */
  value?: number;
}

/** Keep a customer's running fields current: last contact, number of jobs and lifetime value (completed and invoiced work). */
const touchCustomer = (customers: Customer[], customerId: string, touch: CustomerTouch): Customer[] =>
  customers.map((c) => {
    if (c.id !== customerId) return c;
    const later = touch.at !== undefined && Date.parse(touch.at) > Date.parse(c.lastContactAt);
    return {
      ...c,
      lastContactAt: later && touch.at ? touch.at : c.lastContactAt,
      jobsCount: c.jobsCount + (touch.jobs ?? 0),
      lifetimeValue: Math.max(0, c.lifetimeValue + (touch.value ?? 0)),
    };
  });

/** Put an appointment in its place in a list kept in start-time order (replacing its old copy, if any). */
const placeByStart = (appointments: Appointment[], appointment: Appointment): Appointment[] => {
  const rest = appointments.filter((a) => a.id !== appointment.id);
  const start = Date.parse(appointment.start);
  const index = rest.findIndex((a) => Date.parse(a.start) > start);
  return index === -1 ? [...rest, appointment] : [...rest.slice(0, index), appointment, ...rest.slice(index)];
};

/** Job statuses whose work is delivered — what a customer's lifetime value counts. */
const isDelivered = (status: JobStatus): boolean => status === "completed" || status === "invoiced";

/** Estimate statuses that are an exchange with the customer (it went out, they opened it, they answered). */
const CONTACT_STATUSES: ReadonlySet<EstimateStatus> = new Set<EstimateStatus>(["sent", "viewed", "accepted", "declined"]);

/** Highest numeric suffix in a list of "PREFIX-1234" numbers. */
const maxNumber = (numbers: string[]): number =>
  numbers.reduce((max, n) => Math.max(max, Number.parseInt(n.split("-").pop() ?? "0", 10) || 0), 1000);

/* ── Actions ───────────────────────────────────────────────────────────── */

export interface ActionOptions {
  /**
   * Record everything (sync log, activity, notifications) but show no toasts.
   * For surfaces whose user is not the company's staff — the public estimator:
   * a homeowner must never see "Synced to GoHighLevel".
   */
  quiet?: boolean;
}

/**
 * Build the action set for one company.
 * @param companyId workspace to act on
 * @param actorId   team member performing the action (defaults to the company owner)
 * @param options   `quiet: true` suppresses the sync toasts
 */
export function createWorkspaceActions(companyId: string, actorId?: string, options: ActionOptions = {}) {
  const ws = (): WorkspaceData => {
    const w = useWorkspaceStore.getState().byCompany[companyId];
    if (!w) throw new Error(`No workspace for company "${companyId}"`);
    return w;
  };
  const patch = (recipe: (w: WorkspaceData) => Partial<WorkspaceData>): void =>
    useWorkspaceStore.getState().patch(companyId, recipe);
  const actor = (): string | undefined =>
    actorId ?? ws().team.find((m) => m.role === "owner")?.id ?? ws().team[0]?.id;
  const customerName = (customerId: string): string =>
    ws().customers.find((c) => c.id === customerId)?.name ?? "Customer";
  const company = () => usePlatformStore.getState().companies.find((c) => c.id === companyId);
  /** A billing suspension pauses GoHighLevel: nothing syncs and no workflow runs; changes queue until reactivated. */
  const isSuspended = (): boolean => company()?.status === "suspended";
  const isConnected = (): boolean => {
    const current = company();
    if (!current || current.status === "suspended") return false;
    return current.ghl.status === "connected" || current.ghl.status === "degraded";
  };

  /* ── plumbing: sync log, activity feed, automations ── */

  function recordSync(input: SyncInput, toastSummary?: string): void {
    const id = uid("sync");
    const connected = isConnected();
    const settleMs = 380 + Math.round(Math.random() * 520);
    const event: SyncEvent = {
      id,
      companyId,
      at: nowIso(),
      direction: input.direction ?? "push",
      entity: input.entity,
      action: input.action,
      summary: input.summary,
      recordId: input.recordId,
      status: connected ? "syncing" : "failed",
      durationMs: 0,
      detail: connected ? input.detail : input.detail.replace(/· \d+$/, "· queued"),
      error: connected
        ? undefined
        : isSuspended()
          ? "Sync paused while the workspace is suspended — change queued until it's reactivated"
          : "No active GoHighLevel connection — change queued for retry",
    };
    patch((w) => ({ syncEvents: [event, ...w.syncEvents].slice(0, 300) }));

    const showToast = !input.silent && !options.quiet;
    if (!connected) {
      if (showToast) notify.queued(input.summary, isSuspended() ? "suspended" : "disconnected");
      return;
    }
    window.setTimeout(() => {
      patch((w) => ({
        syncEvents: w.syncEvents.map((e) =>
          e.id === id ? { ...e, status: "success", durationMs: settleMs } : e,
        ),
      }));
    }, settleMs);
    if (showToast) notify.sync(toastSummary ?? input.summary, settleMs);
  }

  /** Put something in the office's notification bell: news from outside the office (a customer, the field). */
  function recordNotification(kind: ActivityKind, title: string, body: string, href?: string): void {
    const notification: AppNotification = {
      id: uid("ntf"),
      companyId,
      at: nowIso(),
      kind,
      title,
      body,
      read: false,
      href,
    };
    patch((w) => ({ notifications: [notification, ...w.notifications].slice(0, 60) }));
  }

  function recordActivity(kind: ActivityKind, text: string, href?: string, system = false): void {
    const item: ActivityItem = {
      id: uid("act"),
      companyId,
      at: nowIso(),
      kind,
      actorId: system ? undefined : actor(),
      text,
      href,
    };
    patch((w) => ({ activity: [item, ...w.activity].slice(0, 200) }));
  }

  function matchAutomations(trigger: Trigger) {
    return ws().automations.filter(
      (a) =>
        a.enabled &&
        a.trigger.type === trigger.type &&
        (a.trigger.stage === undefined || a.trigger.stage === trigger.stage) &&
        (a.trigger.jobStatus === undefined || a.trigger.jobStatus === trigger.jobStatus),
    );
  }

  /** Record the sync and fire any enabled GoHighLevel workflows listening for `trigger`. */
  function sync(input: SyncInput, trigger?: Trigger): void {
    const hits = trigger && isConnected() ? matchAutomations(trigger) : [];
    const first = hits[0];
    recordSync(
      input,
      first ? `${input.summary} · workflow “${first.ghlWorkflowName}” triggered` : undefined,
    );
    if (!trigger || hits.length === 0) return;
    const at = nowIso();
    const ids = new Set(hits.map((h) => h.id));
    patch((w) => ({
      automations: w.automations.map((a) =>
        ids.has(a.id) ? { ...a, runs30d: a.runs30d + 1, lastRunAt: at } : a,
      ),
    }));
    for (const a of hits) {
      recordSync({
        entity: "workflow",
        action: "Workflow triggered",
        summary: `“${a.ghlWorkflowName}” started for ${trigger.context}`,
        detail: `POST /contacts/:id/workflow/${a.ghlWorkflowId} · 200`,
        recordId: a.id,
        silent: true,
      });
      recordActivity("automation", `Workflow “${a.ghlWorkflowName}” started for ${trigger.context}`, paths.app.automation(a.id), true);
    }
  }

  /* ── customers ── */

  function addCustomer(input: NewCustomerInput): Customer {
    const at = nowIso();
    const customer: Customer = {
      id: uid("cus"),
      companyId,
      name: input.name,
      initials: initialsOf(input.name),
      hue: hueOf(input.name),
      email: input.email,
      phone: input.phone,
      address: input.address,
      type: input.type ?? "residential",
      tags: input.tags ?? [],
      source: input.source,
      createdAt: at,
      lastContactAt: at,
      lifetimeValue: 0,
      jobsCount: 0,
      property: input.property ?? "",
      ghlContactId: ghlId(),
    };
    patch((w) => ({ customers: [customer, ...w.customers] }));
    sync({
      entity: "contact",
      action: "Contact created",
      summary: `${customer.name} added as a contact`,
      detail: "POST /contacts · 201",
      recordId: customer.id,
    });
    return customer;
  }

  function updateCustomer(
    customerId: string,
    changes: Partial<Pick<Customer, "name" | "email" | "phone" | "address" | "tags" | "type" | "property" | "source">>,
  ): void {
    const customer = ws().customers.find((c) => c.id === customerId);
    if (!customer) return;
    patch((w) => ({
      customers: w.customers.map((c) =>
        c.id === customerId
          ? { ...c, ...changes, initials: changes.name ? initialsOf(changes.name) : c.initials }
          : c,
      ),
    }));
    sync({
      entity: "contact",
      action: "Contact updated",
      summary: `${changes.name ?? customer.name}'s details updated`,
      detail: `PUT /contacts/${customer.ghlContactId} · 200`,
      recordId: customerId,
    });
  }

  /* ── leads ── */

  function addLead(input: NewLeadInput): Lead {
    const at = nowIso();
    const stage = input.stage ?? "new";
    const top = Math.min(0, ...ws().leads.filter((l) => l.stage === stage).map((l) => l.order));
    const lead: Lead = {
      id: uid("lead"),
      companyId,
      customerId: input.customerId,
      title: input.title,
      moduleId: input.moduleId,
      serviceCategory: input.serviceCategory,
      stage,
      order: top - 1,
      value: input.value,
      source: input.source,
      priority: input.priority ?? "medium",
      ownerId: input.ownerId ?? actor() ?? "",
      createdAt: at,
      updatedAt: at,
      stageEnteredAt: at,
      nextAction:
        stage === "new"
          ? firstContact(input.source, new Date())
          : { label: "Make first contact", dueAt: addDays(new Date(), 1).toISOString() },
      tags: input.tags ?? [],
      notes: input.notes ?? "",
      estimateId: input.estimateId,
      ghlOpportunityId: ghlId(),
    };
    patch((w) => ({ leads: [lead, ...w.leads] }));
    const name = customerName(lead.customerId);
    sync(
      {
        entity: "opportunity",
        action: "Opportunity created",
        summary: `New lead from ${name}`,
        detail: "POST /opportunities · 201",
        recordId: lead.id,
      },
      { type: "lead_created", context: name },
    );
    recordActivity("lead", `New lead: ${name} — ${lead.title}`, paths.app.lead(lead.id), input.source === "calculator");
    if (input.source === "calculator") {
      recordNotification(
        "lead",
        "New estimate request",
        `${name} built a “${lead.title}” estimate in your price calculator — ${money(lead.value)}.`,
        paths.app.lead(lead.id),
      );
    }
    return lead;
  }

  /**
   * The office's next step for a lead that has just entered `stage`, worded and timed as the seeded leads
   * (src/data/gen/leads.ts) and the other actions set it. Won and lost leads have nothing left to do.
   */
  function stageNextAction(lead: Lead, stage: LeadStageId): Lead["nextAction"] {
    const now = new Date();
    const bookVisit = { label: "Book the site visit", dueAt: nextWorkdayMorning(now).toISOString() };
    switch (stage) {
      case "new":
        return firstContact(lead.source, now);
      case "contacted":
        return bookVisit;
      case "visit_scheduled": {
        // As addAppointment and completeVisit set it: the booked visit, else the estimate it calls for.
        const visits = ws().appointments.filter((a) => a.leadId === lead.id && a.type === "site_visit");
        const open = visits.find((a) => a.status !== "completed" && a.status !== "cancelled" && a.status !== "no_show");
        if (open) return { label: "Complete site visit", dueAt: open.start };
        if (visits.some((a) => a.status === "completed")) {
          return { label: "Send estimate", dueAt: addDays(now, 1).toISOString() };
        }
        return bookVisit;
      }
      case "estimate_sent":
        return { label: "Follow up on estimate", dueAt: addDays(now, 2).toISOString() };
      case "negotiation":
        return { label: "Send the revised estimate", dueAt: addDays(now, 1).toISOString() };
      default:
        return undefined;
    }
  }

  /**
   * Move a lead to a stage and position (kanban drop). A new stage brings that stage's next action; a reorder
   * inside the column keeps the lead's own.
   * @param toIndex position inside the destination column (0 = top). Defaults to the top.
   */
  function moveLead(leadId: string, toStage: LeadStageId, toIndex?: number): void {
    const lead = ws().leads.find((l) => l.id === leadId);
    if (!lead) return;
    const fromStage = lead.stage;
    const at = nowIso();
    const nextAction = fromStage === toStage ? lead.nextAction : stageNextAction(lead, toStage);
    patch((w) => {
      const rest = w.leads.filter((l) => l.id !== leadId);
      const column = rest.filter((l) => l.stage === toStage).sort((a, b) => a.order - b.order);
      const index = Math.max(0, Math.min(toIndex ?? 0, column.length));
      column.splice(index, 0, {
        ...lead,
        stage: toStage,
        updatedAt: at,
        stageEnteredAt: fromStage === toStage ? lead.stageEnteredAt : at,
        nextAction,
      });
      const reordered = column.map((l, i) => (l.order === i ? l : { ...l, order: i }));
      return { leads: [...rest.filter((l) => l.stage !== toStage), ...reordered] };
    });
    if (fromStage === toStage) return;
    const stage = STAGE_BY_ID[toStage];
    const name = customerName(lead.customerId);
    sync(
      {
        entity: "opportunity",
        action: "Stage updated",
        summary: `${name} moved to ${stage.name}`,
        detail: `PUT /opportunities/${lead.ghlOpportunityId} · 200`,
        recordId: leadId,
      },
      { type: "lead_stage_changed", context: name, stage: toStage },
    );
    recordActivity("lead", `moved ${name} to ${stage.name}`, paths.app.lead(leadId));
  }

  function updateLead(
    leadId: string,
    changes: Partial<
      Pick<
        Lead,
        | "title"
        | "value"
        | "priority"
        | "ownerId"
        | "tags"
        | "notes"
        | "nextAction"
        | "moduleId"
        | "serviceCategory"
        | "lostReason"
        | "estimateId"
      >
    >,
    options: { silent?: boolean } = {},
  ): void {
    const lead = ws().leads.find((l) => l.id === leadId);
    if (!lead) return;
    patch((w) => ({
      leads: w.leads.map((l) => (l.id === leadId ? { ...l, ...changes, updatedAt: nowIso() } : l)),
    }));
    sync({
      entity: "opportunity",
      action: "Opportunity updated",
      summary: `${customerName(lead.customerId)}'s lead updated`,
      detail: `PUT /opportunities/${lead.ghlOpportunityId} · 200`,
      recordId: leadId,
      silent: options.silent,
    });
  }

  /* ── appointments ── */

  function addAppointment(input: NewAppointmentInput): Appointment {
    const customer = ws().customers.find((c) => c.id === input.customerId);
    const appointment: Appointment = {
      id: uid("apt"),
      companyId,
      type: input.type,
      title: input.title,
      customerId: input.customerId,
      leadId: input.leadId,
      jobId: input.jobId,
      moduleId: input.moduleId,
      assigneeIds: input.assigneeIds,
      start: input.start,
      end: input.end,
      status: "scheduled",
      address: input.address ?? customer?.address ?? { line1: "", city: "", state: "", zip: "" },
      notes: input.notes ?? "",
      checklist: DEFAULT_VISIT_CHECKLIST.map((label, i) => ({ id: `chk_${i}`, label, done: false })),
      bookedAt: nowIso(),
      ghlAppointmentId: ghlId(),
    };
    // The list is kept in start-time order (the schedules read it that way).
    patch((w) => ({ appointments: placeByStart(w.appointments, appointment) }));

    // Booking a site visit advances an early-stage lead.
    const lead = input.leadId ? ws().leads.find((l) => l.id === input.leadId) : undefined;
    if (lead && input.type === "site_visit" && (lead.stage === "new" || lead.stage === "contacted")) {
      const at = nowIso();
      patch((w) => ({
        leads: w.leads.map((l) =>
          l.id === lead.id
            ? {
                ...l,
                stage: "visit_scheduled",
                stageEnteredAt: at,
                updatedAt: at,
                nextAction: { label: "Complete site visit", dueAt: input.start },
              }
            : l,
        ),
      }));
    }

    const name = customer?.name ?? "Customer";
    sync(
      {
        entity: "appointment",
        action: "Appointment booked",
        summary: `${appointment.title} booked for ${name}`,
        detail: "POST /calendars/events/appointments · 201",
        recordId: appointment.id,
      },
      { type: "appointment_booked", context: name },
    );
    recordActivity("appointment", `scheduled ${appointment.title} for ${name}`, paths.app.appointment(appointment.id));
    return appointment;
  }

  function updateAppointment(
    appointmentId: string,
    changes: Partial<Pick<Appointment, "title" | "start" | "end" | "assigneeIds" | "notes">>,
  ): void {
    const appointment = ws().appointments.find((a) => a.id === appointmentId);
    if (!appointment) return;
    const rescheduled = changes.start !== undefined && changes.start !== appointment.start;
    patch((w) => {
      const current = w.appointments.find((a) => a.id === appointmentId);
      if (!current) return {};
      const next = { ...current, ...changes };
      // A new start time moves it to its place in the start-time order.
      return {
        appointments: rescheduled
          ? placeByStart(w.appointments, next)
          : w.appointments.map((a) => (a.id === appointmentId ? next : a)),
      };
    });
    const reassigned = changes.assigneeIds !== undefined;
    sync({
      entity: "appointment",
      action: rescheduled ? "Appointment rescheduled" : reassigned ? "Appointment reassigned" : "Appointment updated",
      summary: `${appointment.title} ${rescheduled ? "rescheduled" : reassigned ? "reassigned" : "updated"}`,
      detail: `PUT /calendars/events/appointments/${appointment.ghlAppointmentId} · 200`,
      recordId: appointmentId,
    });
  }

  /**
   * Move an appointment along (confirmed, en route, in progress…) or close it.
   * A cancelled or no-show appointment keeps `options.closingReason`; reopening it clears the reason.
   */
  function setAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
    options: AppointmentStatusOptions = {},
  ): void {
    const appointment = ws().appointments.find((a) => a.id === appointmentId);
    if (!appointment || appointment.status === status) return;
    const closed = status === "cancelled" || status === "no_show";
    const closingReason = closed ? options.closingReason?.trim() || undefined : undefined;
    patch((w) => ({
      appointments: w.appointments.map((a) => (a.id === appointmentId ? { ...a, status, closingReason } : a)),
    }));
    const label = APPOINTMENT_STATUS[status].label.toLowerCase();
    sync({
      entity: "appointment",
      action: "Status updated",
      summary: `${appointment.title} marked ${label}`,
      detail: `PUT /calendars/events/appointments/${appointment.ghlAppointmentId} · 200`,
      recordId: appointmentId,
    });
    recordActivity(
      "appointment",
      `marked ${appointment.title} as ${label}${closingReason ? ` — ${closingReason}` : ""}`,
      paths.app.appointment(appointmentId),
    );
  }

  function toggleChecklistItem(appointmentId: string, itemId: string): void {
    patch((w) => ({
      appointments: w.appointments.map((a) =>
        a.id === appointmentId
          ? { ...a, checklist: a.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)) }
          : a,
      ),
    }));
  }

  /**
   * Technician finishes a site visit: saves the outcome (with its photos, when given) and the checklist as they
   * left it — unticked items stay unticked for the office to see — sets the lead's next action and fires the
   * post-visit workflow.
   */
  function completeVisit(
    appointmentId: string,
    outcome: Omit<VisitOutcome, "completedAt">,
    options: CompleteVisitOptions = {},
  ): void {
    const appointment = ws().appointments.find((a) => a.id === appointmentId);
    if (!appointment) return;
    const at = nowIso();
    const nextAction = options.nextAction ?? { label: "Send estimate", dueAt: addDays(new Date(), 1).toISOString() };
    patch((w) => ({
      appointments: w.appointments.map((a) =>
        a.id === appointmentId
          ? {
              ...a,
              status: "completed",
              checklist: options.checklist ?? a.checklist,
              outcome: { ...outcome, completedAt: at },
            }
          : a,
      ),
      leads: appointment.leadId
        ? w.leads.map((l) => (l.id === appointment.leadId ? { ...l, updatedAt: at, nextAction } : l))
        : w.leads,
      customers: touchCustomer(w.customers, appointment.customerId, { at }),
    }));
    const name = customerName(appointment.customerId);
    sync(
      {
        entity: "appointment",
        action: "Visit completed",
        summary: `Site visit for ${name} completed`,
        detail: `PUT /calendars/events/appointments/${appointment.ghlAppointmentId} · 200`,
        recordId: appointmentId,
      },
      { type: "site_visit_completed", context: name },
    );
    recordSync({
      entity: "note",
      action: "Note added",
      summary: `Visit summary saved to ${name}'s contact`,
      detail: "POST /contacts/:id/notes · 201",
      recordId: appointment.customerId,
      silent: true,
    });
    const href = appointment.leadId ? paths.app.lead(appointment.leadId) : paths.app.appointment(appointmentId);
    recordActivity("appointment", `completed the site visit for ${name}`, href);
    recordNotification(
      "appointment",
      "Site visit completed",
      `${name}: ${outcome.recommendedNextStep || outcome.summary || "the visit summary is ready to review"}`,
      href,
    );
  }

  /* ── estimates ── */

  function addEstimate(input: NewEstimateInput): Estimate {
    const w = ws();
    const at = nowIso();
    const estimate: Estimate = {
      id: uid("est"),
      companyId,
      number: `${w.settings.estimatePrefix}-${maxNumber(w.estimates.map((e) => e.number)) + 1}`,
      title: input.title,
      customerId: input.customerId,
      leadId: input.leadId,
      moduleId: input.moduleId,
      templateId: input.templateId,
      status: input.status ?? "draft",
      origin: input.origin ?? "manual",
      lineItems: input.lineItems,
      discount: input.discount ?? 0,
      taxRate: input.taxRate ?? w.settings.taxRate,
      scope: input.scope ?? "",
      terms: input.terms ?? DEFAULT_TERMS,
      createdAt: at,
      validUntil: input.validUntil ?? addDays(new Date(), w.settings.estimateValidDays).toISOString(),
      createdById: actor() ?? "",
    };
    patch((s) => ({
      estimates: [estimate, ...s.estimates],
      leads: input.leadId
        ? s.leads.map((l) => (l.id === input.leadId ? { ...l, estimateId: estimate.id } : l))
        : s.leads,
      estimateTemplates: input.templateId
        ? s.estimateTemplates.map((t) =>
            t.id === input.templateId ? { ...t, usageCount: t.usageCount + 1 } : t,
          )
        : s.estimateTemplates,
    }));
    recordSync({
      entity: "estimate",
      action: "Estimate created",
      summary: `Estimate ${estimate.number} saved for ${customerName(estimate.customerId)}`,
      detail: "POST /opportunities/:id/custom-fields · 200",
      recordId: estimate.id,
      silent: true,
    });
    recordActivity(
      "estimate",
      `created estimate ${estimate.number} for ${customerName(estimate.customerId)}`,
      paths.app.estimate(estimate.id),
      estimate.origin === "calculator",
    );
    return estimate;
  }

  /**
   * Save edits to an estimate. Re-linking it to another lead (`leadId`) moves the lead's `estimateId` link with it;
   * switching `templateId` counts one more use of the new template.
   */
  function updateEstimate(
    estimateId: string,
    changes: Partial<
      Pick<
        Estimate,
        | "title"
        | "lineItems"
        | "discount"
        | "taxRate"
        | "scope"
        | "terms"
        | "validUntil"
        | "customerId"
        | "moduleId"
        | "leadId"
        | "templateId"
      >
    >,
  ): void {
    const estimate = ws().estimates.find((e) => e.id === estimateId);
    if (!estimate) return;
    const relinked = "leadId" in changes && changes.leadId !== estimate.leadId;
    const retemplated = changes.templateId !== undefined && changes.templateId !== estimate.templateId;
    patch((w) => ({
      estimates: w.estimates.map((e) => (e.id === estimateId ? { ...e, ...changes } : e)),
      leads: relinked
        ? w.leads.map((l) => {
            if (l.id === changes.leadId) return { ...l, estimateId };
            if (l.id === estimate.leadId && l.estimateId === estimateId) return { ...l, estimateId: undefined };
            return l;
          })
        : w.leads,
      estimateTemplates: retemplated
        ? w.estimateTemplates.map((t) => (t.id === changes.templateId ? { ...t, usageCount: t.usageCount + 1 } : t))
        : w.estimateTemplates,
    }));
  }

  function setEstimateStatus(estimateId: string, status: EstimateStatus): void {
    const estimate = ws().estimates.find((e) => e.id === estimateId);
    if (!estimate || estimate.status === status) return;
    const at = nowIso();
    const total = estimateTotals(estimate).total;
    const leadStage: LeadStageId | undefined =
      status === "sent" ? "estimate_sent" : status === "accepted" ? "won" : status === "declined" ? "lost" : undefined;
    patch((w) => ({
      estimates: w.estimates.map((e) =>
        e.id === estimateId
          ? {
              ...e,
              status,
              sentAt: status === "sent" ? at : e.sentAt,
              viewedAt: status === "viewed" ? at : e.viewedAt,
              decidedAt: status === "accepted" || status === "declined" ? at : e.decidedAt,
            }
          : e,
      ),
      leads:
        estimate.leadId && leadStage
          ? w.leads.map((l) =>
              l.id === estimate.leadId && l.stage !== leadStage
                ? {
                    ...l,
                    stage: leadStage,
                    value: Math.round(total),
                    stageEnteredAt: at,
                    updatedAt: at,
                    order: -1,
                    nextAction:
                      status === "sent"
                        ? { label: "Follow up on estimate", dueAt: addDays(new Date(), 2).toISOString() }
                        : undefined,
                  }
                : l,
            )
          : w.leads,
      // Sending it, the customer opening it and their answer are all contact with them.
      customers: CONTACT_STATUSES.has(status) ? touchCustomer(w.customers, estimate.customerId, { at }) : w.customers,
    }));
    const name = customerName(estimate.customerId);
    const trigger: Trigger | undefined =
      status === "sent"
        ? { type: "estimate_sent", context: name }
        : status === "accepted"
          ? { type: "estimate_accepted", context: name }
          : undefined;
    sync(
      {
        entity: "estimate",
        action: `Estimate ${status}`,
        summary: `Estimate ${estimate.number} ${status === "sent" ? `sent to ${name}` : `marked ${status}`}`,
        detail: `PUT /opportunities/:id · 200`,
        recordId: estimateId,
      },
      trigger,
    );
    recordActivity(
      "estimate",
      status === "sent"
        ? `sent estimate ${estimate.number} to ${name}`
        : `marked estimate ${estimate.number} as ${status}`,
      paths.app.estimate(estimateId),
    );
    if (status === "accepted") {
      recordNotification(
        "estimate",
        "Estimate accepted",
        `${name} accepted ${estimate.number} — ${money(total)}. Convert it to a job to get it on the schedule.`,
        paths.app.estimate(estimateId),
      );
    }
  }

  /**
   * Send an estimate that already went out to the customer again (`sentAt` moves to now; its status stays).
   * A draft is sent with `setEstimateStatus(id, "sent")` instead.
   */
  function resendEstimate(estimateId: string): void {
    const estimate = ws().estimates.find((e) => e.id === estimateId);
    if (!estimate || estimate.status === "draft") return;
    const at = nowIso();
    patch((w) => ({
      estimates: w.estimates.map((e) => (e.id === estimateId ? { ...e, sentAt: at } : e)),
      customers: touchCustomer(w.customers, estimate.customerId, { at }),
    }));
    const name = customerName(estimate.customerId);
    sync({
      entity: "estimate",
      action: "Estimate resent",
      summary: `Estimate ${estimate.number} sent to ${name} again`,
      detail: "POST /conversations/messages · 201",
      recordId: estimateId,
    });
    recordActivity("estimate", `resent estimate ${estimate.number} to ${name}`, paths.app.estimate(estimateId));
  }

  /** Turn an accepted estimate into a scheduled job with tasks from the industry workflow. */
  function convertEstimateToJob(estimateId: string): Job | undefined {
    const w = ws();
    const estimate = w.estimates.find((e) => e.id === estimateId);
    if (!estimate) return undefined;
    const existing = w.jobs.find((j) => j.estimateId === estimateId);
    if (existing) return existing;

    const totals = estimateTotals(estimate);
    const revenue = Math.round(totals.subtotal - totals.discount);
    const mod = MODULE_BY_ID[estimate.moduleId];
    const customer = w.customers.find((c) => c.id === estimate.customerId);
    const lead = estimate.leadId ? w.leads.find((l) => l.id === estimate.leadId) : undefined;
    const company = usePlatformStore.getState().companies.find((c) => c.id === companyId);
    // The job's own part of the workflow, the way the seeded jobs are planned; the whole workflow only as a fallback.
    const plan = company ? planJob(company, estimate, lead, revenue) : undefined;
    const planned = plan?.tasks ?? mod.workflow.flatMap((stage, stageIndex) => stage.checklist.map((label) => ({ label, stageId: stage.id, stage: stageIndex })));
    const tasks: JobTask[] = planned.map((task, i) => ({ id: uid(`task${i}`), label: task.label, stageId: task.stageId, done: false }));
    const sumCost = (kinds: EstimateLineItem["kind"][]): number =>
      Math.round(
        estimate.lineItems
          .filter((li) => !li.optional && kinds.includes(li.kind))
          .reduce((sum, li) => sum + lineCost(li), 0),
      );
    const leadTech =
      w.team.find((m) => m.role === "technician" && m.skills.includes(estimate.moduleId)) ??
      w.team.find((m) => m.role === "technician") ??
      w.team[0];
    // First open workday a week out, for as many workdays as the work takes one technician.
    const start = addBusinessDays(new Date(), 5);
    start.setHours(8, 0, 0, 0);
    const end = addBusinessDays(start, Math.max(0, (plan?.days ?? 3) - 1));
    end.setHours(16, 0, 0, 0);

    const job: Job = {
      id: uid("job"),
      companyId,
      number: `${w.settings.jobPrefix}-${maxNumber(w.jobs.map((j) => j.number)) + 1}`,
      title: plan?.title ?? estimate.title,
      customerId: estimate.customerId,
      estimateId: estimate.id,
      leadId: estimate.leadId,
      moduleId: estimate.moduleId,
      serviceCategory: plan?.serviceCategory ?? lead?.serviceCategory ?? mod.serviceCategories[0]?.name ?? mod.name,
      status: "scheduled",
      priority: lead?.priority ?? "medium",
      stageIndex: planned[0]?.stage ?? 0,
      progress: 0,
      leadTechId: leadTech?.id ?? "",
      crewIds: leadTech ? [leadTech.id] : [],
      scheduledStart: start.toISOString(),
      scheduledEnd: end.toISOString(),
      address: customer?.address ?? { line1: "", city: "", state: "", zip: "" },
      revenue,
      invoiced: 0,
      paid: 0,
      budget: {
        labor: sumCost(["labor"]),
        materials: sumCost(["material", "equipment"]),
        subcontractors: 0,
        other: sumCost(["permit", "other"]),
      },
      costs: { labor: 0, materials: 0, subcontractors: 0, other: 0 },
      tasks,
      notes: [],
      photos: [],
      ghlOpportunityId: lead?.ghlOpportunityId ?? ghlId(),
    };
    patch((s) => ({ jobs: [job, ...s.jobs], customers: touchCustomer(s.customers, job.customerId, { jobs: 1 }) }));
    const name = customer?.name ?? "Customer";
    sync(
      {
        entity: "opportunity",
        action: "Job created",
        summary: `Job ${job.number} created for ${name}`,
        detail: "PUT /opportunities/:id · 200",
        recordId: job.id,
      },
      { type: "job_scheduled", context: name },
    );
    recordActivity("job", `created job ${job.number} from estimate ${estimate.number}`, paths.app.job(job.id));
    return job;
  }

  /* ── jobs ── */

  function updateJob(
    jobId: string,
    changes: Partial<
      Pick<
        Job,
        | "title"
        | "priority"
        | "leadTechId"
        | "crewIds"
        | "scheduledStart"
        | "scheduledEnd"
        | "revenue"
        | "invoiced"
        | "paid"
        | "stageIndex"
      >
    >,
  ): void {
    const job = ws().jobs.find((j) => j.id === jobId);
    if (!job) return;
    patch((w) => ({ jobs: w.jobs.map((j) => (j.id === jobId ? { ...j, ...changes } : j)) }));
    sync({
      entity: "opportunity",
      action: "Job updated",
      summary: `Job ${job.number} updated`,
      detail: `PUT /opportunities/${job.ghlOpportunityId} · 200`,
      recordId: jobId,
    });
  }

  function setJobStatus(jobId: string, status: JobStatus): void {
    const job = ws().jobs.find((j) => j.id === jobId);
    if (!job || job.status === status) return;
    const at = nowIso();
    const done = isDelivered(status);
    // Finished work joins the customer's lifetime value; reopening it takes it back out.
    const delivered = done && !isDelivered(job.status) ? job.revenue : !done && isDelivered(job.status) ? -job.revenue : 0;
    patch((w) => ({
      customers: delivered
        ? touchCustomer(w.customers, job.customerId, { value: delivered, at: done ? at : undefined })
        : w.customers,
      jobs: w.jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status,
              progress: done ? 100 : j.progress,
              completedAt: done ? (j.completedAt ?? at) : j.completedAt,
              invoiced: status === "invoiced" ? j.revenue : j.invoiced,
              tasks: done ? j.tasks.map((t) => (t.done ? t : { ...t, done: true, doneAt: at, doneById: actor() })) : j.tasks,
              stageIndex: done ? Math.max(0, MODULE_BY_ID[j.moduleId].workflow.length - 1) : j.stageIndex,
            }
          : j,
      ),
    }));
    const name = customerName(job.customerId);
    const label = JOB_STATUS[status].label.toLowerCase();
    sync(
      {
        entity: "opportunity",
        action: "Job status updated",
        summary: `Job ${job.number} marked ${label}`,
        detail: `PUT /opportunities/${job.ghlOpportunityId} · 200`,
        recordId: jobId,
      },
      status === "completed"
        ? { type: "job_completed", context: name }
        : { type: "job_status_changed", context: name, jobStatus: status },
    );
    recordActivity("job", `marked job ${job.number} as ${label}`, paths.app.job(jobId));
  }

  /** Check / uncheck a task. Progress and the current workflow stage are derived from the task list. */
  function toggleJobTask(jobId: string, taskId: string): void {
    const at = nowIso();
    patch((w) => ({
      jobs: w.jobs.map((j) => {
        if (j.id !== jobId) return j;
        const tasks = j.tasks.map((t) =>
          t.id === taskId
            ? { ...t, done: !t.done, doneAt: t.done ? undefined : at, doneById: t.done ? undefined : actor() }
            : t,
        );
        const doneCount = tasks.filter((t) => t.done).length;
        const stages = MODULE_BY_ID[j.moduleId].workflow;
        const firstOpen = stages.findIndex((s) => tasks.some((t) => t.stageId === s.id && !t.done));
        return {
          ...j,
          tasks,
          progress: tasks.length ? Math.round((doneCount / tasks.length) * 100) : j.progress,
          stageIndex: firstOpen === -1 ? Math.max(0, stages.length - 1) : firstOpen,
          status: j.status === "scheduled" && doneCount > 0 ? "in_progress" : j.status,
        };
      }),
    }));
  }

  function addJobNote(jobId: string, body: string, kind: JobNote["kind"] = "note"): void {
    const job = ws().jobs.find((j) => j.id === jobId);
    if (!job) return;
    const note: JobNote = { id: uid("note"), authorId: actor() ?? "", at: nowIso(), body, kind };
    patch((w) => ({
      jobs: w.jobs.map((j) => (j.id === jobId ? { ...j, notes: [note, ...j.notes] } : j)),
    }));
    recordSync({
      entity: "note",
      action: "Note added",
      summary: `Note added to job ${job.number}`,
      detail: "POST /contacts/:id/notes · 201",
      recordId: jobId,
      silent: kind === "note",
    });
    if (kind !== "note") {
      recordActivity("job", `${kind === "issue" ? "flagged an issue on" : "posted an update on"} job ${job.number}`, paths.app.job(jobId));
    }
  }

  function addJobPhoto(jobId: string, caption: string, kind: JobPhoto["kind"] = "progress"): void {
    const job = ws().jobs.find((j) => j.id === jobId);
    if (!job) return;
    const photo: JobPhoto = {
      id: uid("photo"),
      authorId: actor() ?? "",
      at: nowIso(),
      caption,
      kind,
      hue: Math.floor(Math.random() * 360),
    };
    patch((w) => ({
      jobs: w.jobs.map((j) => (j.id === jobId ? { ...j, photos: [photo, ...j.photos] } : j)),
    }));
    recordSync({
      entity: "note",
      action: "Photo uploaded",
      summary: `Photo added to job ${job.number}`,
      detail: "POST /medias/upload-file · 201",
      recordId: jobId,
      silent: true,
    });
  }

  /* ── expenses ── */

  function addExpense(input: NewExpenseInput): Expense {
    const expense: Expense = {
      id: uid("exp"),
      companyId,
      date: input.date,
      category: input.category,
      vendor: input.vendor,
      description: input.description,
      amount: input.amount,
      jobId: input.jobId,
      memberId: actor() ?? "",
      status: input.status ?? "pending",
      hasReceipt: input.hasReceipt ?? false,
      paymentMethod: input.paymentMethod ?? "card",
    };
    const share = jobCostOf(expense);
    patch((w) => ({
      expenses: [expense, ...w.expenses],
      jobs: expense.jobId
        ? w.jobs.map((j) => (j.id === expense.jobId ? { ...j, costs: shiftCosts(j.costs, share, 1) } : j))
        : w.jobs,
    }));
    recordActivity("expense", `logged a ${expense.category} expense at ${expense.vendor}`, paths.app.finance);
    return expense;
  }

  /**
   * Edit an expense. A job-linked expense counts in its job's costs unless it is rejected: rejecting it takes its
   * amount off the job, approving it again puts it back, and a new category moves it to that cost bucket.
   * Approving, rejecting and deleting are recorded in the activity feed.
   */
  function updateExpense(
    expenseId: string,
    changes: Partial<Pick<Expense, "status" | "category" | "vendor" | "description" | "hasReceipt" | "date">>,
  ): void {
    const expense = ws().expenses.find((e) => e.id === expenseId);
    if (!expense) return;
    const next: Expense = { ...expense, ...changes };
    const before = jobCostOf(expense);
    const after = jobCostOf(next);
    const moved = Object.entries(before).join() !== Object.entries(after).join();
    patch((w) => ({
      expenses: w.expenses.map((e) => (e.id === expenseId ? next : e)),
      jobs: moved
        ? w.jobs.map((j) =>
            j.id === expense.jobId ? { ...j, costs: shiftCosts(shiftCosts(j.costs, before, -1), after, 1) } : j,
          )
        : w.jobs,
    }));
    if (next.status !== expense.status && next.status !== "pending") {
      recordActivity("expense", `${next.status} ${expenseNoun(expense)}`, paths.app.finance);
    }
  }

  function removeExpense(expenseId: string): void {
    const expense = ws().expenses.find((e) => e.id === expenseId);
    if (!expense) return;
    const share = jobCostOf(expense);
    patch((w) => ({
      expenses: w.expenses.filter((e) => e.id !== expenseId),
      jobs: expense.jobId
        ? w.jobs.map((j) => (j.id === expense.jobId ? { ...j, costs: shiftCosts(j.costs, share, -1) } : j))
        : w.jobs,
    }));
    recordActivity("expense", `deleted ${expenseNoun(expense)}`, paths.app.finance);
  }

  /* ── conversations ── */

  function touchConversation(conversationId: string, update: (c: Conversation) => Conversation): void {
    patch((w) => ({
      conversations: w.conversations.map((c) => (c.id === conversationId ? update(c) : c)),
    }));
  }

  /** Send an outbound message. It goes "sending" → "delivered" like a real GHL conversation. */
  function sendMessage(conversationId: string, body: string, channel?: Channel): void {
    const conversation = ws().conversations.find((c) => c.id === conversationId);
    if (!conversation) return;
    const at = nowIso();
    const message: Message = {
      id: uid("msg"),
      direction: "outbound",
      channel: channel ?? conversation.channel,
      body,
      at,
      authorId: actor(),
      status: "sending",
    };
    patch((w) => ({
      conversations: w.conversations.map((c) =>
        c.id === conversationId ? { ...c, lastMessageAt: at, unreadCount: 0, messages: [...c.messages, message] } : c,
      ),
      customers: touchCustomer(w.customers, conversation.customerId, { at }),
    }));
    const delivered = isConnected();
    window.setTimeout(() => {
      touchConversation(conversationId, (c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.id === message.id ? { ...m, status: delivered ? "delivered" : "failed" } : m,
        ),
      }));
    }, 650);
    recordSync({
      entity: "conversation",
      action: "Message sent",
      summary: `${message.channel === "email" ? "Email" : "SMS"} sent to ${customerName(conversation.customerId)}`,
      detail: "POST /conversations/messages · 201",
      recordId: conversation.customerId,
      silent: true,
    });
  }

  /** Simulate an inbound customer reply (GHL → app). */
  function receiveMessage(conversationId: string, body: string, options: { read?: boolean } = {}): void {
    const conversation = ws().conversations.find((c) => c.id === conversationId);
    if (!conversation) return;
    const at = nowIso();
    const message: Message = { id: uid("msg"), direction: "inbound", channel: conversation.channel, body, at };
    patch((w) => ({
      conversations: w.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              lastMessageAt: at,
              unreadCount: options.read ? 0 : c.unreadCount + 1,
              messages: [
                ...c.messages.map((m) =>
                  m.direction === "outbound" && m.status === "delivered" ? { ...m, status: "read" as const } : m,
                ),
                message,
              ],
            }
          : c,
      ),
      customers: touchCustomer(w.customers, conversation.customerId, { at }),
    }));
    recordSync({
      entity: "conversation",
      action: "Message received",
      summary: `Reply from ${customerName(conversation.customerId)}`,
      detail: "WEBHOOK InboundMessage · 200",
      recordId: conversation.customerId,
      direction: "pull",
      silent: true,
    });
  }

  function markConversationRead(conversationId: string): void {
    const conversation = ws().conversations.find((c) => c.id === conversationId);
    if (!conversation || conversation.unreadCount === 0) return;
    touchConversation(conversationId, (c) => ({ ...c, unreadCount: 0 }));
  }

  function toggleConversationStar(conversationId: string): void {
    touchConversation(conversationId, (c) => ({ ...c, starred: !c.starred }));
  }

  /** Open (or create) the conversation thread with a customer. */
  function openConversation(customerId: string, channel: Channel = "sms"): Conversation {
    const existing = ws().conversations.find((c) => c.customerId === customerId);
    if (existing) return existing;
    const conversation: Conversation = {
      id: uid("conv"),
      companyId,
      customerId,
      channel,
      unreadCount: 0,
      lastMessageAt: nowIso(),
      assigneeId: actor(),
      starred: false,
      messages: [],
      ghlConversationId: ghlId(),
    };
    patch((w) => ({ conversations: [conversation, ...w.conversations] }));
    return conversation;
  }

  /* ── automations (GoHighLevel workflows) ── */

  function toggleAutomation(automationId: string): void {
    const automation = ws().automations.find((a) => a.id === automationId);
    if (!automation) return;
    const enabled = !automation.enabled;
    patch((w) => ({
      automations: w.automations.map((a) => (a.id === automationId ? { ...a, enabled } : a)),
    }));
    sync({
      entity: "workflow",
      action: enabled ? "Workflow published" : "Workflow paused",
      summary: `“${automation.name}” ${enabled ? "turned on" : "paused"}`,
      detail: `PUT /workflows/${automation.ghlWorkflowId} · 200`,
      recordId: automationId,
    });
    recordActivity("automation", `${enabled ? "turned on" : "paused"} “${automation.name}”`, paths.app.automation(automationId));
  }

  /* ── sync log ── */

  /** Resolve a two-way sync conflict by keeping the app's value or GoHighLevel's. */
  function resolveConflict(eventId: string, keep: "app" | "ghl"): void {
    patch((w) => ({
      syncEvents: w.syncEvents.map((e) =>
        e.id === eventId && e.conflict
          ? { ...e, status: "success", conflict: { ...e.conflict, resolved: keep } }
          : e,
      ),
    }));
    notify.success(
      "Conflict resolved",
      keep === "app" ? "Kept the app's value and pushed it to GoHighLevel." : "Kept GoHighLevel's value and updated the app.",
    );
  }

  function retrySync(eventId: string): void {
    if (isSuspended()) {
      notify.warning("Workspace suspended", "Queued changes are sent once the account is reactivated.");
      return;
    }
    if (!isConnected()) {
      notify.warning("Still disconnected", "Reconnect GoHighLevel to retry queued changes.");
      return;
    }
    patch((w) => ({
      syncEvents: w.syncEvents.map((e) => (e.id === eventId ? { ...e, status: "retrying", error: undefined } : e)),
    }));
    window.setTimeout(() => {
      patch((w) => ({
        syncEvents: w.syncEvents.map((e) =>
          e.id === eventId ? { ...e, status: "success", durationMs: 640, detail: e.detail.replace(/· \w+$/, "· 200") } : e,
        ),
      }));
      notify.success("Synced to GoHighLevel", "The retried change went through.");
    }, 900);
  }

  /**
   * Send every change queued while GoHighLevel was unreachable (failed "· queued" events) in one go, with one
   * toast — after reconnecting following an outage. Returns how many were sent.
   */
  function retryQueued(): number {
    if (isSuspended()) {
      notify.warning("Workspace suspended", "Queued changes are sent once the account is reactivated.");
      return 0;
    }
    if (!isConnected()) {
      notify.warning("Still disconnected", "Reconnect GoHighLevel to send the queued changes.");
      return 0;
    }
    const queued = new Set(
      ws()
        .syncEvents.filter((e) => e.status === "failed" && e.detail.endsWith("· queued"))
        .map((e) => e.id),
    );
    if (queued.size === 0) return 0;
    patch((w) => ({
      syncEvents: w.syncEvents.map((e) => (queued.has(e.id) ? { ...e, status: "retrying", error: undefined } : e)),
    }));
    const settleMs = 900 + Math.min(queued.size, 40) * 25;
    if (!options.quiet) notify.sync(plural(queued.size, "queued change"), settleMs);
    window.setTimeout(() => {
      patch((w) => ({
        syncEvents: w.syncEvents.map((e) =>
          queued.has(e.id) && e.status === "retrying"
            ? { ...e, status: "success", durationMs: 420 + Math.round(Math.random() * 480), detail: e.detail.replace(/· \w+$/, "· 200") }
            : e,
        ),
      }));
    }, settleMs);
    return queued.size;
  }

  /** Manual "Sync now": pull the latest changes from GoHighLevel. Does nothing but explain itself while disconnected. */
  function syncNow(): void {
    if (isSuspended()) {
      notify.warning("Sync is paused", "This workspace is suspended. Sync resumes once the account is reactivated.");
      return;
    }
    if (!isConnected()) {
      notify.warning("GoHighLevel is not connected", "Connect it in Settings → Integrations to pull the latest changes.");
      return;
    }
    sync({
      entity: "contact",
      action: "Full sync",
      summary: "Pulled the latest contacts, opportunities and appointments",
      detail: "GET /contacts · GET /opportunities/search · GET /calendars/events · 200",
      direction: "pull",
    });
  }

  /* ── notifications ── */

  function markNotificationRead(notificationId: string): void {
    patch((w) => ({
      notifications: w.notifications.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
    }));
  }

  function markAllNotificationsRead(): void {
    patch((w) => ({ notifications: w.notifications.map((n) => (n.read ? n : { ...n, read: true })) }));
  }

  /* ── settings, catalog, team ── */

  function updateSettings(changes: Partial<Omit<WorkspaceSettings, "rolePermissions">>): void {
    patch((w) => ({ settings: { ...w.settings, ...changes } }));
  }

  /**
   * Grant or remove one permission for a role. The office feed gets one "updated the … permissions" line per
   * role and burst: a click that also flips implied permissions (or "Restore defaults") is a single entry.
   */
  function setRolePermission(role: TeamRole, key: PermissionKey, enabled: boolean): void {
    const current = ws().settings.rolePermissions[role];
    if (current.includes(key) === enabled) return;
    patch((w) => {
      const granted = w.settings.rolePermissions[role];
      const next = enabled ? [...new Set([...granted, key])] : granted.filter((k) => k !== key);
      return { settings: { ...w.settings, rolePermissions: { ...w.settings.rolePermissions, [role]: next } } };
    });
    const text = `updated the ${ROLE[role].label} role's permissions`;
    const latest = ws().activity[0];
    const repeated =
      latest !== undefined &&
      latest.text === text &&
      latest.actorId === actor() &&
      Date.now() - Date.parse(latest.at) < PERMISSION_BURST_MS;
    if (!repeated) recordActivity("team", text, paths.app.teamTab("roles"));
  }

  /** Replace this company's calculator configuration for one industry module. Publishing or unpublishing it is news for the office. */
  function setCalculator(moduleId: ModuleId, config: CalculatorConfig): void {
    const before = ws().calculators[moduleId];
    patch((w) => ({ calculators: { ...w.calculators, [moduleId]: config } }));
    if (!before || before.published === config.published) return;
    const name = MODULE_BY_ID[moduleId].name;
    const verb = config.published ? "published" : "unpublished";
    recordActivity("estimate", `${verb} the ${name} price calculator`, paths.app.calculator);
    recordNotification(
      "estimate",
      config.published ? `${name} calculator is live` : `${name} calculator unpublished`,
      config.published
        ? "Customers can price their own job on your estimate page. New requests arrive as leads."
        : "It's off your public estimate page until you publish it again.",
      paths.app.calculator,
    );
  }

  /** Switch one of the module's service categories on/off for this company. */
  function toggleServiceCategory(serviceCategoryId: string): void {
    patch((w) => {
      const off = w.settings.disabledServiceCategoryIds;
      return {
        settings: {
          ...w.settings,
          disabledServiceCategoryIds: off.includes(serviceCategoryId)
            ? off.filter((id) => id !== serviceCategoryId)
            : [...off, serviceCategoryId],
        },
      };
    });
  }

  function upsertPriceBookItem(item: PriceBookItem): void {
    patch((w) => ({
      priceBook: w.priceBook.some((p) => p.id === item.id)
        ? w.priceBook.map((p) => (p.id === item.id ? item : p))
        : [item, ...w.priceBook],
    }));
  }

  function removePriceBookItem(itemId: string): void {
    patch((w) => ({ priceBook: w.priceBook.filter((p) => p.id !== itemId) }));
  }

  function upsertEstimateTemplate(template: EstimateTemplate): void {
    patch((w) => ({
      estimateTemplates: w.estimateTemplates.some((t) => t.id === template.id)
        ? w.estimateTemplates.map((t) => (t.id === template.id ? template : t))
        : [template, ...w.estimateTemplates],
    }));
  }

  function removeEstimateTemplate(templateId: string): void {
    patch((w) => ({ estimateTemplates: w.estimateTemplates.filter((t) => t.id !== templateId) }));
  }

  /**
   * Invite someone to the workspace. Refuses — with a warning toast, returning undefined — once every seat on the
   * company's plan is taken, so no surface can invite past the plan.
   */
  function addMember(input: NewMemberInput): TeamMember | undefined {
    const company = usePlatformStore.getState().companies.find((c) => c.id === companyId);
    if (company && company.seatsUsed >= company.seatLimit) {
      notify.warning(
        "No seats left",
        `All ${plural(company.seatLimit, "seat")} on the ${PLAN_BY_ID[company.plan].name} plan are taken. Change the plan to invite more people.`,
      );
      return undefined;
    }
    const member: TeamMember = {
      id: uid("mem"),
      companyId,
      name: input.name,
      initials: initialsOf(input.name),
      hue: hueOf(input.name),
      role: input.role,
      title: input.title,
      email: input.email,
      phone: input.phone,
      skills: input.skills,
      status: "available",
      joinedAt: nowIso(),
      hourlyRate: input.hourlyRate ?? 32,
      stats: {
        jobsCompleted: 0,
        visitsCompleted: 0,
        revenueMtd: 0,
        rating: 0,
        onTimeRate: 0,
        utilization: 0,
        closeRate: 0,
      },
    };
    patch((w) => ({ team: [...w.team, member] }));
    usePlatformStore.getState().updateCompany(companyId, { seatsUsed: ws().team.length });
    recordActivity("team", `invited ${member.name} as ${member.title}`, paths.app.member(member.id));
    notify.success("Invite sent", `${member.name} will get an email to set up their account.`);
    return member;
  }

  function updateMember(
    memberId: string,
    changes: Partial<Pick<TeamMember, "name" | "role" | "title" | "email" | "phone" | "skills" | "status" | "hourlyRate">>,
  ): void {
    const member = ws().team.find((m) => m.id === memberId);
    if (!member) return;
    patch((w) => ({
      team: w.team.map((m) =>
        m.id === memberId
          ? { ...m, ...changes, initials: changes.name ? initialsOf(changes.name) : m.initials }
          : m,
      ),
    }));
    // Availability is what dispatch watches: put each change in the office feed.
    if (changes.status && changes.status !== member.status) {
      const label = MEMBER_STATUS[changes.status].label.toLowerCase();
      recordActivity(
        "team",
        actor() === memberId ? `is now ${label}` : `marked ${member.name} as ${label}`,
        paths.app.member(memberId),
      );
    }
  }

  return {
    // customers
    addCustomer,
    updateCustomer,
    // leads
    addLead,
    moveLead,
    updateLead,
    // schedule
    addAppointment,
    updateAppointment,
    setAppointmentStatus,
    toggleChecklistItem,
    completeVisit,
    // estimates
    addEstimate,
    updateEstimate,
    setEstimateStatus,
    resendEstimate,
    convertEstimateToJob,
    // jobs
    updateJob,
    setJobStatus,
    toggleJobTask,
    addJobNote,
    addJobPhoto,
    // money
    addExpense,
    updateExpense,
    removeExpense,
    // conversations
    sendMessage,
    receiveMessage,
    markConversationRead,
    toggleConversationStar,
    openConversation,
    // GoHighLevel
    toggleAutomation,
    resolveConflict,
    retrySync,
    retryQueued,
    syncNow,
    // notifications
    markNotificationRead,
    markAllNotificationsRead,
    // settings, catalog, team
    updateSettings,
    setRolePermission,
    toggleServiceCategory,
    upsertPriceBookItem,
    removePriceBookItem,
    upsertEstimateTemplate,
    removeEstimateTemplate,
    setCalculator,
    addMember,
    updateMember,
  };
}

export type WorkspaceActions = ReturnType<typeof createWorkspaceActions>;

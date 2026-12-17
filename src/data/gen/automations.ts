/**
 * The company's GoHighLevel workflows, and the record of them running. Other
 * generator steps call `fire` when something happens that a workflow listens
 * for; that produces the sync-log entry, the feed item and the 30-day run
 * count, so the automations page, the sync log and the inbox all agree.
 *
 * Workflows run inside GoHighLevel, so they only ran while it was connected:
 * never for a company that has not connected it yet (no runs, no last run), and
 * not since the cut for one whose connection dropped (its last run is at or
 * before the last sync, and its 30-day count covers only the days before that).
 */
import { paths } from "@/app/paths";
import type {
  Automation,
  AutomationCategory,
  AutomationStep,
  AutomationTriggerType,
  JobStatus,
  LeadStageId,
} from "@/types";
import { createClock, DAY, HOUR } from "./clock";
import type { GenContext } from "./context";
import { ghlReach } from "./ghl";
import { clamp } from "./rng";

export type AutomationKey =
  | "lead_response"
  | "visit_confirmation"
  | "appointment_reminder"
  | "post_visit"
  | "estimate_delivery"
  | "estimate_nudge"
  | "estimate_accepted"
  | "lead_won"
  | "lead_lost"
  | "job_scheduled"
  | "job_started"
  | "job_on_hold"
  | "job_completed"
  | "invoice_overdue";

interface Spec {
  key: AutomationKey;
  name: string;
  description: string;
  category: AutomationCategory;
  trigger: Automation["trigger"];
  steps: Omit<AutomationStep, "id">[];
  /** Can be switched off in a seeded workspace without leaving a gap in the product story. */
  optional?: boolean;
  /** Days of history the generator produces events for; run counts are scaled up to 30 days. */
  coverage: number;
  /** Whether a run is worth a line in the activity feed (1 = always, 0 = never). */
  feedShare: number;
}

const sms = (label: string, detail: string): Omit<AutomationStep, "id"> => ({ type: "sms", label, detail });
const email = (label: string, detail: string): Omit<AutomationStep, "id"> => ({ type: "email", label, detail });
const wait = (detail: string): Omit<AutomationStep, "id"> => ({ type: "wait", label: `Wait ${detail}`, detail });
const task = (label: string, detail: string): Omit<AutomationStep, "id"> => ({ type: "task", label, detail });
const tag = (detail: string): Omit<AutomationStep, "id"> => ({ type: "tag", label: "Add tag", detail });
const condition = (label: string, detail: string): Omit<AutomationStep, "id"> => ({ type: "condition", label, detail });
const notifyTeam = (label: string, detail: string): Omit<AutomationStep, "id"> => ({ type: "notify_team", label, detail });

const SPECS: Spec[] = [
  {
    key: "lead_response",
    name: "Instant lead response",
    description: "Texts every new lead within a minute and makes sure someone calls.",
    category: "follow_up",
    trigger: { type: "lead_created", label: "When a new lead is created" },
    steps: [
      sms(
        "Send instant text",
        "Hi {{contact.first_name}}, thanks for reaching out to {{location.name}}! We got your request and a team member will call you shortly. Prefer text? Just reply here.",
      ),
      notifyTeam("Alert the sales team", "New lead: {{contact.name}}, {{opportunity.name}}. Call within 5 minutes."),
      wait("10 minutes"),
      condition("If nobody has called or replied", "No call logged and no inbound reply"),
      task("Create call-back task", "Call {{contact.first_name}}: first contact attempt"),
    ],
    coverage: 30,
    feedShare: 0.34,
  },
  {
    key: "visit_confirmation",
    name: "Visit confirmation",
    description: "Confirms every booked appointment by text and email.",
    category: "notification",
    trigger: { type: "appointment_booked", label: "When an appointment is booked" },
    steps: [
      sms(
        "Send confirmation text",
        "You're booked, {{contact.first_name}}! {{user.first_name}} from {{location.name}} will see you {{appointment.start_date}} at {{appointment.start_time}}. Reply C to confirm or R to reschedule.",
      ),
      email("Send confirmation email", "Subject: Your visit with {{location.name}} is confirmed. What to expect and how to prepare."),
      tag("visit-booked"),
    ],
    coverage: 14,
    feedShare: 0,
  },
  {
    key: "appointment_reminder",
    name: "Appointment reminders",
    description: "A reminder the day before and a heads-up when the technician is on the way.",
    category: "reminder",
    trigger: { type: "appointment_reminder", label: "24 hours and 2 hours before an appointment" },
    steps: [
      sms(
        "Day-before reminder",
        "Reminder: {{location.name}} will be at your home tomorrow at {{appointment.start_time}}. Reply C to confirm or call {{location.phone}} to reschedule.",
      ),
      wait("until 2 hours before the appointment"),
      sms("On-the-way text", "{{user.first_name}} from {{location.name}} is on the way and should arrive around {{appointment.start_time}}. See you soon!"),
    ],
    coverage: 14,
    feedShare: 0,
  },
  {
    key: "post_visit",
    name: "Post-visit thank-you",
    description: "Thanks the customer after a site visit and puts the estimate on someone's list.",
    category: "follow_up",
    trigger: { type: "site_visit_completed", label: "When a site visit is completed" },
    steps: [
      sms(
        "Send thank-you text",
        "Thanks for having us out today, {{contact.first_name}}! We're putting your estimate together and you'll have it within one business day.",
      ),
      task("Create estimate task", "Send the estimate to {{contact.name}} within 24 hours"),
      notifyTeam("Tell the office", "Visit completed for {{contact.name}}. Notes and photos are on the contact."),
    ],
    coverage: 14,
    feedShare: 0.5,
  },
  {
    key: "estimate_delivery",
    name: "Estimate delivery",
    description: "Sends the estimate link by email and text the moment it is marked sent.",
    category: "notification",
    trigger: { type: "estimate_sent", label: "When an estimate is sent" },
    steps: [
      email("Email the estimate", "Subject: Your estimate from {{location.name}}. View it, ask questions or approve online: {{custom_values.estimate_link}}"),
      sms(
        "Text the link",
        "Hi {{contact.first_name}}, your estimate from {{location.name}} is ready: {{custom_values.estimate_link}}. Questions? Just reply to this text.",
      ),
      tag("estimate-sent"),
    ],
    coverage: 30,
    feedShare: 0,
  },
  {
    key: "estimate_nudge",
    name: "Unopened estimate nudge",
    description: "Checks in when an estimate has not been opened after two days.",
    category: "follow_up",
    trigger: { type: "estimate_not_viewed", label: "48 hours after an estimate is sent and still unopened" },
    steps: [
      condition("Only if still unopened", "Estimate has not been viewed"),
      sms(
        "Send a nudge",
        "Hi {{contact.first_name}}, just making sure your estimate came through: {{custom_values.estimate_link}}. Happy to walk you through it. When is a good time for a quick call?",
      ),
      task("Create follow-up task", "Call {{contact.first_name}} about the unopened estimate"),
    ],
    optional: true,
    coverage: 30,
    feedShare: 0.5,
  },
  {
    key: "estimate_accepted",
    name: "Estimate accepted kickoff",
    description: "Thanks the customer, alerts the team and starts the deposit and scheduling steps.",
    category: "notification",
    trigger: { type: "estimate_accepted", label: "When an estimate is accepted" },
    steps: [
      sms(
        "Thank the customer",
        "Great news, {{contact.first_name}}. We received your approval! {{user.first_name}} will call today to lock in your start date.",
      ),
      notifyTeam("Alert the team", "{{contact.name}} accepted {{opportunity.name}} ({{opportunity.monetary_value}}). Collect the deposit and schedule the job."),
      tag("customer"),
      task("Create scheduling task", "Collect the 50% deposit and schedule the job"),
    ],
    coverage: 30,
    feedShare: 1,
  },
  {
    key: "lead_won",
    name: "New customer welcome",
    description: "Welcome email with what happens next once a deal is won.",
    category: "notification",
    trigger: { type: "lead_stage_changed", label: "When a lead moves to Won", stage: "won" },
    steps: [
      email("Send welcome email", "Subject: Welcome to {{location.name}}. Here is what happens next: deposit, scheduling and your project contact."),
      tag("won"),
    ],
    optional: true,
    coverage: 30,
    feedShare: 0.5,
  },
  {
    key: "lead_lost",
    name: "Lost lead win-back",
    description: "A friendly check-in 30 days after a lead is marked lost.",
    category: "follow_up",
    trigger: { type: "lead_stage_changed", label: "When a lead moves to Lost", stage: "lost" },
    steps: [
      wait("30 days"),
      sms(
        "Send win-back text",
        "Hi {{contact.first_name}}, it's {{user.first_name}} from {{location.name}}. If your project is still on your list, we'd love another shot at it, and we have a few openings this month.",
      ),
      tag("win-back"),
    ],
    optional: true,
    coverage: 30,
    feedShare: 1,
  },
  {
    key: "job_scheduled",
    name: "Job scheduled: what to expect",
    description: "Tells the customer when the crew arrives and how to get ready.",
    category: "notification",
    trigger: { type: "job_scheduled", label: "When a job is scheduled" },
    steps: [
      sms(
        "Send the schedule",
        "You're on the schedule, {{contact.first_name}}! Your {{location.name}} crew arrives {{appointment.start_date}} around {{appointment.start_time}}. We'll text when they're on the way.",
      ),
      email("Send prep checklist", "Subject: Getting ready for your project. How to prepare the work area, parking and pets."),
    ],
    coverage: 30,
    feedShare: 0.5,
  },
  {
    key: "job_started",
    name: "Crew on site update",
    description: "Lets the customer know work has started and who is leading it.",
    category: "notification",
    trigger: { type: "job_status_changed", label: "When a job moves to In progress", jobStatus: "in_progress" },
    steps: [
      sms(
        "Send start-of-work text",
        "Good morning {{contact.first_name}}, your {{location.name}} crew has started work today. {{user.first_name}} is your lead on site. Reply here with any questions.",
      ),
      tag("job-in-progress"),
    ],
    optional: true,
    coverage: 30,
    feedShare: 0.5,
  },
  {
    key: "job_on_hold",
    name: "Job on hold alert",
    description: "Makes sure a paused job gets an owner and the customer gets a call.",
    category: "internal",
    trigger: { type: "job_status_changed", label: "When a job is put on hold", jobStatus: "on_hold" },
    steps: [
      notifyTeam("Alert the office", "{{opportunity.name}} for {{contact.name}} was put on hold. Check the job notes and update the customer today."),
      task("Create customer call task", "Call {{contact.first_name}} with a revised timeline"),
    ],
    coverage: 30,
    feedShare: 1,
  },
  {
    key: "job_completed",
    name: "Review request",
    description: "Asks for a review two hours after a job is completed, with one reminder.",
    category: "review",
    trigger: { type: "job_completed", label: "When a job is completed" },
    steps: [
      wait("2 hours"),
      sms(
        "Ask for a review",
        "Thanks for choosing {{location.name}}, {{contact.first_name}}! If {{user.first_name}} and the crew took good care of you, would you leave us a quick review? {{custom_values.review_link}}",
      ),
      wait("3 days"),
      condition("If no review yet", "Review link has not been clicked"),
      email("Send a reminder", "Subject: How did we do? It takes 30 seconds and means a lot to our crew."),
    ],
    coverage: 30,
    feedShare: 1,
  },
  {
    key: "invoice_overdue",
    name: "Overdue invoice reminders",
    description: "Polite payment reminders once an invoice is a week past due.",
    category: "reminder",
    trigger: { type: "invoice_overdue", label: "When an invoice is 7 days past due" },
    steps: [
      email("Email a reminder", "Subject: Friendly reminder, your invoice is past due. Pay online: {{custom_values.payment_link}}"),
      wait("5 days"),
      sms(
        "Text a reminder",
        "Hi {{contact.first_name}}, a quick reminder that your balance of {{invoice.amount_due}} with {{location.name}} is past due. You can pay here: {{custom_values.payment_link}}",
      ),
      task("Create collection task", "Call {{contact.first_name}} about the overdue balance"),
    ],
    optional: true,
    coverage: 30,
    feedShare: 1,
  },
];

/**
 * The whole business's counts over the last 30 days, as the dashboard's period engine reads them from the analytics
 * (see `thirtyDayVolumes` in analytics.ts). The records are only its recent working set.
 */
export interface BusinessVolumes {
  leads: number;
  siteVisits: number;
  estimatesSent: number;
  estimatesAccepted: number;
  jobsCompleted: number;
}

/** What the business does that each workflow's trigger counts: its runs follow that count, not the records'. */
type Family = keyof BusinessVolumes | "appointments";

const FAMILY: Record<AutomationKey, Family> = {
  lead_response: "leads",
  lead_lost: "leads",
  post_visit: "siteVisits",
  estimate_delivery: "estimatesSent",
  estimate_nudge: "estimatesSent",
  estimate_accepted: "estimatesAccepted",
  lead_won: "estimatesAccepted",
  // Site visits and the jobs' crew days are what gets booked and reminded.
  visit_confirmation: "appointments",
  appointment_reminder: "appointments",
  job_scheduled: "jobsCompleted",
  job_started: "jobsCompleted",
  job_on_hold: "jobsCompleted",
  job_completed: "jobsCompleted",
  invoice_overdue: "jobsCompleted",
};

/** The workflow that fires once per thing its family counts (none of them can be switched off in a seeded workspace). */
const DIRECT: Record<Family, AutomationKey> = {
  leads: "lead_response",
  siteVisits: "post_visit",
  estimatesSent: "estimate_delivery",
  estimatesAccepted: "estimate_accepted",
  jobsCompleted: "job_completed",
  appointments: "visit_confirmation",
};

/**
 * What the family's other workflows are a share of, where it is not the direct one. The records hold many jobs still
 * under way, so in them completions run well behind bookings: a started, paused or overdue job is a share of the jobs
 * booked (in steady business, as many as are completed).
 */
const BASE: Partial<Record<Family, AutomationKey>> = { jobsCompleted: "job_scheduled" };

export interface AutomationBook {
  list: Automation[];
  /** The automation, when it is switched on. */
  active: (key: AutomationKey) => Automation | undefined;
  /**
   * The text of one of a workflow's SMS steps with its merge fields filled in —
   * exactly what the customer received. Nothing when the workflow is off.
   * @param which 0 for the first SMS step, 1 for the second
   */
  text: (key: AutomationKey, fields: Record<string, string>, which?: number) => string | undefined;
  /** Something happened that workflows listen for. */
  fire: (type: AutomationTriggerType, atMs: number, who: string, match?: { stage?: LeadStageId; jobStatus?: JobStatus }) => void;
  /**
   * The inbox shows a text this workflow sent at `atMs`. Once the connection has dropped, its last run is then no
   * earlier: the frozen inbox and the workflow list tell the same story about the days before the cut.
   */
  sent: (key: AutomationKey, atMs: number) => void;
  /**
   * Work out 30-day run counts and last runs. Call after every other step has fired its events. With the business's
   * volumes, each family of workflows runs at the business's pace — its direct workflow at the period engine's count —
   * in the proportions the records trigger them; without, at the records' own pace.
   */
  finish: (volumes?: BusinessVolumes) => Automation[];
}

/** Fill `{{merge.fields}}` in a workflow message. Unknown fields are left as they are. */
function fill(template: string, fields: Record<string, string>): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (whole, name: string) => fields[name] ?? whole);
}

/** The company's workflows. Two of the optional ones are switched off. */
export function createAutomations(ctx: GenContext): AutomationBook {
  const rng = ctx.rng("automations");
  const off = new Set(rng.sample(SPECS.filter((spec) => spec.optional), 2).map((spec) => spec.key));
  const runs = new Map<AutomationKey, number>();
  const lastRun = new Map<AutomationKey, number>();
  /** Everything that would have started a workflow this month, run or not: the company's usual pace. */
  const triggered = new Map<AutomationKey, number>();
  const monthAgo = ctx.clock.nowMs - 30 * DAY;
  const reach = ghlReach(ctx.company, ctx.clock.nowMs);
  const neverConnected = reach.until === Number.NEGATIVE_INFINITY;

  /** Decided up front, so nothing about a workflow's standing depends on how many events fire later. */
  interface Standing {
    /** Runs this month for a workflow nothing has triggered (or, when off, from before it was switched off). */
    quietRuns: number;
    /** How long ago it last ran when nothing in the generated history triggered it, in active minutes. */
    quietSince: number;
    /** Days since a switched-off workflow was paused. */
    offDays: number;
  }
  const byKey = new Map<AutomationKey, { spec: Spec; automation: Automation; standing: Standing }>();
  const list = SPECS.map((spec, index): Automation => {
    const ghlWorkflowId = rng.uuid();
    const successRate = Math.round(rng.float(0.94, 1) * 1000) / 1000;
    const automation: Automation = {
      id: `auto_${ctx.tag}_${String(index + 1).padStart(2, "0")}`,
      companyId: ctx.company.id,
      name: spec.name,
      description: spec.description,
      category: spec.category,
      trigger: { ...spec.trigger },
      steps: spec.steps.map((step, stepIndex) => ({ ...step, id: `step_${stepIndex + 1}` })),
      enabled: !off.has(spec.key),
      ghlWorkflowId,
      // The workflow carries the same name in GoHighLevel, so the inbox, the sync log and this list all say the same thing.
      ghlWorkflowName: spec.name,
      runs30d: 0,
      // A workflow that has never run has nothing to have failed at (as in a new company's workspace).
      successRate: neverConnected ? 1 : successRate,
    };
    byKey.set(spec.key, { spec, automation, standing: { quietRuns: rng.int(2, 5), quietSince: rng.int(600, 4000), offDays: rng.int(8, 20) } });
    return automation;
  });
  // Which runs show up in the activity feed is its own stream: the feed is recent by nature and may differ from hour to hour.
  const feed = ctx.rng("automations/feed");

  const active = (key: AutomationKey): Automation | undefined => {
    const entry = byKey.get(key);
    return entry && entry.automation.enabled ? entry.automation : undefined;
  };

  return {
    list,
    active,
    text: (key, fields, which = 0) => {
      const automation = active(key);
      const step = automation?.steps.filter((s) => s.type === "sms")[which];
      if (!step) return undefined;
      return fill(step.detail, { "location.name": ctx.company.name, "location.phone": ctx.company.phone, ...fields });
    },
    fire: (type, atMs, who, match = {}) => {
      if (atMs > ctx.clock.nowMs) return;
      for (const [key, { spec, automation }] of byKey) {
        if (!automation.enabled || automation.trigger.type !== type) continue;
        if (automation.trigger.stage !== undefined && automation.trigger.stage !== match.stage) continue;
        if (automation.trigger.jobStatus !== undefined && automation.trigger.jobStatus !== match.jobStatus) continue;
        if (atMs >= monthAgo) triggered.set(key, (triggered.get(key) ?? 0) + 1);
        // GoHighLevel was not there to run it: no run, no log entry, nothing in the feed.
        if (atMs > reach.until) continue;
        if (atMs >= monthAgo) runs.set(key, (runs.get(key) ?? 0) + 1);
        if (atMs > (lastRun.get(key) ?? 0)) lastRun.set(key, atMs);
        ctx.record({
          at: atMs,
          sync: {
            direction: "push",
            entity: "workflow",
            action: "Workflow triggered",
            summary: `“${automation.ghlWorkflowName}” started for ${who}`,
            detail: `POST /contacts/:id/workflow/${automation.ghlWorkflowId} · 200`,
            recordId: automation.id,
          },
          activity: feed.chance(spec.feedShare)
            ? { kind: "automation", text: `Workflow “${automation.ghlWorkflowName}” started for ${who}`, href: paths.app.automations }
            : undefined,
        });
      }
    },
    sent: (key, atMs) => {
      if (reach.cut === undefined || atMs > reach.cut || !active(key)) return;
      if (atMs > (lastRun.get(key) ?? 0)) lastRun.set(key, atMs);
    },
    finish: (volumes) => {
      // Never connected: switched on or off as configured, but not one of them has run.
      if (neverConnected) return list;
      const { cut } = reach;
      // The records are the business's recent working set: a workflow's own count of them, scaled to 30 days, is the
      // records' pace. Each family runs at the business's pace instead — its direct workflow at the engine's count (Review
      // request = jobs completed) — and the family's other workflows in the proportion the records trigger them, never
      // more than once per thing the family counts.
      const engine: Record<Family, number> | undefined = volumes && { ...volumes, appointments: volumes.siteVisits + volumes.jobsCompleted };
      const recordPace = (key: AutomationKey): number => {
        const entry = byKey.get(key);
        return entry ? ((triggered.get(key) ?? 0) * 30) / entry.spec.coverage : 0;
      };
      /** A workflow's 30-day runs at the business's pace, from its pace in the records. */
      const atScale = (key: AutomationKey, pace: number): number => {
        const family = FAMILY[key];
        const direct = DIRECT[family];
        const basePace = recordPace(key === direct ? direct : (BASE[family] ?? direct));
        if (!engine || basePace <= 0) return pace;
        return Math.min(engine[family], (pace * engine[family]) / basePace);
      };
      // Once the connection dropped, workflows ran only in the part of the month before the cut, at the company's usual pace.
      const before = cut === undefined ? undefined : { clock: createClock(new Date(cut)), share: clamp((cut - monthAgo) / (30 * DAY), 0, 1) };
      for (const [key, { spec, automation, standing }] of byKey) {
        // Switched off one to three weeks ago: a short tail of runs from before that.
        const offAt = automation.enabled ? undefined : ctx.clock.settle(ctx.clock.nowMs - standing.offDays * DAY - (standing.quietSince % 40) * HOUR);
        if (!before) {
          if (offAt !== undefined) {
            automation.runs30d = standing.quietRuns;
            automation.lastRunAt = ctx.clock.iso(offAt);
          } else {
            // Every live workflow has run at least a few times this month.
            automation.runs30d = Math.max(Math.round(atScale(key, ((runs.get(key) ?? 0) * 30) / spec.coverage)), standing.quietRuns);
            automation.lastRunAt = ctx.clock.iso(lastRun.get(key) ?? ctx.clock.activeAgo(standing.quietSince));
          }
          continue;
        }
        // Disconnected: the last run is at or before the last sync, and the month's count covers only the days before it.
        // (`fire` stops counting at the cut, so a recorded last run is already before it.)
        const quietLast = lastRun.get(key) ?? before.clock.activeAgo(standing.quietSince);
        const last = offAt === undefined ? quietLast : Math.min(offAt, quietLast);
        const pace = offAt === undefined ? Math.max(atScale(key, recordPace(key)), standing.quietRuns) : standing.quietRuns;
        automation.runs30d = last >= monthAgo ? Math.round(pace * (offAt === undefined ? before.share : 1)) : 0;
        automation.lastRunAt = ctx.clock.iso(last);
      }
      return list;
    },
  };
}

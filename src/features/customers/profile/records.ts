/**
 * One customer's slice of the workspace, and the history composed from it.
 * Pure: the profile memoises these against the store.
 */
import { paths } from "@/app/paths";
import type { ActivityFeedItem } from "@/components/shared/activity-feed";
import { APPOINTMENT_TYPE, LEAD_SOURCE } from "@/data/labels";
import { STAGE_BY_ID } from "@/data/pipeline";
import { estimateTotals } from "@/lib/estimate";
import { money, plural } from "@/lib/format";
import type {
  Appointment,
  AppointmentStatus,
  Channel,
  Conversation,
  Customer,
  Estimate,
  Job,
  Lead,
  Message,
  WorkspaceData,
} from "@/types";
import { callName } from "../selectors";

/** Sort comparator for ISO timestamps: later first. */
export function newestFirst(a: string, b: string): number {
  return Date.parse(b) - Date.parse(a);
}

export interface CustomerRecords {
  /** Newest first. */
  leads: Lead[];
  /** Newest first. */
  estimates: Estimate[];
  /** Latest start first. */
  jobs: Job[];
  /** Still to come or happening now, soonest first. */
  upcoming: Appointment[];
  /** Done, missed or called off, most recent first. */
  past: Appointment[];
  conversation: Conversation | undefined;
}

const CLOSED_APPOINTMENT: ReadonlySet<AppointmentStatus> = new Set<AppointmentStatus>(["completed", "cancelled", "no_show"]);

export function isUpcoming(appointment: Appointment, now: number): boolean {
  return Date.parse(appointment.end) > now && !CLOSED_APPOINTMENT.has(appointment.status);
}

export type RecordSource = Pick<WorkspaceData, "leads" | "estimates" | "jobs" | "appointments" | "conversations">;

export function customerRecords(ws: RecordSource, customerId: string, now: number): CustomerRecords {
  const mine = <T extends { customerId: string }>(list: T[]): T[] => list.filter((item) => item.customerId === customerId);
  const appointments = mine(ws.appointments);
  return {
    leads: mine(ws.leads).sort((a, b) => newestFirst(a.createdAt, b.createdAt)),
    estimates: mine(ws.estimates).sort((a, b) => newestFirst(a.createdAt, b.createdAt)),
    jobs: mine(ws.jobs).sort((a, b) => newestFirst(a.scheduledStart, b.scheduledStart)),
    upcoming: appointments
      .filter((appointment) => isUpcoming(appointment, now))
      .sort((a, b) => newestFirst(b.start, a.start)),
    past: appointments
      .filter((appointment) => !isUpcoming(appointment, now))
      .sort((a, b) => newestFirst(a.start, b.start)),
    // One thread per contact, as in GoHighLevel; the most recent wins should there ever be two.
    conversation: mine(ws.conversations).sort((a, b) => newestFirst(a.lastMessageAt, b.lastMessageAt))[0],
  };
}

export function estimateTotal(estimate: Estimate): number {
  return estimateTotals(estimate).total;
}

/* ── History ───────────────────────────────────────────────────────────── */

type Person = NonNullable<ActivityFeedItem["actor"]>;
type MemberLookup = (id: string | undefined) => Person | undefined;

const SNIPPET_LENGTH = 80;

function snippet(body: string): string {
  const text = body.replace(/\s+/g, " ").trim();
  return text.length > SNIPPET_LENGTH ? `${text.slice(0, SNIPPET_LENGTH - 1).trimEnd()}…` : text;
}

/** A record number that never breaks at its hyphen ("JOB-2009"), joined with invisible word joiners. */
function ref(number: string): string {
  return number.replace(/-/g, "\u2060-\u2060");
}

const CHANNEL_VERB: Record<Channel, string> = { sms: "texted", email: "emailed", call: "called" };
const CHANNEL_NOUN: Record<Channel, string> = { sms: "a text", email: "an email", call: "a call" };

const dayKey = (iso: string): string => new Date(iso).toDateString();

/** One line per day of messages, told from the day's last message. */
function messageItems(
  customer: Customer,
  conversation: Conversation,
  member: MemberLookup,
  now: number,
): ActivityFeedItem[] {
  const days = new Map<string, Message[]>();
  for (const message of conversation.messages) {
    if (Date.parse(message.at) > now) continue;
    const key = dayKey(message.at);
    days.set(key, [...(days.get(key) ?? []), message]);
  }
  const first = callName(customer);
  const href = paths.app.inboxFor(customer.id);
  return [...days.values()].map((messages): ActivityFeedItem => {
    const last = messages[messages.length - 1];
    const more = messages.length > 1 ? ` · ${plural(messages.length, "message")} that day` : "";
    const quote = `“${snippet(last.body)}”`;
    const base = { id: `message-${last.id}`, at: last.at, kind: "message" as const, href };
    if (last.direction === "inbound") {
      return { ...base, text: `${first} ${CHANNEL_VERB[last.channel]}: ${quote}${more}` };
    }
    if (last.automated) {
      const workflow = last.workflowName ? `Workflow “${last.workflowName}”` : "A GoHighLevel workflow";
      return { ...base, text: `${workflow} sent ${CHANNEL_NOUN[last.channel]}: ${quote}${more}` };
    }
    const actor = member(last.authorId);
    return actor
      ? { ...base, actor, text: `${CHANNEL_VERB[last.channel]} ${first}: ${quote}${more}` }
      : { ...base, text: `The office ${CHANNEL_VERB[last.channel]} ${first}: ${quote}${more}` };
  });
}

/**
 * Everything that happened with a customer, newest first: when they became a
 * contact, their leads and stage moves, estimates sent / viewed / decided,
 * visits, jobs started and finished, and their messages by day. Upcoming
 * visits are left to "Up next", and a job's crew days to the job itself.
 */
export function customerTimeline(
  customer: Customer,
  records: CustomerRecords,
  member: MemberLookup,
  now: number,
): ActivityFeedItem[] {
  const items: ActivityFeedItem[] = [];
  const first = callName(customer);
  const past = (at: string | undefined): at is string => at !== undefined && Date.parse(at) <= now;

  items.push({
    id: `customer-${customer.id}`,
    at: customer.createdAt,
    kind: "lead",
    text: `Added as a contact · ${LEAD_SOURCE[customer.source]}`,
  });

  for (const lead of records.leads) {
    const href = paths.app.lead(lead.id);
    if (past(lead.createdAt)) {
      items.push({
        id: `lead-${lead.id}`,
        at: lead.createdAt,
        kind: "lead",
        href,
        text: `New lead: ${lead.title} · ${money(lead.value)}`,
      });
    }
    const moved =
      lead.stage !== "new" && Date.parse(lead.stageEnteredAt) > Date.parse(lead.createdAt) && past(lead.stageEnteredAt);
    if (!moved) continue;
    const base = { id: `lead-${lead.id}-${lead.stage}`, at: lead.stageEnteredAt, kind: "lead" as const, href };
    if (lead.stage === "won") items.push({ ...base, text: `Lead won: ${lead.title}` });
    else if (lead.stage === "lost") {
      items.push({ ...base, text: `Lead lost: ${lead.title}${lead.lostReason ? ` — ${lead.lostReason}` : ""}` });
    } else {
      const actor = member(lead.ownerId);
      const stage = STAGE_BY_ID[lead.stage].name;
      items.push(
        actor
          ? { ...base, actor, text: `moved ${lead.title} to ${stage}` }
          : { ...base, text: `${lead.title} moved to ${stage}` },
      );
    }
  }

  for (const estimate of records.estimates) {
    const href = paths.app.estimate(estimate.id);
    const total = money(estimateTotal(estimate));
    const author = member(estimate.createdById);
    if (estimate.status === "draft" && past(estimate.createdAt)) {
      const base = { id: `estimate-${estimate.id}-draft`, at: estimate.createdAt, kind: "estimate" as const, href };
      items.push(
        author
          ? { ...base, actor: author, text: `started a draft estimate, ${ref(estimate.number)}` }
          : { ...base, text: `Draft estimate ${ref(estimate.number)} started` },
      );
    }
    if (past(estimate.sentAt)) {
      const base = { id: `estimate-${estimate.id}-sent`, at: estimate.sentAt, kind: "estimate" as const, href };
      if (estimate.origin === "calculator") {
        items.push({ ...base, text: `${first} priced “${estimate.title}” in the price calculator · ${total}` });
      } else {
        items.push(
          author
            ? { ...base, actor: author, text: `sent ${ref(estimate.number)} · ${total}` }
            : { ...base, text: `${ref(estimate.number)} sent · ${total}` },
        );
      }
    }
    if (past(estimate.viewedAt)) {
      items.push({
        id: `estimate-${estimate.id}-viewed`,
        at: estimate.viewedAt,
        kind: "estimate",
        href,
        text: `${first} viewed ${ref(estimate.number)}`,
      });
    }
    if (past(estimate.decidedAt) && (estimate.status === "accepted" || estimate.status === "declined")) {
      items.push({
        id: `estimate-${estimate.id}-decided`,
        at: estimate.decidedAt,
        kind: "estimate",
        href,
        text:
          estimate.status === "accepted"
            ? `${first} accepted ${ref(estimate.number)} · ${total}`
            : `${first} declined ${ref(estimate.number)}`,
      });
    }
    if (estimate.status === "expired" && past(estimate.validUntil)) {
      items.push({
        id: `estimate-${estimate.id}-expired`,
        at: estimate.validUntil,
        kind: "estimate",
        href,
        text: `${ref(estimate.number)} expired without an answer`,
      });
    }
  }

  for (const appointment of records.past) {
    if (appointment.type === "job" || !past(appointment.start)) continue;
    const href = paths.app.appointment(appointment.id);
    const type = APPOINTMENT_TYPE[appointment.type].label;
    const tech = member(appointment.assigneeIds[0]);
    const base = { id: `appointment-${appointment.id}`, kind: "appointment" as const, href };
    switch (appointment.status) {
      case "completed": {
        const at = appointment.outcome?.completedAt ?? appointment.end;
        items.push(
          tech
            ? { ...base, at, actor: tech, text: `completed the ${type.toLowerCase()}: ${appointment.title}` }
            : { ...base, at, text: `${type} completed: ${appointment.title}` },
        );
        break;
      }
      case "cancelled":
        items.push({ ...base, at: appointment.start, text: `${type} cancelled: ${appointment.title}` });
        break;
      case "no_show":
        items.push({ ...base, at: appointment.start, text: `${first} missed the ${type.toLowerCase()}: ${appointment.title}` });
        break;
      default:
        items.push({ ...base, at: appointment.start, text: `${type}: ${appointment.title}` });
    }
  }

  for (const job of records.jobs) {
    const href = paths.app.job(job.id);
    const lead = member(job.leadTechId);
    const started = job.status !== "scheduled" && job.status !== "cancelled" && past(job.scheduledStart);
    if (started) {
      const base = { id: `job-${job.id}-start`, at: job.scheduledStart, kind: "job" as const, href };
      items.push(
        lead
          ? { ...base, actor: lead, text: `started ${ref(job.number)}: ${job.title}` }
          : { ...base, text: `${ref(job.number)} started: ${job.title}` },
      );
    }
    if (past(job.completedAt)) {
      const base = { id: `job-${job.id}-done`, at: job.completedAt, kind: "job" as const, href };
      items.push(
        lead
          ? { ...base, actor: lead, text: `completed ${ref(job.number)}: ${job.title}` }
          : { ...base, text: `${ref(job.number)} completed: ${job.title}` },
      );
    }
  }

  if (records.conversation) items.push(...messageItems(customer, records.conversation, member, now));

  return items.sort((a, b) => newestFirst(a.at, b.at));
}

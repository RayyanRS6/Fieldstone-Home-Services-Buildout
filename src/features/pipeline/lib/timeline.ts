/**
 * A lead's story for its sheet, newest first: when and how it came in, the
 * moves recorded in the workspace activity, its estimate's milestones, its
 * visits and the conversations and automations around the customer.
 */
import { paths } from "@/app/paths";
import type { ActivityFeedItem } from "@/components/shared/activity-feed";
import { APPOINTMENT_TYPE, LEAD_SOURCE } from "@/data/labels";
import { STAGE_BY_ID } from "@/data/pipeline";
import { dateTime } from "@/lib/format";
import type { ActivityItem, Appointment, Estimate, Lead, TeamMember } from "@/types";

export interface TimelineInput {
  lead: Lead;
  customerName: string;
  activity: readonly ActivityItem[];
  appointments: readonly Appointment[];
  estimate: Estimate | undefined;
  member: (memberId: string | undefined) => TeamMember | undefined;
  now: number;
}

/** Activity kinds that tell this lead's story when they name its customer. */
const CUSTOMER_KINDS = new Set(["message", "automation"]);

function estimateEvents(estimate: Estimate): ActivityFeedItem[] {
  const href = paths.app.estimate(estimate.id);
  const events: ActivityFeedItem[] = [
    {
      id: `${estimate.id}-created`,
      at: estimate.createdAt,
      kind: "estimate",
      text:
        estimate.origin === "calculator"
          ? `Estimate ${estimate.number} built in the price calculator`
          : `Estimate ${estimate.number} drafted`,
      href,
    },
  ];
  if (estimate.sentAt && estimate.origin === "manual") {
    events.push({ id: `${estimate.id}-sent`, at: estimate.sentAt, kind: "estimate", text: `Estimate ${estimate.number} sent`, href });
  }
  if (estimate.viewedAt) {
    events.push({
      id: `${estimate.id}-viewed`,
      at: estimate.viewedAt,
      kind: "estimate",
      text: `Customer opened estimate ${estimate.number}`,
      href,
    });
  }
  if (estimate.decidedAt && (estimate.status === "accepted" || estimate.status === "declined")) {
    events.push({
      id: `${estimate.id}-decided`,
      at: estimate.decidedAt,
      kind: "estimate",
      text: `Estimate ${estimate.number} ${estimate.status === "accepted" ? "accepted" : "declined"}`,
      href,
    });
  }
  return events;
}

function visitEvent(appointment: Appointment, now: number): ActivityFeedItem {
  const type = APPOINTMENT_TYPE[appointment.type].label;
  const href = paths.app.appointment(appointment.id);
  const base = { id: appointment.id, kind: "appointment" as const, href };
  if (appointment.status === "completed") {
    const summary = appointment.outcome?.summary;
    return { ...base, at: appointment.outcome?.completedAt ?? appointment.end, text: summary ? `${type} completed — ${summary}` : `${type} completed` };
  }
  if (appointment.status === "cancelled" || appointment.status === "no_show") {
    return { ...base, at: appointment.start, text: `${type} ${appointment.status === "cancelled" ? "cancelled" : "missed — no show"}` };
  }
  const upcoming = Date.parse(appointment.start) > now;
  // A visit still ahead sits where it was booked (not "in 10h" at the top of the history).
  return upcoming
    ? { ...base, at: appointment.bookedAt ?? appointment.start, text: `${type} booked for ${dateTime(appointment.start)}` }
    : { ...base, at: appointment.start, text: `${type} on ${dateTime(appointment.start)}` };
}

export function buildLeadTimeline({ lead, customerName, activity, appointments, estimate, member, now }: TimelineInput): ActivityFeedItem[] {
  const leadPath = paths.app.lead(lead.id);
  const items: ActivityFeedItem[] = [
    {
      id: `${lead.id}-created`,
      at: lead.createdAt,
      kind: "lead",
      text:
        lead.source === "calculator"
          ? `${customerName} built “${lead.title}” in the price calculator`
          : `Lead came in · ${LEAD_SOURCE[lead.source]}`,
    },
  ];

  const recordedMoves: string[] = [];
  for (const item of activity) {
    const aboutLead = item.href === leadPath;
    const aboutCustomer = CUSTOMER_KINDS.has(item.kind) && item.text.includes(customerName);
    if (!aboutLead && !aboutCustomer) continue;
    // The "New lead" entry repeats the first row.
    if (aboutLead && item.text.startsWith("New lead")) continue;
    if (aboutLead) recordedMoves.push(item.text);
    items.push({
      id: item.id,
      at: item.at,
      kind: item.kind,
      text: item.text,
      actor: member(item.actorId),
      href: aboutLead ? undefined : item.href,
    });
  }

  const stageName = STAGE_BY_ID[lead.stage].name;
  const movedHere = recordedMoves.some((text) => text.endsWith(`to ${stageName}`));
  if (lead.stage !== "new" && !movedHere && lead.stageEnteredAt !== lead.createdAt) {
    items.push({
      id: `${lead.id}-stage`,
      at: lead.stageEnteredAt,
      kind: "lead",
      text: lead.stage === "lost" && lead.lostReason ? `Marked lost — ${lead.lostReason}` : `Moved to ${stageName}`,
    });
  }

  if (estimate) items.push(...estimateEvents(estimate));
  for (const appointment of appointments) items.push(visitEvent(appointment, now));

  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

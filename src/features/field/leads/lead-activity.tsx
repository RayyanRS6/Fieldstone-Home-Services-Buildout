import { type ReactElement, useMemo } from "react";
import { paths } from "@/app/paths";
import { ActivityFeed, type ActivityFeedItem } from "@/components/shared/activity-feed";
import { FieldSection } from "@/components/shell/field-screen";
import { APPOINTMENT_TYPE, LEAD_SOURCE } from "@/data/labels";
import { STAGE_BY_ID } from "@/data/pipeline";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { Appointment, Customer, Lead } from "@/types";

/** How many events show — the full history lives in the office. */
const LIMIT = 6;

/** Two events this close together are the same moment: the store logs a change as it makes it. */
const SAME_MOMENT = 2 * 60_000;

/**
 * The lead's own milestones — when it came in, when it reached its stage, the
 * visits done for it — so its history reads true even where the activity feed
 * does not reach back that far. Each is left out when the feed already has it.
 */
function milestones(lead: Lead, visits: readonly Appointment[], logged: readonly ActivityFeedItem[]): ActivityFeedItem[] {
  const logs = (kind: ActivityFeedItem["kind"], at: string): boolean =>
    logged.some((item) => item.kind === kind && Math.abs(Date.parse(item.at) - Date.parse(at)) < SAME_MOMENT);
  const items: ActivityFeedItem[] = [];
  if (!logs("lead", lead.createdAt)) {
    items.push({ id: `${lead.id}-in`, at: lead.createdAt, kind: "lead", text: `Lead came in · ${LEAD_SOURCE[lead.source]}` });
  }
  const moved = Date.parse(lead.stageEnteredAt) - Date.parse(lead.createdAt) >= SAME_MOMENT;
  if (moved && !logs("lead", lead.stageEnteredAt)) {
    items.push({ id: `${lead.id}-stage`, at: lead.stageEnteredAt, kind: "lead", text: `Moved to ${STAGE_BY_ID[lead.stage].name}` });
  }
  for (const visit of visits) {
    const at = visit.outcome?.completedAt ?? visit.end;
    if (visit.status === "completed" && !logs("appointment", at)) {
      items.push({ id: `${visit.id}-done`, at, kind: "appointment", text: `${APPOINTMENT_TYPE[visit.type].label} completed` });
    }
  }
  return items;
}

/**
 * What has happened on this lead, newest first: the workspace activity about
 * it or its customer, plus the lead's own milestones. Rows are not links here:
 * they point into the office workspace, and the technician stays in the field app.
 */
export function LeadActivity({ lead, customer }: { lead: Lead; customer: Customer }): ReactElement {
  const activity = useWorkspaceSlice("activity");
  const appointments = useWorkspaceSlice("appointments");
  const lookups = useLookups();
  const items = useMemo((): ActivityFeedItem[] => {
    const leadHref = paths.app.lead(lead.id);
    const logged = activity
      .filter((item) => item.href === leadHref || item.text.includes(customer.name))
      .map((item) => ({ id: item.id, at: item.at, kind: item.kind, text: item.text, actor: lookups.member(item.actorId) }));
    const visits = appointments.filter((appointment) => appointment.leadId === lead.id);
    return [...logged, ...milestones(lead, visits, logged)]
      .toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, LIMIT);
  }, [activity, appointments, customer.name, lead, lookups]);

  return (
    <FieldSection title="Activity">
      <div className="rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5">
        <ActivityFeed dense items={items} />
      </div>
    </FieldSection>
  );
}

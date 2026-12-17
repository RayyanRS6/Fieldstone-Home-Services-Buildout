import { addDays, format, startOfDay, subDays } from "date-fns";
import { ChartNoAxesColumnIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
// From its file: nothing on the team pages draws a recharts chart, so they skip that chunk.
import { HeatStrip } from "@/components/charts/heat-strip";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { utilizationRows } from "@/features/reports/metrics/team";
import { firstName } from "@/lib/format";
import { useWorkspaceSlice } from "@/store";
import type { Appointment, TeamMember } from "@/types";
import { hoursLabel } from "../lib/labels";
import { DAY_CAPACITY_MINUTES, dayLoads } from "../lib/selectors";

/** Days before and after today in the booked-hours strip: the schedule keeps two weeks either way. */
const PAST_DAYS = 15;
const STRIP_DAYS = 30;
/** The same window as Reports › Team's utilization card. */
const UTILIZATION_DAYS = 14;

/**
 * The person's recent load beside their numbers. A technician's is their
 * utilization day by day — the estimate Reports › Team draws, which averages
 * out at the Utilization figure above. People without that figure (sales, the
 * owner) get the hours their own schedule holds, which describes itself.
 */
export function PerformanceSection({
  member,
  appointments,
  now,
}: {
  member: TeamMember;
  /** The person's own appointments. */
  appointments: readonly Appointment[];
  now: number;
}): ReactElement {
  return member.role === "technician" ? (
    <UtilizationCard member={member} now={now} />
  ) : (
    <ScheduleCard appointments={appointments} member={member} now={now} />
  );
}

/** Whether the career counts say this is someone new, or someone who simply hasn't been out lately. */
function isSeasoned(member: TeamMember): boolean {
  return member.stats.visitsCompleted + member.stats.jobsCompleted > 0;
}

function UtilizationCard({ member, now }: { member: TeamMember; now: number }): ReactElement {
  // Reports' estimator reads the whole schedule: the company's weekly rhythm fills in where theirs is thin.
  const appointments = useWorkspaceSlice("appointments");
  const jobs = useWorkspaceSlice("jobs");
  const { businessHours } = useWorkspaceSlice("settings");
  const day = startOfDay(now).getTime();
  const row = useMemo(
    () => utilizationRows([member], { appointments, jobs }, businessHours, day, UTILIZATION_DAYS)[0],
    [member, appointments, jobs, businessHours, day],
  );

  if (!row || row.average === 0) {
    const seasoned = isSeasoned(member);
    return (
      <SectionCard title="Utilization">
        <EmptyState
          compact
          description={
            seasoned
              ? `${firstName(member.name)} has had nothing booked in the last ${UTILIZATION_DAYS} days.`
              : `Day-by-day utilization charts here once ${firstName(member.name)} is out on jobs and visits.`
          }
          icon={ChartNoAxesColumnIcon}
          title={seasoned ? "No recent field work" : "No field history yet"}
        />
      </SectionCard>
    );
  }

  const first = subDays(new Date(day), row.cells.length - 1);
  return (
    <SectionCard
      contentClassName="flex flex-col gap-2"
      description={`Last ${UTILIZATION_DAYS} days · ${Math.round(row.average)}% on the days worked`}
      title="Utilization"
    >
      <HeatStrip cells={row.cells} color="var(--chart-4)" format={(value) => `${value}%`} max={100} />
      <div aria-hidden="true" className="flex justify-between text-[11px] text-muted-foreground leading-4">
        <span>{format(first, "MMM d")}</span>
        <span className="font-medium text-foreground">Today</span>
      </div>
    </SectionCard>
  );
}

function ScheduleCard({
  member,
  appointments,
  now,
}: {
  member: TeamMember;
  appointments: readonly Appointment[];
  now: number;
}): ReactElement {
  const day = startOfDay(now).getTime();
  const strip = useMemo(() => dayLoads(appointments, addDays(day, -PAST_DAYS), STRIP_DAYS), [appointments, day]);
  const booked = strip.reduce((sum, entry) => sum + entry.minutes, 0);
  const todayAt = ((PAST_DAYS + 0.5) / STRIP_DAYS) * 100;
  const from = format(strip[0]?.date ?? day, "MMM d");
  const to = format(strip.at(-1)?.date ?? day, "MMM d");

  if (booked === 0) {
    const seasoned = isSeasoned(member);
    return (
      <SectionCard title="On the schedule">
        <EmptyState
          compact
          description={
            seasoned
              ? `Nothing is booked for ${firstName(member.name)} between ${from} and ${to}.`
              : `Booked hours chart here once ${firstName(member.name)} is out on visits.`
          }
          icon={ChartNoAxesColumnIcon}
          title={seasoned ? "No recent field work" : "No field history yet"}
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard
      contentClassName="flex flex-col gap-2"
      description={`${hoursLabel(booked)} booked · ${from} – ${to}`}
      title="On the schedule"
    >
      <HeatStrip
        cells={strip.map((entry) => ({ label: entry.label, value: Math.round((entry.minutes / 60) * 10) / 10 }))}
        color="var(--chart-4)"
        format={(hours) => `${hours}h booked`}
        max={DAY_CAPACITY_MINUTES / 60}
      />
      <div aria-hidden="true" className="relative h-4 text-[11px] text-muted-foreground leading-4">
        <span className="absolute left-0">{from}</span>
        <span className="absolute -translate-x-1/2 font-medium text-foreground" style={{ left: `${todayAt}%` }}>
          Today
        </span>
        <span className="absolute right-0">{to}</span>
      </div>
    </SectionCard>
  );
}

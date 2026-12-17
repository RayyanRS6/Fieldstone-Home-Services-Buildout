import { StarIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { FieldCard, FieldList, FieldRow } from "@/components/shell/field-screen";
import { countThisWeek, stopPath } from "@/features/field/lib/appointments";
import { number, percent, time } from "@/lib/format";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { Appointment, TeamMember } from "@/types";

/* ── this week ─────────────────────────────────────────────────────────── */

function Cell({ label, value }: { label: string; value: ReactNode }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5 px-1 py-3.5 text-center">
      <span className="nums truncate font-semibold text-xl leading-7 tracking-tight">{value}</span>
      <span className="truncate text-[13px] text-muted-foreground leading-5">{label}</span>
    </div>
  );
}

/**
 * Four numbers in one strip: visits and jobs finished this week (live from
 * the schedule), plus the technician's rating and on-time rate.
 */
export function WeekStats({ member, now }: { member: TeamMember; now: number }): ReactElement {
  const appointments = useWorkspaceSlice("appointments");
  const jobs = useWorkspaceSlice("jobs");
  const week = useMemo(
    () => countThisWeek(appointments, jobs, member.id, new Date(now)),
    [appointments, jobs, member.id, now],
  );
  const { rating, onTimeRate } = member.stats;

  return (
    <div className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-4 *:rounded-xl *:border *:bg-card *:text-card-foreground *:shadow-xs/5">
      <Cell label="Visits done" value={number(week.visits)} />
      <Cell label="Jobs done" value={number(week.jobs)} />
      <Cell
        label="Rating"
        value={
          rating > 0 ? (
            <span className="inline-flex items-center gap-1">
              {rating.toFixed(1)}
              <StarIcon aria-hidden="true" className="size-3.5 fill-current text-muted-foreground" />
            </span>
          ) : (
            "—"
          )
        }
      />
      <Cell label="On time" value={onTimeRate > 0 ? percent(onTimeRate) : "—"} />
    </div>
  );
}

/* ── tomorrow ──────────────────────────────────────────────────────────── */

/** The first few stops of tomorrow, each opening its visit or job. */
export function TomorrowPreview({ stops, limit = 3 }: { stops: readonly Appointment[]; limit?: number }): ReactElement {
  const lookups = useLookups();

  if (stops.length === 0) {
    return (
      <FieldCard className="py-3.5 text-[15px] text-muted-foreground">
        Nothing on your schedule for tomorrow yet.
      </FieldCard>
    );
  }

  const shown = stops.slice(0, limit);
  const more = stops.length - shown.length;
  return (
    <FieldList>
      {shown.map((stop) => {
        const customer = lookups.customer(stop.customerId);
        return (
          <FieldRow
            key={stop.id}
            leading={
              <span className="nums w-[4.5rem] font-medium text-[15px] text-foreground leading-6">{time(stop.start)}</span>
            }
            subtitle={customer ? `${customer.name} · ${stop.address.city}` : stop.address.city}
            title={stop.title}
            to={stopPath(stop)}
          />
        );
      })}
      {more > 0 && (
        <li className="border-t px-4 py-3 text-[13px] text-muted-foreground">
          And {more} more {more === 1 ? "stop" : "stops"} after that
        </li>
      )}
    </FieldList>
  );
}

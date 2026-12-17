import { CalendarCheck2Icon, UsersIcon } from "lucide-react";
import { memo, type ReactElement, useCallback, useMemo } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonAvatar } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { ToneDot } from "@/components/shared/status-badge";
import { useNow } from "@/components/shell/sync-clock";
import type { Tone } from "@/data/labels";
import { CardScroll } from "@/features/dashboard/card-parts";
import { firstName, longDate, number, plural, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { Appointment, TeamMember } from "@/types";
import { type DayCounts, dayCounts, type Whereabouts, whereabouts } from "./selectors";

interface CountRow {
  key: keyof Omit<DayCounts, "total">;
  label: string;
  tone: Tone;
  /** Fill of the segment in the day bar. */
  fill: string;
}

const COUNT_ROWS: readonly CountRow[] = [
  { key: "upcoming", label: "Scheduled", tone: "neutral", fill: "bg-muted-foreground/30" },
  { key: "enRoute", label: "En route", tone: "warning", fill: "bg-warning" },
  { key: "inProgress", label: "In progress", tone: "info", fill: "bg-info" },
  { key: "completed", label: "Completed", tone: "success", fill: "bg-success" },
  { key: "dropped", label: "Cancelled or no-show", tone: "error", fill: "bg-destructive/70" },
];

/** The day as one slim bar: done, live and still to come, in status colours. */
function DayBar({ counts, className }: { counts: DayCounts; className?: string }): ReactElement {
  return (
    <div aria-hidden="true" className={cn("flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-muted", className)}>
      {counts.total > 0 &&
        COUNT_ROWS.filter((row) => counts[row.key] > 0).map((row) => (
          <span
            className={cn("h-full first:rounded-s-full last:rounded-e-full", row.fill)}
            key={row.key}
            style={{ flexGrow: counts[row.key], flexBasis: 0 }}
          />
        ))}
    </div>
  );
}

/* ── who's where ───────────────────────────────────────────────────────── */

function whereLine(entry: Whereabouts, customerName: (appointment: Appointment) => string): { lead: string; detail?: string } {
  const { current, next } = entry;
  switch (entry.state) {
    case "on_site":
      return current
        ? { lead: `On site · ${current.title}`, detail: `${customerName(current)} · until ${time(current.end)}` }
        : { lead: "On site" };
    case "en_route":
      return current
        ? { lead: `On the way to ${customerName(current)}`, detail: `${current.address.city} · due ${time(current.start)}` }
        : { lead: "On the way" };
    case "next":
      return next ? { lead: `Next at ${time(next.start)}`, detail: next.title } : { lead: "Up next" };
    case "done":
      return { lead: "Done for the day", detail: plural(entry.done, "stop") };
    case "free":
      return { lead: "Nothing booked today" };
    case "off":
      return { lead: "Off today" };
  }
}

/** Where everyone is, re-read every half minute; also returns the clock it read. */
function useWhereabouts(people: readonly TeamMember[], today: readonly Appointment[]): [Whereabouts[], number] {
  const now = useNow(30_000);
  const where = useMemo(() => whereabouts(people, today, now), [people, today, now]);
  return [where, now];
}

/** A customer's name for a "who's where" line; stable while the customers list is (not per appointment change). */
function useCustomerName(): (appointment: Appointment) => string {
  const findCustomer = useLookups().customer;
  return useCallback((appointment: Appointment) => findCustomer(appointment.customerId)?.name ?? "the customer", [findCustomer]);
}

function sameWhereabouts(a: Whereabouts, b: Whereabouts): boolean {
  return (
    a.member === b.member &&
    a.state === b.state &&
    a.current === b.current &&
    a.next === b.next &&
    a.stops === b.stops &&
    a.done === b.done
  );
}

/**
 * One person's line. The rail re-reads everyone's whereabouts after any change to the day (a drop, a status);
 * a row whose line is the same skips its render (avatar included).
 */
const WhoRow = memo(
  function WhoRow({
    entry,
    customerName,
    onOpen,
  }: {
    entry: Whereabouts;
    customerName: (appointment: Appointment) => string;
    onOpen: (appointmentId: string) => void;
  }): ReactElement {
    const { member } = entry;
    const stop = entry.current ?? entry.next;
    const line = whereLine(entry, customerName);
    const content = (
      <>
        <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="md" status={member.status} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-sm leading-5">{member.name}</span>
          <span
            className={cn(
              "truncate text-xs leading-4",
              entry.state === "on_site" || entry.state === "en_route" ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {line.lead}
          </span>
          {line.detail && <span className="truncate text-muted-foreground text-xs leading-4">{line.detail}</span>}
        </span>
      </>
    );
    const row = "flex w-full items-center gap-3 px-4 py-2.5 text-start sm:px-5";
    return (
      <li>
        {stop ? (
          <button
            className={cn(
              row,
              "outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            )}
            onClick={() => onOpen(stop.id)}
            type="button"
          >
            {content}
          </button>
        ) : (
          <div className={row}>{content}</div>
        )}
      </li>
    );
  },
  (previous, next) =>
    previous.onOpen === next.onOpen &&
    previous.customerName === next.customerName &&
    sameWhereabouts(previous.entry, next.entry),
);

export interface TodayPanelProps {
  /** Today's appointments, filtered like the view. */
  today: readonly Appointment[];
  /** The people the schedule shows (technicians and whoever else is out on calls). */
  people: readonly TeamMember[];
  onOpen: (appointmentId: string) => void;
  className?: string;
}

/** The slim right rail from xl: today's numbers and where everyone is right now. */
export function TodayRail({
  today,
  people,
  onOpen,
  fill,
  className,
}: TodayPanelProps & {
  /** Stretch "Who's where" to the rail's full height (beside the full-height board). */
  fill: boolean;
}): ReactElement {
  const counts = useMemo(() => dayCounts(today), [today]);
  const [where, now] = useWhereabouts(people, today);
  const customerName = useCustomerName();

  return (
    <aside aria-label="Today" className={cn("flex min-h-0 flex-col gap-4", className)}>
      <SectionCard description={longDate(new Date(now))} title="Today">
        <div className="flex items-baseline gap-2">
          <span className="nums font-semibold text-3xl tracking-tight">{number(counts.total)}</span>
          <span className="text-muted-foreground text-sm">{counts.total === 1 ? "appointment" : "appointments"}</span>
        </div>
        <DayBar className="mt-3" counts={counts} />
        <dl className="mt-4 flex flex-col gap-2">
          {COUNT_ROWS.map((row) => (
            <div className="flex items-center gap-2 text-sm" key={row.key}>
              <ToneDot className="size-1.5" tone={row.tone} />
              <dt className="flex-1 text-muted-foreground">{row.label}</dt>
              <dd className={cn("nums font-medium", counts[row.key] === 0 && "text-muted-foreground/72")}>
                {number(counts[row.key])}
              </dd>
            </div>
          ))}
        </dl>
      </SectionCard>
      <SectionCard
        className={cn("min-h-0", fill && "flex-1")}
        contentClassName="flex min-h-0 flex-col"
        description="Live from the field"
        flush={where.length > 0}
        title="Who’s where"
      >
        {where.length > 0 ? (
          <CardScroll className="flex-1">
            <ul className="flex flex-col py-1.5">
              {where.map((entry) => (
                <WhoRow customerName={customerName} entry={entry} key={entry.member.id} onOpen={onOpen} />
              ))}
            </ul>
          </CardScroll>
        ) : (
          <EmptyState
            compact
            description="Technicians show up here with their current and next stop."
            icon={UsersIcon}
            title="No one in the field yet"
          />
        )}
      </SectionCard>
    </aside>
  );
}

/** Below xl the rail becomes one card above the view: the day's numbers and a sideways row of who's where. */
export function TodayStrip({ today, people, onOpen, className }: TodayPanelProps): ReactElement {
  const counts = useMemo(() => dayCounts(today), [today]);
  const [where] = useWhereabouts(people, today);
  const customerName = useCustomerName();
  const live = counts.enRoute + counts.inProgress;

  return (
    <SectionCard className={className} contentClassName="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-center gap-2">
          <CalendarCheck2Icon aria-hidden="true" className="size-4 text-muted-foreground" />
          <span className="font-semibold text-sm">Today</span>
          <span className="nums text-muted-foreground text-sm">
            {counts.total === 0 ? "Nothing booked" : `${plural(counts.total, "appointment")}${live > 0 ? ` · ${number(live)} live` : ""}`}
          </span>
        </div>
        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          {COUNT_ROWS.filter((row) => counts[row.key] > 0).map((row) => (
            <div className="flex items-center gap-1.5" key={row.key}>
              <ToneDot className="size-1.5" tone={row.tone} />
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="nums font-medium">{number(counts[row.key])}</dd>
            </div>
          ))}
        </dl>
      </div>
      {where.length > 0 && (
        <ul aria-label="Who’s where" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
          {where.map((entry) => {
            const stop = entry.current ?? entry.next;
            const line = whereLine(entry, customerName);
            return (
              <li className="shrink-0" key={entry.member.id}>
                <button
                  className="flex min-h-11 max-w-60 items-center gap-2 rounded-xl border bg-background py-1.5 ps-1.5 pe-3 text-start outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-background dark:bg-input/32"
                  disabled={!stop}
                  onClick={() => stop && onOpen(stop.id)}
                  type="button"
                >
                  <PersonAvatar hue={entry.member.hue} initials={entry.member.initials} name={entry.member.name} size="sm" status={entry.member.status} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium text-[13px] leading-4">{firstName(entry.member.name)}</span>
                    <span className="truncate text-muted-foreground text-xs leading-4">{line.lead}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

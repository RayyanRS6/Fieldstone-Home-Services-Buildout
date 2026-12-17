/**
 * 5 · Sync log — the audit trail of every push to and pull from GoHighLevel:
 * a 24-hour summary, filters and an expandable, live table.
 */
import { HistoryIcon, SearchXIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo, useState } from "react";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { FilterChips, FilterSelect, SearchInput, Toolbar } from "@/components/shared/toolbar";
import { SyncEventBadge } from "@/components/shell/sync-panel";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { SYNC_ENTITY } from "@/data/labels";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { SyncEntity, SyncEvent } from "@/types";
import { useFreshIds } from "./hooks";
import {
  type LogDirectionFilter,
  type LogFilters,
  type LogStatusFilter,
  NO_FILTERS,
  filterLog,
  isLive,
  summarizeSince,
} from "./selectors";
import {
  describeWindow,
  DirectionTile,
  Duration,
  EventDetail,
  EventSummary,
  EventTime,
  ExpandButton,
  RowAction,
  rowActionKind,
  SuccessBar,
} from "./sync-log-parts";

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 15;

const ENTITY_OPTIONS = (Object.keys(SYNC_ENTITY) as SyncEntity[]).map((value) => ({ value, label: SYNC_ENTITY[value] }));
const DIRECTION_OPTIONS: { value: Exclude<LogDirectionFilter, "all">; label: string }[] = [
  { value: "push", label: "To GoHighLevel" },
  { value: "pull", label: "From GoHighLevel" },
];

/**
 * Body cells hang from the top with a 36px first line, so a row that opens
 * keeps its first line level across columns while collapsed rows stay centred.
 * The fresh-row tint keys off the `data-fresh` mark inside a row.
 */
const TABLE_CLASS = cn(
  // Fixed layout: columns keep their widths whatever the filter leaves in them.
  "[&_table]:table-fixed [&_tbody_td]:align-top",
  "[&_tr:has([data-fresh])]:bg-brand/6 dark:[&_tr:has([data-fresh])]:bg-brand/12",
  "[&_li:has([data-fresh])]:bg-brand/6 dark:[&_li:has([data-fresh])]:bg-brand/12",
);

function Line({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return <div className={cn("flex min-h-9 min-w-0 items-center", className)}>{children}</div>;
}

export interface SyncLogSectionProps {
  filters: LogFilters;
  onFiltersChange: (filters: LogFilters) => void;
  /** Scroll to the conflict resolver. */
  onResolve: () => void;
}

export function SyncLogSection({ filters, onFiltersChange, onResolve }: SyncLogSectionProps): ReactElement {
  const { ghl, status } = useCurrentCompany();
  const syncEvents = useWorkspaceSlice("syncEvents");
  const actions = useWorkspaceActions();
  const now = useNow();
  // A suspended workspace's pushes wait for reactivation: they read "Queued", like an outage's.
  const offline = !isLive(ghl.status) || status === "suspended";
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const ids = useMemo(() => syncEvents.map((event) => event.id), [syncEvents]);
  const fresh = useFreshIds(ids);
  const summary = useMemo(() => summarizeSince(syncEvents, now - DAY_MS), [syncEvents, now]);
  const { rows, counts, total } = useMemo(() => filterLog(syncEvents, filters, offline), [syncEvents, filters, offline]);
  const filtered = filters.status !== "all" || filters.entity !== "all" || filters.direction !== "all" || filters.query !== "";

  const toggle = (event: SyncEvent): void => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(event.id)) next.delete(event.id);
      else next.add(event.id);
      return next;
    });
  };
  const retry = (event: SyncEvent): void => actions.retrySync(event.id);
  const set = (patch: Partial<LogFilters>): void => onFiltersChange({ ...filters, ...patch });

  // Offline, the changes waiting for the connection have their own chip; "Failed" keeps what really failed (a 401).
  const chips: { value: LogStatusFilter; label: string; count: number }[] = [
    { value: "all", label: "All", count: total },
    { value: "success", label: "Synced", count: counts.success },
    { value: "retrying", label: "Retrying", count: counts.retrying },
    ...(offline ? [{ value: "queued" as const, label: "Queued", count: counts.queued }] : []),
    { value: "failed", label: "Failed", count: counts.failed },
    { value: "conflict", label: "Conflicts", count: counts.conflict },
  ];

  const columns: DataTableColumn<SyncEvent>[] = [
    {
      id: "expand",
      header: <span className="sr-only">Details</span>,
      cell: (event) => (
        <Line>
          <ExpandButton expanded={expanded.has(event.id)} onToggle={() => toggle(event)} />
        </Line>
      ),
      className: "w-10 pe-0",
    },
    {
      id: "time",
      header: "Time",
      cell: (event) => (
        <Line>
          <EventTime at={event.at} fresh={fresh.has(event.id)} />
        </Line>
      ),
      sortValue: (event) => Date.parse(event.at),
      className: "w-22",
    },
    {
      id: "direction",
      header: <span className="sr-only">Direction</span>,
      cell: (event) => (
        <Line>
          <DirectionTile direction={event.direction} />
        </Line>
      ),
      className: "w-11 px-0",
    },
    {
      id: "event",
      header: "Event",
      // The row's action (Retry · Resolve) rides at the end of the event's line rather than holding a column.
      cell: (event) => (
        <>
          <Line className="gap-3">
            <EventSummary event={event} />
            <RowAction event={event} offline={offline} onResolve={onResolve} onRetry={retry} />
          </Line>
          {expanded.has(event.id) && <EventDetail event={event} offline={offline} />}
        </>
      ),
      className: "whitespace-normal",
    },
    {
      id: "status",
      header: "Status",
      cell: (event) => (
        <Line>
          <SyncEventBadge event={event} offline={offline} />
        </Line>
      ),
      sortValue: (event) => event.status,
      className: "w-26",
    },
    {
      id: "duration",
      header: "Duration",
      cell: (event) => (
        <Line className="justify-end">
          <Duration event={event} />
        </Line>
      ),
      sortValue: (event) => event.durationMs,
      align: "right",
      hideBelow: "lg",
      className: "w-22",
    },
  ];

  const empty =
    filtered && syncEvents.length > 0 ? (
      <EmptyState
        action={
          <Button onClick={() => onFiltersChange(NO_FILTERS)} size="sm" variant="outline">
            Clear filters
          </Button>
        }
        compact
        description="Nothing in the log matches these filters."
        icon={SearchXIcon}
        title="No matching events"
      />
    ) : (
      <EmptyState
        compact
        description={
          ghl.status === "pending"
            ? "Every change pushed to or pulled from GoHighLevel will be listed here once it’s connected."
            : "Changes appear here the moment they sync — try “Sync now”."
        }
        icon={HistoryIcon}
        title="No sync activity yet"
      />
    );

  return (
    <SectionCard
      action={<SuccessBar offline={offline} summary={summary} />}
      description={describeWindow(summary, offline)}
      flush
      title="Last 24 hours"
    >
      {/* Nothing to filter until something has synced. */}
      {syncEvents.length > 0 && (
        <div className="flex flex-col gap-2.5 border-b px-4 py-3 sm:px-5">
          <FilterChips
            className="max-sm:-mx-4 max-sm:px-4 max-sm:mask-fade-x"
            onChange={(status) => set({ status })}
            options={chips}
            value={filters.status}
          />
          <Toolbar>
            <SearchInput
              className="flex-[1_1_14rem] sm:w-auto lg:w-64 lg:flex-none"
              onChange={(query) => set({ query })}
              placeholder="Search the log"
              value={filters.query}
            />
            <FilterSelect
              allLabel="All"
              label="Record"
              onChange={(entity) => set({ entity })}
              options={ENTITY_OPTIONS}
              value={filters.entity}
            />
            <FilterSelect
              allLabel="Both"
              label="Direction"
              onChange={(direction) => set({ direction })}
              options={DIRECTION_OPTIONS}
              value={filters.direction}
            />
          </Toolbar>
        </div>
      )}
      <DataTable
        className={TABLE_CLASS}
        columns={columns}
        empty={empty}
        getRowId={(event) => event.id}
        mobileCard={(event) => (
          <MobileEvent
            event={event}
            expanded={expanded.has(event.id)}
            fresh={fresh.has(event.id)}
            offline={offline}
            onResolve={onResolve}
            onRetry={retry}
          />
        )}
        onRowClick={toggle}
        pageSize={PAGE_SIZE}
        rows={rows}
      />
    </SectionCard>
  );
}

interface MobileEventProps {
  event: SyncEvent;
  expanded: boolean;
  fresh: boolean;
  offline: boolean;
  onRetry: (event: SyncEvent) => void;
  onResolve: () => void;
}

function MobileEvent({ event, expanded, fresh, offline, onRetry, onResolve }: MobileEventProps): ReactElement {
  const hasAction = rowActionKind(event, offline) !== undefined;
  return (
    <div className="flex flex-col gap-2" data-fresh={fresh || undefined}>
      <div className="flex items-start gap-3">
        <DirectionTile direction={event.direction} />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm leading-5">{event.summary}</p>
          <p className="truncate text-muted-foreground text-xs leading-5">
            {SYNC_ENTITY[event.entity]} · <EventTime at={event.at} fresh={false} />
          </p>
        </div>
        <SyncEventBadge className="mt-0.5" event={event} offline={offline} />
      </div>
      {expanded && (
        <div className="ps-10">
          <EventDetail event={event} offline={offline} />
        </div>
      )}
      {hasAction && (
        <div className="flex justify-end ps-10">
          <RowAction event={event} offline={offline} onResolve={onResolve} onRetry={onRetry} />
        </div>
      )}
    </div>
  );
}

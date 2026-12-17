import { SearchXIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { SyncedHint } from "@/components/shared/ghl";
import { SectionCard } from "@/components/shared/section-card";
import { FilterChips } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { money, number, plural } from "@/lib/format";
import { useSyncStatus } from "@/store";
import { CUSTOMER_COLUMNS, CustomerCard } from "./customer-table";
import { CustomerToolbar } from "./customer-toolbar";
import {
  type CustomerFilters,
  type CustomerSegment,
  type CustomerSummary,
  customerFacets,
  hasFilters,
  inSegment,
  MAINTENANCE_TAG,
  matchesFilters,
  NO_FILTERS,
  SEGMENT_LABEL,
  STALE_AFTER_DAYS,
} from "./selectors";

const PAGE_SIZE = 12;

const SEGMENTS: CustomerSegment[] = ["all", "active_jobs", "open_leads", "maintenance", "stale"];

/** What an empty segment means, when no search or filter is narrowing it. */
const SEGMENT_EMPTY: Record<Exclude<CustomerSegment, "all">, { title: string; description: string }> = {
  active_jobs: {
    title: "No jobs under way",
    description: "Customers with a job booked, in progress or on hold show up here.",
  },
  open_leads: {
    title: "No open leads",
    description: "Customers with a lead still moving through the pipeline show up here.",
  },
  maintenance: {
    title: "Nobody on a maintenance plan",
    description: `Tag a customer “${MAINTENANCE_TAG}” to keep their service agreement in view here.`,
  },
  stale: {
    title: "Everyone’s been in touch",
    description: `No customer has gone ${STALE_AFTER_DAYS} days without a message, a visit or an estimate.`,
  },
};

function SyncFooter(): ReactElement {
  const { state, lastSyncAt, paused } = useSyncStatus();
  const note =
    state === "pending"
      ? "Contacts start syncing with GoHighLevel once it’s connected."
      : paused
        ? "Sync is paused while the workspace is suspended — edits queue until it’s reactivated."
        : state === "disconnected"
          ? "Sync is paused — edits are queued until GoHighLevel reconnects."
          : "Contacts sync both ways with GoHighLevel: edit one here or there and the other follows.";
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <span className="text-pretty">{note}</span>
      {state !== "pending" && <SyncedHint at={lastSyncAt} />}
    </div>
  );
}

export interface CustomerListProps {
  summaries: CustomerSummary[];
  now: number;
}

/** Segment chips, search and filters over the customer table. */
export function CustomerList({ summaries, now }: CustomerListProps): ReactElement {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<CustomerFilters>(NO_FILTERS);
  const [segment, setSegment] = useState<CustomerSegment>("all");

  const facets = useMemo(() => customerFacets(summaries.map((summary) => summary.customer)), [summaries]);
  const filtered = useMemo(
    () => summaries.filter((summary) => matchesFilters(summary.customer, filters)),
    [summaries, filters],
  );
  const rows = useMemo(
    () => filtered.filter((summary) => inSegment(summary, segment, now)),
    [filtered, segment, now],
  );

  // A segment that nothing in the book can ever fall into (a remodeler sells no maintenance plans) is left out.
  const chipOptions = SEGMENTS.filter((value) => value !== "maintenance" || facets.tags.includes(MAINTENANCE_TAG)).map(
    (value) => ({
      value,
      label: SEGMENT_LABEL[value],
      count: filtered.filter((summary) => inSegment(summary, value, now)).length,
    }),
  );

  const filtering = hasFilters(filters);
  const reset = (): void => {
    setFilters(NO_FILTERS);
    setSegment("all");
  };

  const lifetimeValue = rows.reduce((sum, summary) => sum + summary.lifetimeValue, 0);
  const shown =
    filtering || segment !== "all"
      ? `${number(rows.length)} of ${plural(summaries.length, "customer")}`
      : plural(rows.length, "customer");

  const empty =
    filtering || segment === "all" ? (
      <EmptyState
        action={
          <Button onClick={reset} size="sm" variant="outline">
            Clear filters
          </Button>
        }
        compact
        description={
          filters.query.trim()
            ? `Nothing matches “${filters.query.trim()}”. Try a name, a phone number, a street or a city.`
            : "No customer fits these filters."
        }
        icon={SearchXIcon}
        title="No customers match"
      />
    ) : (
      <EmptyState compact {...SEGMENT_EMPTY[segment]} />
    );

  return (
    <section className="flex min-w-0 flex-col gap-3" data-testid="customer-list">
      <FilterChips
        className="max-sm:-mx-4 max-sm:px-4 max-sm:mask-fade-x"
        onChange={setSegment}
        options={chipOptions}
        value={segment}
      />
      <CustomerToolbar
        facets={facets}
        filters={filters}
        onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))}
        onClear={() => setFilters(NO_FILTERS)}
      />
      <SectionCard
        description={rows.length > 0 ? `${shown} · ${money(lifetimeValue)} lifetime value` : shown}
        flush
        footer={<SyncFooter />}
        title={segment === "all" ? "All customers" : SEGMENT_LABEL[segment]}
      >
        <DataTable
          columns={CUSTOMER_COLUMNS}
          empty={empty}
          getRowId={(summary) => summary.customer.id}
          mobileCard={(summary) => <CustomerCard summary={summary} />}
          onRowClick={(summary) => navigate(paths.app.customer(summary.customer.id))}
          pageSize={PAGE_SIZE}
          rows={rows}
        />
      </SectionCard>
    </section>
  );
}

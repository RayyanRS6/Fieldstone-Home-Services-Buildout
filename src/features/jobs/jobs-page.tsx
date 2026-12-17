import { FilePlusIcon, HammerIcon, SearchXIcon, TableIcon } from "lucide-react";
import { type ReactElement, useMemo, useRef } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Page, PageHeader } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { JOB_STATUS } from "@/data/labels";
import { number } from "@/lib/format";
import { type Lookups, useEnabledModules, useLookups, useWorkspaceSlice } from "@/store";
import type { Job, JobStatus } from "@/types";
import { JobsBoard } from "./board/jobs-board";
import { ACTIVE_STATUSES, BOARD_STATUSES } from "./lib/job-math";
import { buildJobRows, type JobRow, type JobStats, jobStats } from "./lib/rows";
import { SearchInput } from "@/components/shared/toolbar";
import { JobsList } from "./list/jobs-list";
import { JobsStats } from "./list/jobs-stats";
import { JobsTable } from "./list/jobs-table";
import { JobsToolbar, JobsViewToggle } from "./list/jobs-toolbar";
import { applyFilters, type JobSegment, matchesSegment, useJobsFilters } from "./list/use-jobs-filters";

/** "8 in progress · 5 scheduled · 2 on hold" — the open work, busiest state first. */
function describe(stats: JobStats, total: number): string {
  if (total === 0) return "Accepted estimates become jobs here, with crews, costs and progress in one place.";
  const parts: string[] = [];
  if (stats.counts.in_progress > 0) parts.push(`${number(stats.counts.in_progress)} in progress`);
  if (stats.counts.scheduled > 0) parts.push(`${number(stats.counts.scheduled)} scheduled`);
  if (stats.counts.on_hold > 0) parts.push(`${number(stats.counts.on_hold)} on hold`);
  return parts.length > 0 ? parts.join(" · ") : "No open jobs right now — everything on the books is finished.";
}

function boardStatuses(segment: JobSegment): readonly JobStatus[] {
  if (segment === "all") return BOARD_STATUSES;
  if (segment === "active") return ACTIVE_STATUSES;
  return BOARD_STATUSES.includes(segment) ? [segment] : [];
}

function segmentTitle(segment: JobSegment): string {
  if (segment === "all") return "All jobs";
  if (segment === "active") return "Active jobs";
  return JOB_STATUS[segment].label;
}

/**
 * The jobs as rows, each job's row kept while the job and the names it shows are unchanged — so moving a
 * card on the board re-renders that card, not every card.
 */
function useJobRows(jobs: readonly Job[], lookups: Lookups): JobRow[] {
  const cache = useRef<{ customer: Lookups["customer"]; member: Lookups["member"]; rows: WeakMap<Job, JobRow> }>(
    null,
  );
  return useMemo(() => {
    if (cache.current?.customer !== lookups.customer || cache.current.member !== lookups.member) {
      cache.current = { customer: lookups.customer, member: lookups.member, rows: new WeakMap() };
    }
    const { rows } = cache.current;
    return jobs.map((job) => {
      let row = rows.get(job);
      if (!row) {
        [row] = buildJobRows([job], lookups);
        rows.set(job, row);
      }
      return row;
    });
  }, [jobs, lookups]);
}

export default function JobsPage(): ReactElement {
  const jobs = useWorkspaceSlice("jobs");
  const lookups = useLookups();
  const showModule = useEnabledModules().length > 1;
  const filters = useJobsFilters();
  const { query, moduleId, techId, segment } = filters;

  const rows = useJobRows(jobs, lookups);
  const stats = useMemo(() => jobStats(rows, new Date()), [rows]);
  const filtered = useMemo(() => applyFilters(rows, { query, moduleId, techId }), [rows, query, moduleId, techId]);
  const filteredCounts = useMemo(() => jobStats(filtered, new Date()).counts, [filtered]);
  const inSegment = useMemo(
    () => filtered.filter((row) => matchesSegment(row.job.status, segment)),
    [filtered, segment],
  );

  const statuses = boardStatuses(segment);

  let content: ReactElement;
  if (rows.length === 0) {
    content = (
      <SectionCard>
        <EmptyState
          action={
            <Button render={<Link to={paths.app.estimateNew} />}>
              <FilePlusIcon aria-hidden="true" />
              Create an estimate
            </Button>
          }
          description="A job starts when a customer accepts an estimate. It follows its trade’s workflow from first visit to final walkthrough, with the crew, costs and photos in one place."
          icon={HammerIcon}
          title="No jobs yet"
        />
      </SectionCard>
    );
  } else if (inSegment.length === 0 && (filters.narrowed || filters.view !== "board" || statuses.length > 0)) {
    content = (
      <SectionCard>
        <EmptyState
          action={
            <Button onClick={filters.clear} size="sm" variant="outline">
              Clear filters
            </Button>
          }
          compact
          description={
            filters.narrowed
              ? "Nothing matches this search and these filters. Try fewer words or another technician."
              : `There are no ${segmentTitle(segment).toLowerCase()} right now.`
          }
          icon={SearchXIcon}
          title="No jobs match"
        />
      </SectionCard>
    );
  } else if (filters.view === "list") {
    content = <JobsList rows={inSegment} showModule={showModule} />;
  } else if (filters.view === "table") {
    content = <JobsTable rows={inSegment} showModule={showModule} title={segmentTitle(segment)} />;
  } else if (statuses.length === 0) {
    content = (
      <SectionCard>
        <EmptyState
          action={
            <Button onClick={() => filters.setView("table")} size="sm" variant="outline">
              <TableIcon aria-hidden="true" />
              Show in the table
            </Button>
          }
          compact
          description="Cancelled work leaves the board. The table still lists it, with its costs to date."
          icon={HammerIcon}
          title="Cancelled jobs aren’t on the board"
        />
      </SectionCard>
    );
  } else {
    content = (
      <JobsBoard
        onViewAll={filters.showInTable}
        rows={filtered}
        showModule={showModule}
        statuses={statuses}
      />
    );
  }

  return (
    <Page className="gap-4 md:gap-4" width="wide">
      <PageHeader
        actions={rows.length > 0 && (
          <div className="flex w-full min-w-0 items-center gap-2">
            <SearchInput
              className="min-w-0 flex-1 sm:w-52 sm:flex-none"
              onChange={filters.setQuery}
              placeholder="Search jobs"
              value={filters.query}
            />
            <JobsViewToggle filters={filters} />
          </div>
        )}
        description={describe(stats, rows.length)}
        title="Jobs"
      />
      <JobsStats stats={stats} />
      {rows.length > 0 && (
        <JobsToolbar counts={filteredCounts} filters={filters} rows={rows} total={filtered.length} />
      )}
      {/* A steady wrapper: the page entrance plays once, and switching views or filters swaps content instantly. */}
      <div className="min-w-0">{content}</div>
    </Page>
  );
}

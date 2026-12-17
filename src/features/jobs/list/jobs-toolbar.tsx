import { ListIcon, SquareKanbanIcon, TableIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { ModuleDot } from "@/components/shared/module-badge";
import { FilterChips, FilterSelect, Toolbar, ViewToggle } from "@/components/shared/toolbar";
import { JOB_STATUS } from "@/data/labels";
import { useEnabledModules } from "@/store";
import type { JobStatus, ModuleId } from "@/types";
import type { JobRow, JobStats } from "../lib/rows";
import type { JobSegment, JobsFilters, JobsView } from "./use-jobs-filters";

const VIEWS: { value: JobsView; label: string; icon: typeof TableIcon }[] = [
  { value: "list", label: "List", icon: ListIcon },
  { value: "board", label: "Board", icon: SquareKanbanIcon },
  { value: "table", label: "Table", icon: TableIcon },
];

export function JobsViewToggle({ filters }: { filters: JobsFilters }): ReactElement {
  return <ViewToggle className="shrink-0" onChange={filters.setView} options={VIEWS} value={filters.view} />;
}

const SEGMENT_STATUSES: readonly JobStatus[] = ["scheduled", "in_progress", "on_hold", "completed", "invoiced"];

export interface JobsToolbarProps {
  filters: JobsFilters;
  /** Counts per status, after search, industry and technician. */
  counts: JobStats["counts"];
  total: number;
  /** Every job, for the technician filter's options. */
  rows: readonly JobRow[];
}

export function JobsToolbar({ filters, counts, total, rows }: JobsToolbarProps): ReactElement {
  const modules = useEnabledModules();

  const segments = useMemo(() => {
    const options: { value: JobSegment; label: string; count: number }[] = [
      { value: "all", label: "All", count: total },
      { value: "active", label: "Active", count: counts.scheduled + counts.in_progress + counts.on_hold },
      ...SEGMENT_STATUSES.map((status) => ({ value: status, label: JOB_STATUS[status].label, count: counts[status] })),
    ];
    // Cancelled work only earns a chip once there is some (or it is the chosen segment).
    if (counts.cancelled > 0 || filters.segment === "cancelled") {
      options.push({ value: "cancelled", label: JOB_STATUS.cancelled.label, count: counts.cancelled });
    }
    return options;
  }, [counts, total, filters.segment]);

  const techOptions = useMemo(() => {
    const leads = new Map<string, string>();
    for (const row of rows) if (row.leadTech) leads.set(row.leadTech.id, row.leadTech.name);
    return [...leads].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  }, [rows]);

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3" data-testid="jobs-toolbar">
      <FilterChips
        className="max-sm:mask-fade-x"
        onChange={filters.setSegment}
        options={segments}
        value={filters.segment}
      />
      <Toolbar className="empty:hidden">
        {modules.length > 1 && (
          <FilterSelect<ModuleId>
            allLabel="All"
            label="Industry"
            onChange={filters.setModuleId}
            options={modules.map((m) => ({ value: m.id, label: m.name, icon: <ModuleDot moduleId={m.id} /> }))}
            value={filters.moduleId}
          />
        )}
        {techOptions.length > 1 && (
          <FilterSelect<string>
            allLabel="Anyone"
            label="Lead tech"
            onChange={filters.setTechId}
            options={techOptions}
            value={filters.techId}
          />
        )}
      </Toolbar>
    </div>
  );
}

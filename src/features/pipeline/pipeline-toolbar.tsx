import { ListIcon, SlidersHorizontalIcon, SquareKanbanIcon, XIcon } from "lucide-react";
import { memo, type ReactElement, useId, useMemo, useState } from "react";
import { ModuleDot } from "@/components/shared/module-badge";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { ToneDot } from "@/components/shared/status-badge";
import { type FilterOption, FilterSelect, SearchInput, Toolbar, ViewToggle } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { LEAD_SOURCE, PRIORITY } from "@/data/labels";
import { useIsMobile } from "@/hooks/use-media-query";
import { number, plural } from "@/lib/format";
import { useEnabledModules, useWorkspaceSlice } from "@/store";
import type { LeadSource, ModuleId, Priority } from "@/types";
import { NO_FILTERS, type PipelineFilters } from "./lib/selectors";
import type { FilterState } from "./lib/use-pipeline-data";

export type PipelineView = "board" | "list";

const VIEWS = [
  { value: "board" as const, label: "Board", icon: SquareKanbanIcon },
  { value: "list" as const, label: "List", icon: ListIcon },
];

/** Board / list. Lives in the page header on wider screens and in the toolbar row on phones. */
export function PipelineViewToggle({
  value,
  onChange,
  className,
}: {
  value: PipelineView;
  onChange: (view: PipelineView) => void;
  className?: string;
}): ReactElement {
  return <ViewToggle className={className} onChange={onChange} options={VIEWS} value={value} />;
}

const PRIORITIES = Object.keys(PRIORITY) as Priority[];
const SOURCES = Object.keys(LEAD_SOURCE) as LeadSource[];

export interface FilterOptions {
  /** Empty for a single-module company: the filter would say nothing. */
  modules: FilterOption<ModuleId>[];
  owners: FilterOption<string>[];
  priorities: FilterOption<Priority>[];
  sources: FilterOption<LeadSource>[];
}

/** The toolbar's menus. Called by the page, so the memoised toolbar does not subscribe to the workspace itself. */
export function useFilterOptions(): FilterOptions {
  const modules = useEnabledModules();
  const team = useWorkspaceSlice("team");
  const leads = useWorkspaceSlice("leads");
  // Who owns leads, as a key, so moving a card does not rebuild the menus.
  const ownerKey = useMemo(() => [...new Set(leads.map((lead) => lead.ownerId))].sort().join(","), [leads]);
  return useMemo(() => {
    const ownerIds = new Set(ownerKey.split(","));
    return {
      modules:
        modules.length > 1
          ? modules.map((module) => ({ value: module.id, label: module.name, icon: <ModuleDot moduleId={module.id} /> }))
          : [],
      owners: team
        .filter((member) => ownerIds.has(member.id))
        .toSorted((a, b) => a.name.localeCompare(b.name))
        .map((member) => ({ value: member.id, label: member.name })),
      priorities: PRIORITIES.map((priority) => ({
        value: priority,
        label: PRIORITY[priority].label,
        icon: <ToneDot tone={PRIORITY[priority].tone} />,
      })),
      sources: SOURCES.map((source) => ({ value: source, label: LEAD_SOURCE[source] })),
    };
  }, [modules, team, ownerKey]);
}

/** Filters set besides the search. */
function activeFilterCount(filters: PipelineFilters): number {
  return (["moduleId", "ownerId", "priority", "source"] as const).filter((key) => filters[key] !== NO_FILTERS[key]).length;
}

interface FilterFieldsProps extends Pick<FilterState, "filters" | "setFilter"> {
  options: FilterOptions;
  className?: string;
}

function FilterFields({ filters, setFilter, options, className }: FilterFieldsProps): ReactElement {
  return (
    <>
      {options.modules.length > 0 && (
        <FilterSelect
          allLabel="All"
          className={className}
          label="Industry"
          onChange={(value) => setFilter("moduleId", value)}
          options={options.modules}
          value={filters.moduleId}
        />
      )}
      <FilterSelect
        allLabel="Anyone"
        className={className}
        label="Owner"
        onChange={(value) => setFilter("ownerId", value)}
        options={options.owners}
        value={filters.ownerId}
      />
      <FilterSelect
        allLabel="Any"
        className={className}
        label="Priority"
        onChange={(value) => setFilter("priority", value)}
        options={options.priorities}
        value={filters.priority}
      />
      <FilterSelect
        allLabel="Any"
        className={className}
        label="Source"
        onChange={(value) => setFilter("source", value)}
        options={options.sources}
        value={filters.source}
      />
    </>
  );
}

function HideClosedSwitch({ checked, onCheckedChange }: { checked: boolean; onCheckedChange: (next: boolean) => void }): ReactElement {
  const id = useId();
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Switch checked={checked} id={id} onCheckedChange={onCheckedChange} />
      <Label
        className="cursor-pointer whitespace-nowrap font-normal text-muted-foreground"
        htmlFor={id}
        title="Hide won and lost leads"
      >
        Hide closed
      </Label>
    </div>
  );
}

export interface PipelineToolbarProps extends FilterState {
  options: FilterOptions;
  view: PipelineView;
  onViewChange: (view: PipelineView) => void;
  hideClosed: boolean;
  onHideClosedChange: (hide: boolean) => void;
  /** Leads matching search and filters — the phone sheet's "Show N leads". */
  resultCount: number;
}

/**
 * Search, filters, "Hide closed" and the board / list switch. Phones
 * keep one row — search, a Filters button with a count, the switch — and the
 * filters open in a bottom sheet, so the board keeps its height.
 */
export const PipelineToolbar = memo(function PipelineToolbar({
  filters,
  setFilter,
  reset,
  options,
  view,
  onViewChange,
  hideClosed,
  onHideClosedChange,
  resultCount,
}: PipelineToolbarProps): ReactElement {
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  const count = activeFilterCount(filters);

  const search = (
    <SearchInput
      className="flex-[1_1_10rem] md:w-56 md:flex-none"
      onChange={(query) => setFilter("query", query)}
      placeholder="Search leads"
      value={filters.query}
    />
  );

  if (isMobile) {
    return (
      <Toolbar className="flex-nowrap">
        {search}
        <Button
          aria-label={count > 0 ? `Filters, ${count} on` : "Filters"}
          className="shrink-0"
          data-testid="pipeline-filters"
          onClick={() => setSheetOpen(true)}
          variant="outline"
        >
          <SlidersHorizontalIcon aria-hidden="true" />
          {count + (hideClosed ? 1 : 0) > 0 && (
            <span className="nums -me-1 inline-flex size-5 items-center justify-center rounded-full bg-primary font-medium text-[11px] text-primary-foreground">
              {number(count + (hideClosed ? 1 : 0))}
            </span>
          )}
        </Button>
        <PipelineViewToggle className="shrink-0" onChange={onViewChange} value={view} />
        <ResponsiveSheet
          className="flex flex-col gap-3"
          footer={
            <>
              <Button
                disabled={count === 0 && !hideClosed}
                onClick={() => {
                  reset();
                  onHideClosedChange(false);
                }}
                variant="ghost"
              >
                Clear all
              </Button>
              <Button onClick={() => setSheetOpen(false)}>Show {plural(resultCount, "lead")}</Button>
            </>
          }
          onOpenChange={setSheetOpen}
          open={sheetOpen}
          title="Filters"
        >
          <FilterFields className="w-full max-w-none" filters={filters} options={options} setFilter={setFilter} />
          <div className="pt-2">
            <HideClosedSwitch checked={hideClosed} onCheckedChange={onHideClosedChange} />
          </div>
        </ResponsiveSheet>
      </Toolbar>
    );
  }

  return (
    <Toolbar>
      <FilterFields filters={filters} options={options} setFilter={setFilter} />
      {(count > 0 || filters.query.trim() !== "") && (
        <Button className="text-muted-foreground" onClick={reset} size="sm" variant="ghost">
          <XIcon aria-hidden="true" />
          Clear
        </Button>
      )}
      <div className="ms-auto flex items-center ps-2">
        <HideClosedSwitch checked={hideClosed} onCheckedChange={onHideClosedChange} />
      </div>
    </Toolbar>
  );
});

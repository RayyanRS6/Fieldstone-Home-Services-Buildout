import { SearchXIcon, WorkflowIcon, XIcon } from "lucide-react";
import { type ReactElement, useId, useMemo } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageSection } from "@/components/shared/page";
import { FilterChips, SearchInput, Toolbar } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { AUTOMATION_CATEGORY } from "@/data/labels";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AutomationCategory } from "@/types";
import { AutomationRow, ROW_GRID } from "./automation-row";
import { NODE_BY_ID } from "./lifecycle";
import { CATEGORY_ORDER } from "./meta";
import { DEFAULT_FILTERS, hasActiveFilters, type ListFilters, matchesFilters } from "./selectors";
import type { AutomationView } from "./use-automations";

export interface AutomationListProps {
  views: readonly AutomationView[];
  /** GoHighLevel can run workflows right now. */
  live: boolean;
  filters: ListFilters;
  onFiltersChange: (filters: ListFilters) => void;
  onOpen: (automationId: string) => void;
  onToggle: (automationId: string) => void;
}

export function AutomationList({ views, live, filters, onFiltersChange, onOpen, onToggle }: AutomationListProps): ReactElement {
  const pausedSwitchId = useId();
  const visible = useMemo(() => views.filter((view) => matchesFilters(view.automation, filters)), [views, filters]);
  const categories = useMemo(() => {
    // Each chip counts what it would show with the other filters as they are.
    const pool = views.filter((view) => matchesFilters(view.automation, filters, true));
    const count = (category: AutomationCategory): number =>
      pool.filter((view) => view.automation.category === category).length;
    return [
      { value: "all" as const, label: "All", count: pool.length },
      ...CATEGORY_ORDER.map((category) => ({ value: category, label: AUTOMATION_CATEGORY[category], count: count(category) })),
    ];
  }, [views, filters]);

  const on = views.filter((view) => view.automation.enabled).length;
  const update = (patch: Partial<ListFilters>): void => onFiltersChange({ ...filters, ...patch });
  const node = filters.node ? NODE_BY_ID[filters.node] : undefined;
  const NodeIcon = node?.icon;

  return (
    <PageSection
      description={
        views.length > 0
          ? `${number(on)} on · ${number(views.length - on)} paused · each one is a workflow in GoHighLevel`
          : undefined
      }
      title="Workflows"
    >
      <Toolbar className="gap-y-3">
        <FilterChips
          className="w-full max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:px-4 max-sm:mask-fade-x sm:w-auto"
          onChange={(category) => update({ category })}
          options={categories}
          value={filters.category}
        />
        <div className="flex w-full min-w-0 items-center gap-4 lg:ms-auto lg:w-auto">
          <SearchInput
            className="min-w-0 flex-1 sm:w-60 sm:flex-none"
            onChange={(query) => update({ query })}
            placeholder="Search workflows"
            value={filters.query}
          />
          <label
            className="flex h-9 shrink-0 cursor-pointer select-none items-center gap-2.5 whitespace-nowrap text-sm max-sm:ms-auto sm:h-8"
            htmlFor={pausedSwitchId}
          >
            <Switch
              checked={filters.showPaused}
              id={pausedSwitchId}
              onCheckedChange={(showPaused) => update({ showPaused })}
            />
            Show paused
          </label>
        </div>
      </Toolbar>

      {node && NodeIcon && (
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground text-sm">
          <span>Workflows that start at</span>
          <Button
            aria-label={`Clear the step filter: ${node.label}`}
            className="rounded-full before:rounded-full"
            onClick={() => update({ node: null })}
            size="sm"
            variant="outline"
          >
            <NodeIcon aria-hidden="true" />
            {node.label}
            <XIcon aria-hidden="true" className="text-muted-foreground" />
          </Button>
        </div>
      )}

      <div className="@container min-w-0">
        {visible.length > 0 ? (
          <>
            <div
              aria-hidden="true"
              className={cn("hidden px-5 pb-2 font-medium text-muted-foreground text-xs @[56rem]:grid", ROW_GRID)}
            >
              <span className="col-span-2">Workflow</span>
              <span>Trigger and steps</span>
              <span>Runs</span>
              <span>Success</span>
              <span>Last run</span>
              <span className="text-end">On</span>
            </div>
            <ul aria-label="Workflows" className="flex flex-col gap-2">
              {visible.map((view, index) => (
                <AutomationRow
                  index={index}
                  key={view.automation.id}
                  live={live}
                  onOpen={onOpen}
                  onToggle={onToggle}
                  view={view}
                />
              ))}
            </ul>
          </>
        ) : views.length === 0 ? (
          <EmptyState
            description="Follow-ups, reminders and review requests appear here once their workflows are set up in GoHighLevel."
            icon={WorkflowIcon}
            title="No workflows yet"
          />
        ) : node && !hasActiveFilters({ ...filters, node: null }) ? (
          <EmptyState
            action={
              <Button onClick={() => update({ node: null })} size="sm" variant="outline">
                Show all steps
              </Button>
            }
            compact
            description="Nothing listens to this step yet. A workflow built for it in GoHighLevel shows up here."
            icon={node.icon}
            title={`No workflow starts at “${node.label}”`}
          />
        ) : (
          <EmptyState
            action={
              <Button onClick={() => onFiltersChange(DEFAULT_FILTERS)} size="sm" variant="outline">
                Clear filters
              </Button>
            }
            compact
            description="Try another search, category or step, or show paused workflows."
            icon={SearchXIcon}
            title="No workflows match"
          />
        )}
      </div>
    </PageSection>
  );
}

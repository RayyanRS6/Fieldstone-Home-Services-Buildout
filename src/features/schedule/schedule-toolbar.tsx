import { CalendarRangeIcon, Columns3Icon, ListIcon, XIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ModuleDot } from "@/components/shared/module-badge";
import { FilterSelect, Toolbar, ViewToggle } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import type { AppointmentType, IndustryModule, ModuleId, TeamMember } from "@/types";
import { isFiltered, NO_FILTERS, type ScheduleFilters } from "./selectors";
import { TechnicianFilter } from "./technician-filter";
import type { ScheduleView } from "./use-schedule-params";

const TYPES: AppointmentType[] = ["site_visit", "job", "maintenance", "follow_up"];

const TYPE_OPTIONS = TYPES.map((value) => {
  const Icon = APPOINTMENT_KIND_ICON[value];
  return {
    value,
    label: APPOINTMENT_TYPE[value].label,
    icon: <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />,
  };
});

const VIEW_OPTIONS = [
  { value: "day" as const, label: "Day", icon: Columns3Icon },
  { value: "week" as const, label: "Week", icon: CalendarRangeIcon },
  { value: "list" as const, label: "List", icon: ListIcon },
];

export interface ScheduleToolbarProps {
  /** Everyone the team filter offers. */
  people: readonly TeamMember[];
  /** The company's activated modules; the trade filter only shows for two or more. */
  modules: readonly IndustryModule[];
  filters: ScheduleFilters;
  onFiltersChange: (filters: ScheduleFilters) => void;
  view: ScheduleView;
  onViewChange: (view: ScheduleView) => void;
}

/** Who, what kind, which trade — and how to look at it. */
export function ScheduleToolbar({
  people,
  modules,
  filters,
  onFiltersChange,
  view,
  onViewChange,
}: ScheduleToolbarProps): ReactElement {
  return (
    <Toolbar>
      <TechnicianFilter
        onChange={(memberIds) => onFiltersChange({ ...filters, memberIds })}
        people={people}
        value={filters.memberIds}
      />
      <FilterSelect<AppointmentType>
        allLabel="All"
        label="Type"
        onChange={(type) => onFiltersChange({ ...filters, type })}
        options={TYPE_OPTIONS}
        value={filters.type}
      />
      {modules.length > 1 && (
        <FilterSelect<ModuleId>
          allLabel="All"
          label="Trade"
          onChange={(moduleId) => onFiltersChange({ ...filters, moduleId })}
          options={modules.map((module) => ({
            value: module.id,
            label: module.name,
            icon: <ModuleDot moduleId={module.id} />,
          }))}
          value={filters.moduleId}
        />
      )}
      {isFiltered(filters) && (
        <Button
          className="text-muted-foreground hover:text-foreground"
          onClick={() => onFiltersChange(NO_FILTERS)}
          size="sm"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
          Clear
        </Button>
      )}
      <ViewToggle className="ms-auto" onChange={onViewChange} options={VIEW_OPTIONS} value={view} />
    </Toolbar>
  );
}

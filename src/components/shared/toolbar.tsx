import { type LucideIcon, SearchIcon, XIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useRef } from "react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface ToolbarProps {
  children: ReactNode;
  className?: string;
}

/**
 * A wrapping row of filters. Items line up from the left; push a trailing
 * group to the right with `ml-auto`.
 *
 * @example
 * <Toolbar>
 *   <SearchInput value={query} onChange={setQuery} placeholder="Search jobs" />
 *   <FilterSelect label="Status" value={status} onChange={setStatus} options={statusOptions} allLabel="All" />
 *   <ViewToggle className="ml-auto" value={view} onChange={setView} options={views} />
 * </Toolbar>
 *
 * // Tight widths: the search flexes (never under 12rem) and shares the first row with the toggle on
 * // phones, where the filters wrap to a second row; from `lg` it goes back to a fixed 16rem.
 * <Toolbar>
 *   <SearchInput className="flex-[1_1_12rem] lg:w-64 lg:flex-none" … />
 *   <ViewToggle className="sm:order-last sm:ml-auto" … />
 *   <FilterSelect … />
 * </Toolbar>
 */
export function Toolbar({ children, className }: ToolbarProps): ReactElement {
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)} data-slot="toolbar">
      {children}
    </div>
  );
}

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Also used as the accessible name. */
  placeholder?: string;
  /** Width lives here: full width on phones and 16rem from `sm` up by default. */
  className?: string;
  autoFocus?: boolean;
}

/**
 * Search field with a leading icon and a clear button once it has text.
 *
 * @example
 * <SearchInput value={query} onChange={setQuery} placeholder="Search customers" />
 */
export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
  className,
  autoFocus = false,
}: SearchInputProps): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <InputGroup className={cn("w-full sm:w-64", className)}>
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        aria-label={placeholder}
        autoFocus={autoFocus}
        onValueChange={(next) => onChange(next)}
        placeholder={placeholder}
        ref={inputRef}
        type="search"
        value={value}
      />
      {value !== "" && (
        <InputGroupAddon align="inline-end">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="Clear search"
                  onClick={() => {
                    onChange("");
                    // Keep typing where you were: the button unmounts once the field is empty.
                    inputRef.current?.focus();
                  }}
                  size="icon-xs"
                  variant="ghost"
                />
              }
            >
              <XIcon />
            </TooltipTrigger>
            <TooltipPopup>Clear search</TooltipPopup>
          </Tooltip>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}

export interface FilterOption<V extends string> {
  value: V;
  label: string;
  /** Small leading glyph, e.g. `<ModuleDot />` or a status dot. */
  icon?: ReactNode;
}

interface FilterSelectBaseProps<V extends string> {
  /** Shown before the value in the trigger: "Status: In progress". */
  label: string;
  options: FilterOption<V>[];
  className?: string;
}

interface FilterSelectExactProps<V extends string> extends FilterSelectBaseProps<V> {
  value: V;
  onChange: (value: V) => void;
  allLabel?: undefined;
}

interface FilterSelectWithAllProps<V extends string> extends FilterSelectBaseProps<V> {
  value: V | "all";
  onChange: (value: V | "all") => void;
  /** Prepends an option with the value "all" and this label ("All", "Anyone", "Any stage"). */
  allLabel: string;
}

export type FilterSelectProps<V extends string> = FilterSelectExactProps<V> | FilterSelectWithAllProps<V>;

/**
 * Compact select for one filter; the trigger reads "Label: Value". With
 * `allLabel` the value type widens to `V | "all"`.
 *
 * @example
 * const STATUSES: JobStatus[] = ["scheduled", "in_progress", "on_hold", "completed"];
 * const [status, setStatus] = useState<JobStatus | "all">("all");
 * <FilterSelect
 *   label="Status"
 *   value={status}
 *   onChange={setStatus}
 *   allLabel="All"
 *   options={STATUSES.map((value) => ({ value, label: JOB_STATUS[value].label }))}
 * />
 *
 * // Without `allLabel` it is a plain choice: <FilterSelect label="Period" value={period} onChange={setPeriod} options={…} />
 */
export function FilterSelect<V extends string>(props: FilterSelectProps<V>): ReactElement {
  const { label, options, className } = props;
  const items: FilterOption<V | "all">[] =
    props.allLabel === undefined ? options : [{ value: "all", label: props.allLabel }, ...options];
  const current = items.find((item) => item.value === props.value);

  const handleChange = (next: V | "all" | null): void => {
    if (next === null) return;
    if (props.allLabel !== undefined) props.onChange(next);
    else if (next !== "all") props.onChange(next);
  };

  return (
    <Select<V | "all"> onValueChange={handleChange} value={props.value}>
      {/* A combobox takes no name from its text: say what it filters and what it is set to. */}
      <SelectTrigger aria-label={`${label}: ${current?.label ?? ""}`} className={cn("w-auto min-w-0 max-w-full", className)}>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-muted-foreground">{label}:</span>
          <SelectValue className="flex min-w-0 items-center gap-1.5 font-medium">
            {() => (
              <>
                {current?.icon}
                <span className="truncate">{current?.label}</span>
              </>
            )}
          </SelectValue>
        </span>
      </SelectTrigger>
      {/* Opens below the trigger: with a "Label:" prefix the macOS-style item overlay would not line up. */}
      <SelectPopup alignItemWithTrigger={false}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.icon ? (
              <span className="flex items-center gap-2">
                {item.icon}
                {item.label}
              </span>
            ) : (
              item.label
            )}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

export interface FilterChipsProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  options: { value: V; label: string; count?: number }[];
  className?: string;
}

/**
 * Single-select pills for the main segments of a list ("All · Open · Won · Lost").
 * Scrolls sideways on phones, wraps from `sm` up.
 *
 * @example
 * <FilterChips
 *   value={segment}
 *   onChange={setSegment}
 *   options={[
 *     { value: "all", label: "All", count: leads.length },
 *     { value: "open", label: "Open", count: open.length },
 *   ]}
 * />
 */
export function FilterChips<V extends string>({
  value,
  onChange,
  options,
  className,
}: FilterChipsProps<V>): ReactElement {
  return (
    <div
      // The padding (cancelled by the margin) keeps focus rings from being clipped by the scroll container.
      className={cn("no-scrollbar flex w-fit min-w-0 max-w-full items-center gap-0.5 overflow-x-auto rounded-xl bg-muted p-1 sm:flex-wrap", className)}
      data-slot="filter-chips"
      role="group"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Button
            aria-pressed={active}
            className={cn(
              "shrink-0 rounded-lg before:rounded-lg focus-visible:ring-inset",
              active ? "bg-card text-foreground shadow-xs ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
            )}
            key={option.value}
            onClick={() => onChange(option.value)}
            size="sm"
            variant="ghost"
          >
            {option.label}
            {option.count !== undefined && (
              // Quieter than the label by weight (and a touch of opacity on the selected tab), never below readable contrast.
              <span className={cn("nums font-normal text-xs", active && "opacity-72")}>{number(option.count)}</span>
            )}
          </Button>
        );
      })}
    </div>
  );
}

export interface ViewToggleProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  options: { value: V; label: string; icon: LucideIcon }[];
  className?: string;
}

/**
 * Icon-only segmented control for switching the layout of the same data
 * (board / list / calendar). Each option has a tooltip and an accessible name.
 *
 * @example
 * <ViewToggle
 *   value={view}
 *   onChange={setView}
 *   options={[
 *     { value: "board", label: "Board", icon: SquareKanbanIcon },
 *     { value: "list", label: "List", icon: ListIcon },
 *   ]}
 * />
 */
export function ViewToggle<V extends string>({
  value,
  onChange,
  options,
  className,
}: ViewToggleProps<V>): ReactElement {
  return (
    <SegmentedControl aria-label="View" className={className} role="group">
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <Tooltip key={option.value}>
            <TooltipTrigger
              render={
                <SegmentedControlItem
                  aria-label={option.label}
                  aria-pressed={active}
                  // On touch screens each option is 44px wide, and an invisible hit area makes it 44px tall.
                  className="w-8.5 px-0 pointer-coarse:w-11 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2 sm:w-7.5"
                  // The segmented control's sliding indicator tracks whichever item carries data-pressed.
                  data-pressed={active ? "" : undefined}
                  onClick={() => onChange(option.value)}
                />
              }
            >
              <Icon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipPopup>{option.label}</TooltipPopup>
          </Tooltip>
        );
      })}
    </SegmentedControl>
  );
}

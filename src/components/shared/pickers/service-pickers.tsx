import { CheckIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useEffect, useId, useMemo } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { RadioGroupPrimitive, RadioPrimitive } from "@/components/ui/radio-group";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { describeScope, type ModuleCatalog } from "@/lib/catalog";
import { money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCatalog } from "@/store";
import type { JobType, ModuleId } from "@/types";
import { PickerSelectPopup, PickerValue } from "./parts";

/** Muted trigger text while nothing is chosen (or nothing can be yet). */
function Placeholder({ children }: { children: ReactNode }): ReactElement {
  return <span className="text-muted-foreground/72">{children}</span>;
}

/* ── module ────────────────────────────────────────────────────────────── */

function scopeLine(entry: ModuleCatalog): string {
  return entry.scoped ? describeScope(entry) : plural(entry.categories.length, "service");
}

export interface ModulePickerProps {
  value: ModuleId | undefined;
  onChange: (moduleId: ModuleId) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Choose one of the company's activated industry modules, as tiles. A company
 * with a single module has nothing to choose: the picker renders nothing and
 * selects that module for you.
 *
 * @example
 * const [moduleId, setModuleId] = useState<ModuleId>();
 * <ModulePicker value={moduleId} onChange={(next) => { setModuleId(next); setCategory(undefined); }} />
 */
export function ModulePicker({ value, onChange, disabled, className }: ModulePickerProps): ReactElement | null {
  const { modules } = useCatalog();
  const only = modules.length === 1 ? modules[0].module.id : undefined;
  const id = useId();

  useEffect(() => {
    if (only !== undefined && value !== only) onChange(only);
  }, [only, value, onChange]);

  if (modules.length <= 1) return null;

  return (
    <RadioGroupPrimitive<ModuleId | null>
      aria-label="Trade"
      className={cn("grid w-full grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2", className)}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      // null, not undefined, while nothing is chosen: the group stays controlled from the first render.
      value={value ?? null}
    >
      {modules.map((entry) => (
        <RadioPrimitive.Root
          // Each tile names itself (and describes its scope): inside a FormField, Base UI would otherwise
          // label every radio with the field's label — "Trade", "Trade", "Trade".
          aria-describedby={`${id}-${entry.module.id}-scope`}
          aria-labelledby={`${id}-${entry.module.id}`}
          className="flex min-h-14 cursor-pointer select-none items-center gap-3 rounded-xl border bg-background p-3 text-start outline-none transition-[background-color,border-color,box-shadow,scale] duration-200 ease-(--ease-out-quint) hover:bg-accent/60 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/24 active:scale-[0.98] data-checked:border-primary/40 data-checked:bg-accent/60 data-disabled:pointer-events-none data-disabled:opacity-64 dark:bg-input/32"
          key={entry.module.id}
          value={entry.module.id}
        >
          {/* The check sits on the icon's corner, like a presence dot, so narrow tiles keep the whole name. */}
          <span className="relative shrink-0">
            <ModuleIcon moduleId={entry.module.id} />
            <RadioPrimitive.Indicator className="absolute -end-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background">
              <CheckIcon aria-hidden="true" className="size-2.5" strokeWidth={3.5} />
            </RadioPrimitive.Indicator>
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium text-sm leading-5" id={`${id}-${entry.module.id}`}>
              {entry.module.name}
            </span>
            <span className="line-clamp-2 text-muted-foreground text-xs leading-4" id={`${id}-${entry.module.id}-scope`}>
              {scopeLine(entry)}
            </span>
          </span>
        </RadioPrimitive.Root>
      ))}
    </RadioGroupPrimitive>
  );
}

/* ── service category ──────────────────────────────────────────────────── */

export interface ServiceCategoryPickerProps {
  /** The module whose categories to offer. Disabled until there is one. */
  moduleId: ModuleId | undefined;
  /** Category NAME — leads and jobs store the name, not the id. */
  value: string | undefined;
  onChange: (categoryName: string) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Choose a service category of a module, from what the company sells (its
 * service scope, minus categories it switched off). When there is exactly one
 * — Luxe's renovation module only offers "Bathroom remodels" — it is selected for you.
 * Reset the category yourself when the module changes.
 *
 * @example
 * <ServiceCategoryPicker id="service" moduleId={moduleId} value={category} onChange={setCategory} />
 */
export function ServiceCategoryPicker({
  moduleId,
  value,
  onChange,
  disabled,
  className,
  id,
}: ServiceCategoryPickerProps): ReactElement {
  const catalog = useCatalog();
  const categories = useMemo(
    () => (moduleId ? (catalog.byModule[moduleId]?.categories ?? []) : []),
    [catalog, moduleId],
  );
  const only = categories.length === 1 ? categories[0].name : undefined;

  useEffect(() => {
    if (only !== undefined && value !== only) onChange(only);
  }, [only, value, onChange]);

  const placeholder = !moduleId
    ? "Choose a trade first"
    : categories.length === 0
      ? "No services offered"
      : "Select a service";

  return (
    <Select<string>
      disabled={disabled || categories.length === 0}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      value={value ?? null}
    >
      <SelectTrigger className={className} id={id}>
        <SelectValue>
          {(current: string | null) => (current ? current : <Placeholder>{placeholder}</Placeholder>)}
        </SelectValue>
      </SelectTrigger>
      <PickerSelectPopup>
        {categories.map((category) => (
          <SelectItem key={category.id} value={category.name}>
            {category.name}
          </SelectItem>
        ))}
      </PickerSelectPopup>
    </Select>
  );
}

/* ── job type ──────────────────────────────────────────────────────────── */

/** "$7,900–$19,500" — what a job type typically sells for. */
function priceRange(jobType: JobType): string {
  return jobType.priceFrom === jobType.priceTo
    ? money(jobType.priceFrom)
    : `${money(jobType.priceFrom)}–${money(jobType.priceTo)}`;
}

export interface JobTypePickerProps {
  moduleId: ModuleId | undefined;
  /** The service category NAME the job types belong to. Disabled until there is one. */
  categoryName: string | undefined;
  /** Job type NAME. */
  value: string | undefined;
  onChange: (jobTypeName: string) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Choose a job type of a service category, with its typical price range as a hint.
 *
 * @example
 * <JobTypePicker moduleId={moduleId} categoryName={category} value={jobType} onChange={setJobType} />
 */
export function JobTypePicker({
  moduleId,
  categoryName,
  value,
  onChange,
  disabled,
  className,
  id,
}: JobTypePickerProps): ReactElement {
  const catalog = useCatalog();
  const jobTypes = useMemo(
    () =>
      (moduleId ? catalog.byModule[moduleId]?.categories : undefined)?.find(
        (category) => category.name === categoryName,
      )?.jobTypes ?? [],
    [catalog, moduleId, categoryName],
  );
  const byName = useMemo(() => new Map(jobTypes.map((jobType) => [jobType.name, jobType])), [jobTypes]);

  const placeholder = !categoryName
    ? "Choose a service first"
    : jobTypes.length === 0
      ? "No job types for this service"
      : "Select a job type";

  return (
    <Select<string>
      disabled={disabled || jobTypes.length === 0}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      value={value ?? null}
    >
      <SelectTrigger className={className} id={id}>
        <SelectValue>
          {(current: string | null) => {
            if (!current) return <Placeholder>{placeholder}</Placeholder>;
            const jobType = byName.get(current);
            return <PickerValue hint={jobType ? priceRange(jobType) : undefined}>{current}</PickerValue>;
          }}
        </SelectValue>
      </SelectTrigger>
      <PickerSelectPopup>
        {jobTypes.map((jobType) => (
          <SelectItem key={jobType.id} value={jobType.name}>
            <span className="flex items-center gap-4">
              <span className="min-w-0 flex-1 truncate">{jobType.name}</span>
              <span className="shrink-0 text-muted-foreground text-xs nums">{priceRange(jobType)}</span>
            </span>
          </SelectItem>
        ))}
      </PickerSelectPopup>
    </Select>
  );
}

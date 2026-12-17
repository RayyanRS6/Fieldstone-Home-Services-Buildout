import { LockIcon } from "lucide-react";
import { type ReactElement, useId } from "react";
import { Switch } from "@/components/ui/switch";
import { moneyCompact, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JobType, ServiceCategory } from "@/types";

/** "8 h" · "45 min" · "3 days" for long remodels (8-hour crew days). */
function typicalTime(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours >= 40) return plural(Math.round(hours / 8), "day");
  return `${hours} h`;
}

function JobTypeChip({ jobType }: { jobType: JobType }): ReactElement {
  return (
    // Chips on wider screens; on phones a tidy full-width list with the price range to the right.
    <li className="inline-flex min-w-0 max-w-full flex-wrap items-baseline gap-x-1.5 rounded-md bg-muted/72 px-2 py-1 text-xs leading-4 max-sm:flex max-sm:w-full max-sm:flex-nowrap max-sm:justify-between max-sm:gap-x-3 max-sm:py-1.5 dark:bg-muted/56">
      <span className="min-w-0">{jobType.name}</span>
      <span className="nums shrink-0 whitespace-nowrap text-muted-foreground">
        {moneyCompact(jobType.priceFrom)}–{moneyCompact(jobType.priceTo)} · {typicalTime(jobType.typicalHours)}
      </span>
    </li>
  );
}

interface CategoryRowProps {
  category: ServiceCategory;
  offered: boolean;
  onToggle: () => void;
}

/** One granted service line with its switch: off hides it from lead forms, pickers, filters and the estimator. */
export function CategoryRow({ category, offered, onToggle }: CategoryRowProps): ReactElement {
  const nameId = useId();
  const descriptionId = useId();
  return (
    <li className="flex min-w-0 flex-col gap-2.5 px-4 py-4 sm:px-5" data-testid="service-category">
      <div className="flex min-w-0 items-start gap-4">
        <div className={cn("min-w-0 flex-1 transition-opacity duration-200", !offered && "opacity-56")}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h4 className="font-medium text-sm leading-5" id={nameId}>
              {category.name}
            </h4>
            {!offered && <span className="text-muted-foreground text-xs">Hidden from forms and your estimator</span>}
          </div>
          <p className="mt-0.5 text-pretty text-[13px] text-muted-foreground leading-5" id={descriptionId}>
            {category.description}
          </p>
        </div>
        <Switch
          aria-describedby={descriptionId}
          aria-labelledby={nameId}
          checked={offered}
          className="mt-0.5"
          data-testid="service-category-switch"
          onCheckedChange={onToggle}
        />
      </div>
      {category.jobTypes.length > 0 && (
        <ul
          aria-label={`${category.name} job types`}
          className={cn("flex flex-wrap gap-1.5 transition-opacity duration-200", !offered && "opacity-56")}
        >
          {category.jobTypes.map((jobType) => (
            <JobTypeChip jobType={jobType} key={jobType.id} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** The module's service lines the platform did not grant — counted, never named, so a narrowed company never sees them. */
export function LockedCategoriesRow({ count, moduleName }: { count: number; moduleName: string }): ReactElement {
  return (
    <li className="flex min-w-0 items-start gap-3 bg-muted/40 px-4 py-3.5 sm:px-5 dark:bg-muted/24">
      <LockIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="font-medium text-sm leading-5">
          {plural(count, `more ${moduleName} service line`)}
        </p>
        <p className="text-muted-foreground text-xs">Not part of your plan — ask your platform admin to add them.</p>
      </div>
    </li>
  );
}

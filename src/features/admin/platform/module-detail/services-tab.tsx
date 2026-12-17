import { type CSSProperties, type ReactElement, useMemo } from "react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { MoneyRange } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { plural } from "@/lib/format";
import type { IndustryModule, JobType, ServiceCategory } from "@/types";

/** "1 hr" · "1.5 hrs" · "16 hrs" */
function hours(value: number): string {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return `${text} ${value === 1 ? "hr" : "hrs"}`;
}

/**
 * Where a job type's price range sits within its category: a track from $0 to
 * the category's highest price, filled across the range in the module colour.
 */
function RangeBar({ low, high, max, color }: { low: number; high: number; max: number; color: string }): ReactElement {
  const start = max > 0 ? (low / max) * 100 : 0;
  const width = max > 0 ? Math.max(((high - low) / max) * 100, 2) : 0;
  return (
    <span aria-hidden="true" className="relative block h-1.5 w-full min-w-16 rounded-full bg-muted">
      <span
        className="absolute inset-y-0 rounded-full bg-(--range)"
        style={{ "--range": color, insetInlineStart: `${start}%`, width: `${width}%` } as CSSProperties}
      />
    </span>
  );
}

function CategoryCard({ category, color }: { category: ServiceCategory; color: string }): ReactElement {
  const max = useMemo(() => Math.max(0, ...category.jobTypes.map((job) => job.priceTo)), [category.jobTypes]);

  const columns = useMemo<DataTableColumn<JobType>[]>(
    () => [
      {
        id: "name",
        header: "Job type",
        cell: (job) => <span className="font-medium">{job.name}</span>,
        sortValue: (job) => job.name,
      },
      {
        id: "hours",
        header: "Typical time",
        cell: (job) => <span className="nums text-muted-foreground">{hours(job.typicalHours)}</span>,
        sortValue: (job) => job.typicalHours,
        align: "right",
        className: "w-28",
      },
      {
        id: "price",
        header: "Price range",
        cell: (job) => (
          <div className="flex items-center gap-3">
            <MoneyRange className="w-36 shrink-0 text-end" high={job.priceTo} low={job.priceFrom} />
            <RangeBar color={color} high={job.priceTo} low={job.priceFrom} max={max} />
          </div>
        ),
        sortValue: (job) => job.priceFrom,
        className: "w-[46%]",
      },
    ],
    [color, max],
  );

  return (
    <SectionCard
      action={<span className="nums text-muted-foreground text-xs">{plural(category.jobTypes.length, "job type")}</span>}
      description={category.description}
      flush
      title={category.name}
    >
      <DataTable
        columns={columns}
        dense
        getRowId={(job) => job.id}
        mobileCard={(job) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-medium text-sm">{job.name}</span>
              <span className="nums shrink-0 text-muted-foreground text-xs">{hours(job.typicalHours)}</span>
            </div>
            <div className="flex items-center gap-3">
              <MoneyRange className="shrink-0 text-muted-foreground text-xs" high={job.priceTo} low={job.priceFrom} />
              <RangeBar color={color} high={job.priceTo} low={job.priceFrom} max={max} />
            </div>
          </div>
        )}
        rows={category.jobTypes}
      />
    </SectionCard>
  );
}

/** The module's service menu: every category with its job types, typical time on site and usual price. */
export function ServicesTab({ module: mod }: { module: IndustryModule }): ReactElement {
  return (
    <div className="grid min-w-0 gap-4 2xl:grid-cols-2">
      {mod.serviceCategories.map((category) => (
        <CategoryCard category={category} color={mod.tone.color} key={category.id} />
      ))}
    </div>
  );
}

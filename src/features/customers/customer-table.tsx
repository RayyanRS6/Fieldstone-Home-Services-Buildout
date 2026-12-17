import type { ReactElement } from "react";
import type { DataTableColumn } from "@/components/shared/data-table";
import { Money } from "@/components/shared/money";
import { PersonCell } from "@/components/shared/person";
import { plural, relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ContactSyncMarker, TagList, WorkBadges } from "./customer-badges";
import type { CustomerSummary } from "./selectors";

/** Zero is a real value here, so it stays in the column — just quieter than money that was earned. */
function Amount({ value }: { value: number }): ReactElement {
  return <Money className={cn(value === 0 && "text-muted-foreground")} value={value} />;
}

function jobsLabel(jobs: number): string {
  return jobs === 0 ? "No jobs yet" : plural(jobs, "job");
}

function cityOf({ customer }: CustomerSummary): string {
  return customer.address.city || "—";
}

/** Busier customers first when sorted: active jobs outweigh open leads. */
function openWork(summary: CustomerSummary): number {
  return summary.activeJobs * 100 + summary.openLeads;
}

export const CUSTOMER_COLUMNS: DataTableColumn<CustomerSummary>[] = [
  {
    id: "customer",
    header: "Customer",
    // max-w-0 lets this column give way first, so a long business name or email truncates instead of stretching the
    // table — but never below 240px: the columns after it hide until the names have that much room. Below 1280px
    // (fewer columns) it takes the others' spare room, so "Tarrytown Townhomes HOA" still fits on a tablet.
    className: "w-[30%] min-w-60 max-w-0 max-xl:w-[45%]",
    sortValue: (s) => s.customer.name,
    // A name or email longer than all of that is cut as the last resort, whole in the tooltip.
    cell: ({ customer }) => (
      <PersonCell
        hue={customer.hue}
        initials={customer.initials}
        name={customer.name}
        secondary={customer.email || customer.phone}
        titled
      />
    ),
  },
  {
    id: "phone",
    header: "Phone",
    // From 1280px: below it the sidebar leaves the panel too narrow for the phone and a readable name.
    hideBelow: "xl",
    cell: ({ customer }) => <span className="nums whitespace-nowrap">{customer.phone || "—"}</span>,
  },
  {
    id: "city",
    header: "City",
    hideBelow: "xl",
    className: "whitespace-nowrap",
    sortValue: cityOf,
    cell: cityOf,
  },
  {
    id: "tags",
    header: "Tags",
    // From 1440px only, where the customer column still keeps about 310px. Two chips may stack (they fit the
    // two-line row).
    className: "w-36 max-[90rem]:hidden",
    cell: ({ customer }) => <TagList chipClassName="max-w-32" max={2} tags={customer.tags} />,
  },
  {
    id: "work",
    header: "Open work",
    hideBelow: "md",
    sortValue: openWork,
    cell: (s) => <WorkBadges activeJobs={s.activeJobs} className="flex-nowrap" compact openLeads={s.openLeads} />,
  },
  {
    id: "value",
    header: "Lifetime value",
    align: "right",
    sortValue: (s) => s.lifetimeValue,
    cell: (s) => (
      <span className="flex flex-col items-end">
        <Amount value={s.lifetimeValue} />
        <span className="nums whitespace-nowrap text-muted-foreground text-xs leading-4">{jobsLabel(s.jobs)}</span>
      </span>
    ),
  },
  {
    id: "contact",
    header: "Last contact",
    align: "right",
    hideBelow: "sm",
    sortValue: (s) => Date.parse(s.lastContactAt),
    cell: (s) => (
      <time className="nums whitespace-nowrap text-muted-foreground" dateTime={s.lastContactAt}>
        {relativeTime(s.lastContactAt)}
      </time>
    ),
  },
  {
    id: "sync",
    header: <span title="GoHighLevel">GHL</span>,
    align: "center",
    hideBelow: "md",
    className: "w-12",
    cell: (s) => <ContactSyncMarker state={s.sync} />,
  },
];

/** A customer as a phone row: who, how to reach them, what they are worth and when you last spoke. */
export function CustomerCard({ summary }: { summary: CustomerSummary }): ReactElement {
  const { customer } = summary;
  const reach = [customer.phone, customer.address.city].filter(Boolean).join(" · ");
  const busy = summary.activeJobs > 0 || summary.openLeads > 0;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 items-center gap-3">
        <PersonCell
          className="flex-1"
          hue={customer.hue}
          initials={customer.initials}
          name={customer.name}
          secondary={reach || customer.email}
        />
        <div className="flex shrink-0 flex-col items-end">
          <span className="text-sm leading-5">
            <Amount value={summary.lifetimeValue} />
          </span>
          <time className="nums text-muted-foreground text-xs leading-4" dateTime={summary.lastContactAt}>
            {relativeTime(summary.lastContactAt)}
          </time>
        </div>
      </div>
      {(busy || customer.tags.length > 0) && (
        // Lined up under the name: the md avatar (2rem) plus the cell's gap (0.625rem).
        <div className="flex min-w-0 flex-wrap items-center gap-1 ps-10.5">
          <WorkBadges activeJobs={summary.activeJobs} openLeads={summary.openLeads} />
          <TagList max={busy ? 1 : 2} tags={customer.tags} />
        </div>
      )}
    </div>
  );
}

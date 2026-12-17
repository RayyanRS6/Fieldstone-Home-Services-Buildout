import { TrophyIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import type { JobFinancials } from "@/features/finance/model/job-financials";
import { MarginMeter } from "@/features/finance/parts/margin-meter";
import { financeTab } from "@/features/finance/tabs";
import { type FinancePeriod, useRankedJobs } from "@/features/finance/use-finance";
import { CardLink } from "@/features/dashboard/card-parts";
import { money } from "@/lib/format";

/** Jobs per list. */
const LIST_SIZE = 5;

/**
 * The period's finished jobs at both ends of the margin scale — what to sell
 * more of, and what to price differently next time.
 */
export function RankedJobsCard({ period, className }: { period: FinancePeriod; className?: string }): ReactElement {
  const ranked = useRankedJobs(period, LIST_SIZE);
  const description =
    ranked.window === "all"
      ? "Every finished job on record · too few finished in this period"
      : `Finished jobs · ${period.range.label}`;

  if (ranked.total === 0) {
    return (
      <SectionCard className={className} description={description} title="Most and least profitable jobs">
        <EmptyState
          compact
          description="Completed jobs are ranked here by margin, best and worst side by side."
          icon={TrophyIcon}
          title="No finished jobs yet"
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard
      action={<CardLink to={financeTab("jobs")}>Job profitability</CardLink>}
      className={className}
      description={description}
      flush
      title="Most and least profitable jobs"
    >
      <div className="grid gap-3 bg-canvas p-3 sm:grid-cols-2">
        <RankedList jobs={ranked.most} title="Most profitable" />
        <RankedList
          empty="A second finished job is needed to compare against."
          jobs={ranked.least}
          title="Least profitable"
        />
      </div>
    </SectionCard>
  );
}

function RankedList({ title, jobs, empty }: { title: string; jobs: readonly JobFinancials[]; empty?: string }): ReactElement {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border bg-card py-2 shadow-xs/5">
      <h3 className="px-4 pt-1.5 pb-1 font-medium text-muted-foreground text-xs sm:px-5">{title}</h3>
      {jobs.length > 0 ? (
        <ol className="flex flex-col">
          {jobs.map((row) => (
            <li key={row.job.id}>
              <Link
                className="flex min-h-14 items-center gap-3 px-4 py-2 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
                to={paths.app.job(row.job.id)}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium text-sm leading-5">{row.job.title}</span>
                  <span className="truncate text-muted-foreground text-xs leading-4">
                    <span className="font-mono text-[11px]">{row.job.number}</span> · {row.customerName}
                  </span>
                </span>
                <span className="nums shrink-0 text-muted-foreground text-xs">{money(row.job.revenue)}</span>
                <MarginMeter margin={row.margin} size="sm" />
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-4 py-4 text-muted-foreground text-sm sm:px-5">{empty}</p>
      )}
    </section>
  );
}

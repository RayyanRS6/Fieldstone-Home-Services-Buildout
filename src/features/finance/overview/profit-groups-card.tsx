import { LayersIcon } from "lucide-react";
import type { CSSProperties, ReactElement } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { ModuleIcon } from "@/components/shared/module-badge";
import { SectionCard } from "@/components/shared/section-card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ProfitDimension, ProfitGroup, ProfitGroups } from "@/features/finance/model/profit-groups";
import { MarginMeter } from "@/features/finance/parts/margin-meter";
import { cn } from "@/lib/utils";

const TITLE: Record<ProfitDimension, string> = {
  trade: "Profit by industry",
  service: "Profit by service",
  jobType: "Profit by job type",
};

const GROUP_HEADER: Record<ProfitDimension, string> = {
  trade: "Industry",
  service: "Service",
  jobType: "Job type",
};

const FOOTNOTE: Record<ProfitDimension, string> = {
  trade:
    "Each trade carries its own jobs’ costs, from completed jobs on record as in Reports; overhead is shared by revenue.",
  service:
    "Each service carries its own jobs’ costs, from completed jobs on record as in Reports; overhead is shared by revenue.",
  jobType:
    "Each kind of job carries its own costs, from completed jobs on record as in Reports; overhead is shared by revenue.",
};

const EMPTY_HINT: Record<ProfitDimension, string> = {
  trade: "Revenue, costs and margin split by trade once jobs are completed.",
  service: "Revenue, costs and margin split by service once jobs are completed.",
  jobType: "Revenue, costs and margin split by job type once jobs are completed.",
};

/** Edge gutters that match the card header (16px, 20px from `sm`). */
const FIRST = "ps-4 sm:ps-5";
const LAST = "pe-4 sm:pe-5";
const NUM = "nums text-right";

export interface ProfitGroupsCardProps {
  profit: ProfitGroups;
  periodLabel: string;
  className?: string;
}

/**
 * Where the profit is made: revenue, costs and margin per industry (or per
 * service, for a one-trade company) — the rows of Reports' "Performance by …".
 * Each row's bar is its revenue against the biggest group, split into what it
 * cost and what it kept.
 */
export function ProfitGroupsCard({ profit, periodLabel, className }: ProfitGroupsCardProps): ReactElement {
  const { dimension, groups } = profit;
  const scope = profit.serviceName ? ` · ${profit.serviceName}` : "";
  const description =
    profit.window === "year" ? `Last 12 months${scope} · too little finished work in this period` : `${periodLabel}${scope}`;

  if (groups.length === 0) {
    return (
      <SectionCard className={className} contentClassName="flex" description={description} title={TITLE[dimension]}>
        <EmptyState
          className="m-auto"
          compact
          description={EMPTY_HINT[dimension]}
          icon={LayersIcon}
          title="No finished work yet"
        />
      </SectionCard>
    );
  }

  const largest = Math.max(...groups.map((group) => group.revenue));
  const margin = profit.revenue > 0 ? (profit.revenue - profit.costs) / profit.revenue : undefined;

  return (
    <SectionCard
      className={className}
      description={description}
      flush
      footer={FOOTNOTE[dimension]}
      title={TITLE[dimension]}
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
            <TableHead className={cn("h-9 text-xs", FIRST)}>{GROUP_HEADER[dimension]}</TableHead>
            <TableHead className={cn("h-9 text-xs", NUM)}>Revenue</TableHead>
            <TableHead className={cn("h-9 text-xs max-sm:hidden", NUM)}>Costs</TableHead>
            <TableHead className={cn("h-9 text-xs max-sm:hidden", NUM)}>Profit</TableHead>
            <TableHead className={cn("h-9 text-xs", NUM, LAST)}>Margin</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group, index) => (
            <GroupRow group={group} index={index} key={group.key} largest={largest} />
          ))}
        </TableBody>
        {groups.length > 1 && (
          <TableFooter>
            <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
              <TableCell className={cn("py-3", FIRST)}>Total</TableCell>
              <TableCell className={cn("py-3", NUM)}>
                <Money value={profit.revenue} />
              </TableCell>
              <TableCell className={cn("py-3 max-sm:hidden", NUM)}>
                <Money value={profit.costs} />
              </TableCell>
              <TableCell className={cn("py-3 max-sm:hidden", NUM)}>
                <Money value={profit.revenue - profit.costs} />
              </TableCell>
              <TableCell className={cn("py-3", NUM, LAST)}>
                <MarginMeter margin={margin} size="sm" tone="neutral" />
              </TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </SectionCard>
  );
}

function GroupRow({ group, largest, index }: { group: ProfitGroup; largest: number; index: number }): ReactElement {
  const width = largest > 0 ? (group.revenue / largest) * 100 : 0;
  const kept = group.revenue > 0 ? Math.max(0, group.profit / group.revenue) * 100 : 0;
  return (
    <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
      <TableCell className={cn("w-full max-w-0 py-3", FIRST)}>
        <div className="flex min-w-0 items-center gap-2.5">
          {group.moduleId && <ModuleIcon moduleId={group.moduleId} size="sm" />}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="truncate font-medium leading-5">{group.label}</span>
            {/* Revenue against the biggest group, in the trend chart's colours: what it cost, then what it kept. */}
            <span aria-hidden="true" className="flex h-1.5 w-full max-w-56 overflow-hidden rounded-full">
              <span
                className="flex h-full w-(--bar) gap-px overflow-hidden rounded-full transition-[width] duration-700 ease-(--ease-out-quint) motion-reduce:transition-none starting:w-0"
                style={{ "--bar": `${width}%`, transitionDelay: `${index * 40}ms` } as CSSProperties}
              >
                <span className="h-full bg-chart-3" style={{ width: `${100 - kept}%` }} />
                <span className="h-full flex-1 bg-chart-4" />
              </span>
            </span>
          </div>
        </div>
      </TableCell>
      <TableCell className={cn("py-3", NUM)}>
        <Money value={group.revenue} />
      </TableCell>
      <TableCell className={cn("py-3 text-muted-foreground max-sm:hidden", NUM)}>
        <Money value={group.costs} />
      </TableCell>
      <TableCell className={cn("py-3 max-sm:hidden", NUM, group.profit < 0 && "text-destructive-foreground")}>
        <Money value={group.profit} />
      </TableCell>
      <TableCell className={cn("py-3", NUM, LAST)}>
        <MarginMeter margin={group.margin} size="sm" tone="neutral" />
      </TableCell>
    </TableRow>
  );
}

import { CircleSlashIcon, HandshakeIcon, MegaphoneIcon } from "lucide-react";
import type { ReactElement } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { AreaTrend, BarList, BarSeries, ChartEmpty, ChartLegend, chartColor } from "@/components/charts";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleBadge } from "@/components/shared/module-badge";
import { PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { StageBadge } from "@/components/shared/status-badge";
import { ratio } from "@/features/dashboard/period";
import { money, number, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Lookups, useLookups } from "@/store";
import { bestSource, type Opportunity } from "../metrics/sales";
import { CHART_HEIGHT, enter, Figure, Footnote, LegendRow, TAB_GRID } from "../parts";
import { type ReportScope, whole } from "../scope";
import { useSalesReport } from "../use-reports";

const WIN = chartColor(0);
const ACCEPT = chartColor(3);
const SENT = chartColor(2);
const ACCEPTED = chartColor(0);

const RATE_SERIES = [
  { key: "winRate", label: "Lead → won", color: WIN },
  { key: "acceptance", label: "Estimates accepted", color: ACCEPT },
] as const;

const ESTIMATE_SERIES = [
  { key: "sent", label: "Sent", color: SENT },
  { key: "accepted", label: "Accepted", color: ACCEPTED },
] as const;

const STAGE_SERIES = [{ key: "days", label: "Days in stage", color: chartColor(1) }] as const;

const OPEN_ROWS = 8;

/** A source needs this many leads before its win rate can headline the card. */
const MIN_SOURCE_LEADS = 5;

function days(value: number): string {
  return `${value.toFixed(1)} days`;
}

function average(values: readonly number[]): number {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function SalesTab({ scope }: { scope: ReportScope }): ReactElement {
  const report = useSalesReport(scope);
  const lookups = useLookups();
  const { sources, rates, stages, cycle, estimates, values, lost, opportunities } = report;
  const { current, range } = scope;

  const leadsOnRecord = sources.reduce((sum, row) => sum + row.leads, 0);
  const best = bestSource(sources, MIN_SOURCE_LEADS);
  const rateSpan = rates.length > 0 ? `${rates[0].label} – ${rates[rates.length - 1].label}` : "Monthly";
  const hasRates = rates.some((row) => row.winRate > 0 || row.acceptance > 0);
  const estimateTotals = estimates.reduce(
    (sum, row) => ({ sent: sum.sent + row.sent, accepted: sum.accepted + row.accepted }),
    { sent: 0, accepted: 0 },
  );
  const slowest = stages.toSorted((a, b) => b.days - a.days)[0];
  const lostTotal = lost.reduce((sum, row) => sum + row.count, 0);
  const lostValue = lost.reduce((sum, row) => sum + row.value, 0);
  const openValue = opportunities.reduce((sum, row) => sum + row.lead.value, 0);
  const weighted = opportunities.reduce((sum, row) => sum + row.weighted, 0);
  // The rate is computed from the counts as printed beside it.
  const sentCount = whole(current.estimatesSent);
  const acceptedCount = whole(current.estimatesAccepted);

  return (
    <div className={TAB_GRID}>
      <SectionCard
        className={cn(enter(0), "xl:col-span-5")}
        description={
          best
            ? `${best.label}: the best win rate among sources with ${MIN_SOURCE_LEADS}+ leads (${percent(best.rate)})`
            : leadsOnRecord > 0
              ? `${plural(leadsOnRecord, "lead")} on record, by where they came from`
              : "Where recent leads come from"
        }
        footer={leadsOnRecord > 0 ? `${plural(leadsOnRecord, "recent lead")} · win rate counts leads already won` : undefined}
        title="Leads by source"
      >
        {sources.length > 0 ? (
          <BarList
            items={sources.map((row) => ({
              label: row.label,
              value: row.leads,
              // A rate from a handful of leads is quieter: the headline only ranks sources with enough of them.
              hint:
                row.leads < MIN_SOURCE_LEADS ? (
                  <span className="text-muted-foreground/64" title={`Fewer than ${MIN_SOURCE_LEADS} leads`}>
                    {percent(row.rate)} won
                  </span>
                ) : (
                  `${percent(row.rate)} won`
                ),
            }))}
          />
        ) : (
          <EmptyState
            compact
            description="Every lead records where it came from — the calculator, ads, referrals or a call."
            icon={MegaphoneIcon}
            title="No leads on record yet"
          />
        )}
      </SectionCard>

      <SectionCard
        className={cn(enter(1), "xl:col-span-7")}
        contentClassName="flex flex-col gap-5"
        description={`${rateSpan} · by month`}
        title="Win rate trend"
      >
        <LegendRow aside={hasRates ? "Monthly average" : undefined}>
          <ChartLegend
            items={[
              {
                label: "Lead → won",
                color: WIN,
                value: hasRates ? percent(average(rates.map((row) => row.winRate)), 1) : "—",
              },
              {
                label: "Estimates accepted",
                color: ACCEPT,
                value: hasRates ? percent(average(rates.map((row) => row.acceptance))) : "—",
              },
            ]}
          />
        </LegendRow>
        {hasRates ? (
          <AreaTrend
            axisFormat={(value) => percent(value)}
            data={rates}
            format={(value) => percent(value, 1)}
            height={CHART_HEIGHT}
            series={RATE_SERIES}
            variant="line"
            xKey="label"
          />
        ) : (
          <ChartEmpty height={CHART_HEIGHT} label="Win rates show here once leads turn into jobs" />
        )}
      </SectionCard>

      <SectionCard
        className={cn(enter(2), "md:col-span-2 xl:col-span-12")}
        contentClassName="@container"
        description={`${rateSpan} · sent and accepted by month`}
        title="Estimates"
      >
        <div className="flex flex-col gap-5 @3xl:flex-row @3xl:gap-8">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 @3xl:w-52 @3xl:shrink-0 @3xl:grid-cols-1 @3xl:content-start @3xl:gap-5">
            <Figure
              label="Acceptance rate"
              note={
                sentCount > 0
                  ? `${range.label} · ${number(acceptedCount)} of ${number(sentCount)} sent`
                  : `None sent · ${range.label.toLowerCase()}`
              }
              value={sentCount > 0 ? percent(ratio(acceptedCount, sentCount)) : "—"}
            />
            <Figure
              label="Average estimate"
              note={values.sent > 0 ? `${plural(values.sent, "estimate")} sent on record` : "None sent on record"}
              value={values.averageSent === undefined ? "—" : money(values.averageSent)}
            />
            <Figure
              label="Average accepted"
              note={values.accepted > 0 ? plural(values.accepted, "accepted estimate") : "None accepted on record"}
              value={values.averageAccepted === undefined ? "—" : money(values.averageAccepted)}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <LegendRow
              aside={
                estimateTotals.sent > 0
                  ? `${percent(ratio(estimateTotals.accepted, estimateTotals.sent))} accepted overall`
                  : undefined
              }
            >
              <ChartLegend
                items={[
                  { label: "Sent", color: SENT, value: number(estimateTotals.sent) },
                  { label: "Accepted", color: ACCEPTED, value: number(estimateTotals.accepted) },
                ]}
              />
            </LegendRow>
            {estimateTotals.sent + estimateTotals.accepted > 0 ? (
              <BarSeries data={estimates} format={number} height={CHART_HEIGHT} series={ESTIMATE_SERIES} xKey="label" />
            ) : (
              <ChartEmpty height={CHART_HEIGHT} label="Estimates sent and accepted show here month by month" />
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        className={cn(enter(3), "md:col-span-2 xl:col-span-6")}
        contentClassName="flex flex-col gap-4"
        description={
          slowest
            ? `Open leads wait longest at ${slowest.label.toLowerCase()}: ${days(slowest.days)}`
            : "Average days open leads have waited in each stage"
        }
        title="Pipeline velocity"
      >
        {stages.length > 0 ? (
          <>
            <BarSeries
              axisFormat={(value) => `${Number.isInteger(value) ? value : value.toFixed(1)} d`}
              barSize={16}
              data={stages}
              format={days}
              height={Math.max(220, stages.length * 40 + 36)}
              horizontal
              series={STAGE_SERIES}
              xKey="label"
            />
            <Footnote>
              {cycle
                ? `Won leads closed in ${days(cycle.days)} on average · ${plural(cycle.won, "won lead")} on record`
                : "Average days each open lead has spent in its current stage"}
            </Footnote>
          </>
        ) : (
          <ChartEmpty height={220} label="Time in each stage shows once leads are in the pipeline" />
        )}
      </SectionCard>

      <SectionCard
        className={cn(enter(4), "md:col-span-2 xl:col-span-6")}
        description={
          lost[0] && lostTotal > 1
            ? `Top reason: ${lost[0].reason.charAt(0).toLowerCase()}${lost[0].reason.slice(1)}`
            : "Why recent deals did not go ahead"
        }
        footer={
          lostTotal > 0 ? `${plural(lostTotal, "lost lead")} on record, worth ${money(lostValue)}` : undefined
        }
        title="Lost reasons"
      >
        {lost.length > 0 ? (
          <BarList
            items={lost.map((row) => ({
              label: row.reason,
              value: row.count,
              hint: percent(row.count / lostTotal),
              color: chartColor(2),
            }))}
          />
        ) : (
          <EmptyState
            compact
            description="When a lead is marked lost, its reason is tallied here."
            icon={CircleSlashIcon}
            title="No lost deals on record"
          />
        )}
      </SectionCard>

      <SectionCard
        className={cn(enter(5), "md:col-span-2 xl:col-span-12")}
        description={
          opportunities.length > 0
            ? `${plural(opportunities.length, "open lead")} worth ${money(openValue)} · ${money(weighted)} weighted by stage`
            : "The biggest deals still in play"
        }
        flush={opportunities.length > 0}
        title="Top open opportunities"
      >
        {opportunities.length > 0 ? (
          <OpportunityTable lookups={lookups} rows={opportunities.slice(0, OPEN_ROWS)} showIndustry={scope.inView.length > 1} />
        ) : (
          <EmptyState
            compact
            description="Open leads, ranked by value, show here with their stage and owner."
            icon={HandshakeIcon}
            title="No open opportunities"
          />
        )}
      </SectionCard>
    </div>
  );
}

function OpportunityTable({
  rows,
  lookups,
  showIndustry,
}: {
  rows: Opportunity[];
  lookups: Lookups;
  showIndustry: boolean;
}): ReactElement {
  const navigate = useNavigate();
  const columns: DataTableColumn<Opportunity>[] = [
    {
      id: "opportunity",
      header: "Opportunity",
      cell: ({ lead }) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{lead.title}</span>
          <span className="truncate text-muted-foreground text-xs">{lookups.customer(lead.customerId)?.name ?? "Unknown customer"}</span>
        </div>
      ),
      sortValue: ({ lead }) => lead.title,
      className: "max-w-0 w-full",
    },
    {
      id: "stage",
      header: "Stage",
      cell: ({ lead }) => <StageBadge stage={lead.stage} />,
      sortValue: ({ lead }) => lead.order,
      hideBelow: "sm",
    },
    ...(showIndustry
      ? [
          {
            id: "industry",
            header: "Industry",
            cell: ({ lead }: Opportunity) => <ModuleBadge moduleId={lead.moduleId} />,
            hideBelow: "lg",
          } satisfies DataTableColumn<Opportunity>,
        ]
      : []),
    {
      id: "owner",
      header: "Owner",
      cell: ({ lead }) => {
        const owner = lookups.member(lead.ownerId);
        return owner ? <PersonCell hue={owner.hue} initials={owner.initials} name={owner.name} size="xs" /> : "—";
      },
      sortValue: ({ lead }) => lookups.member(lead.ownerId)?.name ?? "",
      hideBelow: "xl",
    },
    {
      id: "age",
      header: "In stage",
      cell: (row) => <span className="nums text-muted-foreground">{days(row.daysInStage)}</span>,
      sortValue: (row) => row.daysInStage,
      align: "right",
      hideBelow: "md",
      className: "whitespace-nowrap",
    },
    {
      id: "value",
      header: "Value",
      cell: ({ lead }) => <span className="nums font-medium">{money(lead.value)}</span>,
      sortValue: ({ lead }) => lead.value,
      align: "right",
    },
  ];

  return (
    <DataTable
      columns={columns}
      getRowId={(row) => row.lead.id}
      initialSort={{ id: "value", direction: "desc" }}
      mobileCard={(row) => (
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="truncate font-medium text-sm">{row.lead.title}</span>
            <span className="truncate text-muted-foreground text-xs">
              {lookups.customer(row.lead.customerId)?.name ?? "Unknown customer"} · {days(row.daysInStage)} in stage
            </span>
            <StageBadge className="mt-0.5 w-fit" stage={row.lead.stage} />
          </div>
          <span className="nums shrink-0 font-medium text-sm">{money(row.lead.value)}</span>
        </div>
      )}
      onRowClick={(row) => navigate(paths.app.lead(row.lead.id))}
      rows={rows}
    />
  );
}

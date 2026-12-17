import { BriefcaseBusinessIcon, StarIcon, UsersRoundIcon } from "lucide-react";
import type { ReactElement } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { BarSeries, ChartEmpty, chartColor, HeatStrip } from "@/components/charts";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonAvatar, PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { ROLE } from "@/data/labels";
import { money, moneyCompact, number, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TeamMember } from "@/types";
import type { SellerRow, UtilizationRow } from "../metrics/team";
import { enter, Footnote, Meter, TAB_GRID } from "../parts";
import type { ReportScope } from "../scope";
import { useTeamReport } from "../use-reports";

const REVENUE_SERIES = [{ key: "revenue", label: "Revenue this month", color: chartColor(1) }] as const;

/** "Marta Kowalczyk" → "Marta K." */
function shortName(name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last.charAt(0)}.` : first;
}

/** A member with nothing behind them yet shows dashes, never "0.0 ★" or "0%". */
function hasHistory(member: TeamMember): boolean {
  return member.stats.jobsCompleted > 0 || member.stats.visitsCompleted > 0;
}

function Rating({ member }: { member: TeamMember }): ReactElement {
  if (!hasHistory(member)) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="nums inline-flex items-center gap-1">
      <StarIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
      {member.stats.rating.toFixed(1)}
      <span className="sr-only"> out of 5</span>
    </span>
  );
}

function Utilization({ member }: { member: TeamMember }): ReactElement {
  if (!hasHistory(member)) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex items-center gap-2">
      <Meter color="var(--chart-4)" value={member.stats.utilization} />
      <span className="nums w-8 shrink-0 text-end text-muted-foreground text-xs">{percent(member.stats.utilization)}</span>
    </span>
  );
}

export function TeamTab({ scope }: { scope: ReportScope }): ReactElement {
  const { technicians, utilization, sellers } = useTeamReport(scope);
  const subject = scope.focus ? `${scope.focus.name} technicians` : "Technicians";
  const revenueRows = technicians.map((member) => ({ name: member.name, revenue: member.stats.revenueMtd }));
  const revenueTotal = revenueRows.reduce((sum, row) => sum + row.revenue, 0);
  const topThree = revenueRows.slice(0, 3).reduce((sum, row) => sum + row.revenue, 0);

  return (
    <div className={TAB_GRID}>
      <SectionCard
        className={cn(enter(0), "md:col-span-2 xl:col-span-12")}
        description={
          technicians.length > 0
            ? `${subject} by revenue this month · jobs and visits are career totals`
            : "Jobs, visits, revenue, rating and utilization per technician"
        }
        flush={technicians.length > 0}
        title="Technician leaderboard"
      >
        {technicians.length > 0 ? (
          <Leaderboard technicians={technicians} />
        ) : (
          <EmptyState
            compact
            description={
              scope.focus
                ? `Nobody on the team is set up for ${scope.focus.name} work yet.`
                : "Add technicians to the team and their numbers show up here."
            }
            icon={UsersRoundIcon}
            title="No technicians yet"
          />
        )}
      </SectionCard>

      <SectionCard
        className={cn(enter(1), "md:col-span-2 xl:col-span-5")}
        description={
          revenueTotal > 0 && technicians.length > 3
            ? `Month to date · the top three brought in ${percent(topThree / revenueTotal)}`
            : "Month to date"
        }
        title="Revenue per technician"
      >
        {revenueTotal > 0 ? (
          <BarSeries
            axisFormat={moneyCompact}
            barSize={14}
            data={revenueRows}
            format={money}
            height={Math.max(220, revenueRows.length * 34 + 40)}
            horizontal
            series={REVENUE_SERIES}
            xKey="name"
          />
        ) : (
          <ChartEmpty height={220} label="Revenue per technician shows once jobs are completed this month" />
        )}
      </SectionCard>

      <UtilizationCard className={cn(enter(2), "md:col-span-2 xl:col-span-7")} rows={utilization} />

      <SectionCard
        className={cn(enter(3), "md:col-span-2 xl:col-span-12")}
        description="Owners and salespeople · leads, wins and pipeline they own on record"
        flush={sellers.length > 0}
        title="Sales performance"
      >
        {sellers.length > 0 ? (
          <SellerTable rows={sellers} />
        ) : (
          <EmptyState
            compact
            description="Close rates and won value per salesperson show here."
            icon={BriefcaseBusinessIcon}
            title="No one sells yet"
          />
        )}
      </SectionCard>
    </div>
  );
}

function Leaderboard({ technicians }: { technicians: TeamMember[] }): ReactElement {
  const navigate = useNavigate();
  const columns: DataTableColumn<TeamMember>[] = [
    {
      id: "name",
      header: "Technician",
      cell: (member) => (
        <PersonCell
          hue={member.hue}
          initials={member.initials}
          name={member.name}
          secondary={member.title}
          size="sm"
          status={member.status}
        />
      ),
      sortValue: (member) => member.name,
      className: "max-w-0 w-full min-w-48",
    },
    {
      id: "jobs",
      header: "Jobs",
      cell: (member) => <span className="nums">{number(member.stats.jobsCompleted)}</span>,
      sortValue: (member) => member.stats.jobsCompleted,
      align: "right",
      hideBelow: "md",
    },
    {
      id: "visits",
      header: "Visits",
      cell: (member) => <span className="nums">{number(member.stats.visitsCompleted)}</span>,
      sortValue: (member) => member.stats.visitsCompleted,
      align: "right",
      // From lg the sidebar takes 256px: below xl this column and On time would push the table past its card.
      hideBelow: "xl",
    },
    {
      id: "revenue",
      header: "Revenue MTD",
      cell: (member) => <span className="nums font-medium">{money(member.stats.revenueMtd)}</span>,
      sortValue: (member) => member.stats.revenueMtd,
      align: "right",
      className: "whitespace-nowrap",
    },
    {
      id: "rating",
      header: "Rating",
      cell: (member) => <Rating member={member} />,
      sortValue: (member) => (hasHistory(member) ? member.stats.rating : -1),
      align: "right",
      hideBelow: "md",
    },
    {
      id: "onTime",
      header: "On time",
      cell: (member) =>
        hasHistory(member) ? (
          <span className="nums">{percent(member.stats.onTimeRate)}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      sortValue: (member) => (hasHistory(member) ? member.stats.onTimeRate : -1),
      align: "right",
      hideBelow: "xl",
    },
    {
      id: "utilization",
      header: "Utilization",
      cell: (member) => <Utilization member={member} />,
      sortValue: (member) => (hasHistory(member) ? member.stats.utilization : -1),
      hideBelow: "sm",
      className: "w-44 min-w-36",
    },
  ];

  return (
    <DataTable
      columns={columns}
      getRowId={(member) => member.id}
      initialSort={{ id: "revenue", direction: "desc" }}
      mobileCard={(member) => (
        <div className="flex min-w-0 items-center justify-between gap-3">
          <PersonCell
            hue={member.hue}
            initials={member.initials}
            name={member.name}
            secondary={
              hasHistory(member)
                ? `${percent(member.stats.utilization)} utilized · ★ ${member.stats.rating.toFixed(1)} · ${percent(member.stats.onTimeRate)} on time`
                : member.title
            }
            size="sm"
            status={member.status}
          />
          <span className="nums shrink-0 font-medium text-sm">{money(member.stats.revenueMtd)}</span>
        </div>
      )}
      onRowClick={(member) => navigate(paths.app.member(member.id))}
      pageSize={10}
      rows={technicians}
    />
  );
}

function UtilizationCard({ rows, className }: { rows: UtilizationRow[]; className?: string }): ReactElement {
  const cells = rows[0]?.cells ?? [];
  const first = cells[0]?.label;
  const last = cells.at(-1)?.label;
  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col gap-4"
      description="Daily utilization, last 14 days · stronger color is busier"
      title="Utilization"
    >
      {rows.length > 0 ? (
        <>
          <div className="flex flex-col gap-2">
            {first && last && (
              <div aria-hidden="true" className="flex items-center gap-3 text-muted-foreground text-xs">
                <span className="w-24 shrink-0 sm:w-36" />
                <span className="flex min-w-0 flex-1 justify-between">
                  <span>{first}</span>
                  <span>{last}</span>
                </span>
                <span className="w-9 shrink-0 text-end">Avg</span>
              </div>
            )}
            {rows.map((row) => (
              <div className="flex items-center gap-3" key={row.member.id}>
                <span className="flex w-24 min-w-0 shrink-0 items-center gap-2 sm:w-36">
                  <PersonAvatar hue={row.member.hue} initials={row.member.initials} name={row.member.name} size="xs" />
                  <span className="truncate text-sm" title={row.member.name}>
                    {/* A phone has room for "Marta K." — the full name from sm up. */}
                    <span className="sm:hidden">{shortName(row.member.name)}</span>
                    <span className="hidden sm:inline">{row.member.name}</span>
                  </span>
                </span>
                <HeatStrip
                  cells={row.cells}
                  className="min-w-0 flex-1"
                  color="var(--chart-4)"
                  format={(value) => `${value}%`}
                  max={100}
                />
                <span className="nums w-9 shrink-0 text-end text-muted-foreground text-xs">{Math.round(row.average)}%</span>
              </div>
            ))}
          </div>
          <Footnote>
            Estimated from each technician’s utilization and weekly schedule; hours booked on the schedule count in
            full. Average over the days worked.
          </Footnote>
        </>
      ) : (
        <ChartEmpty height={220} label="Each technician’s busy and quiet days show here" />
      )}
    </SectionCard>
  );
}

function SellerTable({ rows }: { rows: SellerRow[] }): ReactElement {
  const navigate = useNavigate();
  const closeRate = (row: SellerRow): string =>
    hasHistory(row.member) || row.won > 0 ? percent(row.member.stats.closeRate) : "—";
  const columns: DataTableColumn<SellerRow>[] = [
    {
      id: "name",
      header: "Person",
      cell: ({ member }) => (
        <PersonCell hue={member.hue} initials={member.initials} name={member.name} secondary={ROLE[member.role].label} size="sm" />
      ),
      sortValue: ({ member }) => member.name,
      className: "max-w-0 w-full min-w-48",
    },
    {
      id: "closeRate",
      header: "Close rate",
      cell: (row) => <span className="nums">{closeRate(row)}</span>,
      sortValue: (row) => row.member.stats.closeRate,
      align: "right",
    },
    {
      id: "leads",
      header: "Leads",
      cell: (row) => <span className="nums">{number(row.leads)}</span>,
      sortValue: (row) => row.leads,
      align: "right",
      // Back from xl: with the 256px sidebar a 1024px screen can't also fit the open pipeline.
      hideBelow: "xl",
    },
    {
      id: "won",
      header: "Won",
      cell: (row) => <span className="nums">{number(row.won)}</span>,
      sortValue: (row) => row.won,
      align: "right",
      hideBelow: "md",
    },
    {
      id: "wonValue",
      header: "Won value",
      cell: (row) => <span className="nums font-medium">{money(row.wonValue)}</span>,
      sortValue: (row) => row.wonValue,
      align: "right",
      className: "whitespace-nowrap",
    },
    {
      id: "open",
      header: "Open pipeline",
      cell: (row) =>
        row.open > 0 ? (
          <span className="nums">
            {money(row.openValue)}
            <span className="text-muted-foreground"> · {plural(row.open, "lead")}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      sortValue: (row) => row.openValue,
      align: "right",
      hideBelow: "lg",
      className: "whitespace-nowrap",
    },
  ];

  return (
    <DataTable
      columns={columns}
      getRowId={(row) => row.member.id}
      initialSort={{ id: "wonValue", direction: "desc" }}
      mobileCard={(row) => (
        <div className="flex min-w-0 items-center justify-between gap-3">
          <PersonCell
            hue={row.member.hue}
            initials={row.member.initials}
            name={row.member.name}
            secondary={`${closeRate(row)} close rate · ${plural(row.won, "won lead")}`}
            size="sm"
          />
          <span className="nums shrink-0 font-medium text-sm">{money(row.wonValue)}</span>
        </div>
      )}
      onRowClick={(row) => navigate(paths.app.member(row.member.id))}
      rows={rows}
    />
  );
}

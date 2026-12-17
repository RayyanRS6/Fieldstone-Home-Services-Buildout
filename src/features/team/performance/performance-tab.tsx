import { startOfDay } from "date-fns";
import { StarIcon, TrophyIcon, UsersRoundIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { BarList } from "@/components/charts/bar-list";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { moneyCompact, number, plural } from "@/lib/format";
import { useWorkspaceSlice } from "@/store";
import type { TeamMember } from "@/types";
import { ratingLabel, shareLabel } from "../lib/labels";
import { completedStopsByMember, type SellerStats } from "../lib/selectors";
import { useSellerStats } from "../lib/use-team";

const DAY = 86_400_000;
/** The schedule keeps two weeks of history: the window the highlights rank. */
const RECENT_DAYS = 14;
import { RoleBadge } from "../role-badge";
import { ShareBar } from "../share-bar";

export function PerformanceTab({ now }: { now: number }): ReactElement {
  const team = useWorkspaceSlice("team");
  const appointments = useWorkspaceSlice("appointments");
  const sellers = useSellerStats(now);
  const technicians = useMemo(() => team.filter((member) => member.role === "technician"), [team]);
  const day = startOfDay(now).getTime();
  const recentStops = useMemo(
    () => completedStopsByMember(appointments, day - RECENT_DAYS * DAY, day + DAY),
    [appointments, day],
  );
  // Everyone who sells: the sales team, plus anyone else who owns leads (the owner, an office manager).
  const salesRows = useMemo(
    () =>
      sellers
        .filter(
          (row) => row.member.role === "sales" || row.openCount + row.wonCount > 0 || row.member.stats.closeRate > 0,
        )
        .filter((row) => row.member.role !== "technician"),
    [sellers],
  );

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <TopTechnicians recentStops={recentStops} technicians={technicians} />
        <TopSellers rows={salesRows} />
      </div>
      <TechnicianBoard technicians={technicians} />
      <SalesBoard rows={salesRows} />
    </div>
  );
}

/* ── Highlights ───────────────────────────────────────────────────────── */

function TopTechnicians({
  technicians,
  recentStops,
}: {
  technicians: TeamMember[];
  recentStops: ReadonlyMap<string, number>;
}): ReactElement {
  const items = technicians
    .map((member) => ({ member, stops: recentStops.get(member.id) ?? 0 }))
    .filter((entry) => entry.stops > 0)
    .toSorted((a, b) => b.stops - a.stops || b.member.stats.rating - a.member.stats.rating)
    .slice(0, 5)
    .map(({ member, stops }) => ({
      label: member.name,
      value: stops,
      hint: `${shareLabel(member.stats.onTimeRate)} on time`,
      href: paths.app.member(member.id),
    }));
  return (
    <SectionCard description={`Visits and job days completed in the last ${RECENT_DAYS} days`} title="Top technicians">
      {items.length > 0 ? (
        <BarList format={(value) => plural(value, "stop")} items={items} />
      ) : (
        <EmptyState
          compact
          description="Completed visits and job days rank technicians here."
          icon={TrophyIcon}
          title={`No completed stops in ${RECENT_DAYS} days`}
        />
      )}
    </SectionCard>
  );
}

function TopSellers({ rows }: { rows: SellerStats[] }): ReactElement {
  const items = rows
    .filter((row) => row.member.stats.closeRate > 0)
    .toSorted((a, b) => b.member.stats.closeRate - a.member.stats.closeRate)
    .slice(0, 5)
    .map((row) => ({
      label: row.member.name,
      value: Math.round(row.member.stats.closeRate * 100),
      color: "var(--chart-4)",
      hint: `${moneyCompact(row.openValue)} open`,
      href: paths.app.member(row.member.id),
    }));
  return (
    <SectionCard description="Share of their estimates that customers accept" title="Top closers">
      {items.length > 0 ? (
        <BarList format={(value) => `${value}%`} items={items} max={100} />
      ) : (
        <EmptyState
          compact
          description="Once estimates come back accepted or declined, close rates rank sellers here."
          icon={TrophyIcon}
          title="No decided estimates yet"
        />
      )}
    </SectionCard>
  );
}

/* ── Leaderboards ─────────────────────────────────────────────────────── */

const TECH_COLUMNS: DataTableColumn<TeamMember>[] = [
  {
    id: "name",
    header: "Technician",
    cell: (member) => (
      <PersonCell hue={member.hue} initials={member.initials} name={member.name} secondary={member.title} />
    ),
    sortValue: (member) => member.name,
    className: "max-w-0 w-[28%]",
  },
  {
    id: "jobs",
    header: "Jobs done",
    align: "right",
    cell: (member) => <span className="nums">{number(member.stats.jobsCompleted)}</span>,
    sortValue: (member) => member.stats.jobsCompleted,
    hideBelow: "md",
  },
  {
    id: "visits",
    header: "Visits done",
    align: "right",
    cell: (member) => <span className="nums">{number(member.stats.visitsCompleted)}</span>,
    sortValue: (member) => member.stats.visitsCompleted,
    hideBelow: "lg",
  },
  {
    id: "revenue",
    header: "Revenue MTD",
    align: "right",
    cell: (member) => <Money value={member.stats.revenueMtd} />,
    sortValue: (member) => member.stats.revenueMtd,
  },
  {
    id: "rating",
    header: "Rating",
    align: "right",
    cell: (member) => (
      <span className="nums inline-flex items-center gap-1">
        <StarIcon aria-hidden="true" className="size-3 text-muted-foreground" />
        {ratingLabel(member.stats.rating)}
      </span>
    ),
    sortValue: (member) => member.stats.rating,
    hideBelow: "md",
  },
  {
    id: "ontime",
    header: "On time",
    align: "right",
    cell: (member) => <span className="nums">{shareLabel(member.stats.onTimeRate)}</span>,
    sortValue: (member) => member.stats.onTimeRate,
    hideBelow: "lg",
  },
  {
    id: "utilization",
    header: "Utilization",
    cell: (member) => <ShareBar className="w-32" inline label="Utilization" value={member.stats.utilization} />,
    sortValue: (member) => member.stats.utilization,
    className: "w-40",
    hideBelow: "xl",
  },
];

function TechnicianBoard({ technicians }: { technicians: TeamMember[] }): ReactElement {
  const navigate = useNavigate();
  return (
    <SectionCard
      description={
        technicians.length > 0 ? "Month to date, all-time counts and ratings — sort any column" : undefined
      }
      flush
      title="Technician leaderboard"
    >
      <DataTable
        columns={TECH_COLUMNS}
        empty={
          <EmptyState
            compact
            description="Invite your crew from the Members tab — their jobs, visits and ratings rank here."
            icon={UsersRoundIcon}
            title="No technicians yet"
          />
        }
        getRowId={(member) => member.id}
        initialSort={{ id: "revenue", direction: "desc" }}
        mobileCard={(member) => (
          <span className="flex min-w-0 items-center gap-3">
            <PersonCell
              className="flex-1"
              hue={member.hue}
              initials={member.initials}
              name={member.name}
              secondary={`${number(member.stats.jobsCompleted)} jobs · ${ratingLabel(member.stats.rating)} rating · ${shareLabel(member.stats.onTimeRate)} on time`}
              size="lg"
            />
            <Money className="shrink-0 font-medium text-sm" value={member.stats.revenueMtd} />
          </span>
        )}
        onRowClick={(member) => void navigate(paths.app.member(member.id))}
        rows={technicians}
      />
    </SectionCard>
  );
}

const SALES_COLUMNS: DataTableColumn<SellerStats>[] = [
  {
    id: "name",
    header: "Seller",
    cell: ({ member }) => (
      <PersonCell hue={member.hue} initials={member.initials} name={member.name} secondary={member.title} />
    ),
    sortValue: ({ member }) => member.name,
    className: "max-w-0 w-[28%]",
  },
  {
    id: "role",
    header: "Role",
    cell: ({ member }) => <RoleBadge role={member.role} />,
    hideBelow: "lg",
  },
  {
    id: "close",
    header: "Close rate",
    align: "right",
    cell: ({ member }) => <span className="nums">{shareLabel(member.stats.closeRate)}</span>,
    sortValue: ({ member }) => member.stats.closeRate,
  },
  {
    id: "open",
    header: "Open pipeline",
    align: "right",
    cell: (row) => (
      <span className="nums inline-flex items-baseline gap-1.5">
        <span className="text-muted-foreground text-xs">{plural(row.openCount, "lead")}</span>
        <Money value={row.openValue} />
      </span>
    ),
    sortValue: (row) => row.openValue,
    hideBelow: "md",
  },
  // This month's wins are what "Revenue MTD" counts (accepted estimates); the leads on record only hold the
  // last few wins, so a "won this month" column from them read "—" beside real revenue.
  {
    id: "revenue",
    header: "Revenue MTD",
    align: "right",
    cell: ({ member }) => <Money value={member.stats.revenueMtd} />,
    sortValue: ({ member }) => member.stats.revenueMtd,
  },
];

function SalesBoard({ rows }: { rows: SellerStats[] }): ReactElement {
  const navigate = useNavigate();
  const openValue = rows.reduce((sum, row) => sum + row.openValue, 0);
  return (
    <SectionCard
      description={
        rows.length > 0 ? `${moneyCompact(openValue)} open across ${plural(rows.length, "seller")}` : undefined
      }
      flush
      title="Sales leaderboard"
    >
      <DataTable
        columns={SALES_COLUMNS}
        empty={
          <EmptyState
            compact
            description="People who own leads — sales, and the owner when they quote — rank here by close rate and pipeline."
            icon={TrophyIcon}
            title="No one is selling yet"
          />
        }
        getRowId={(row) => row.member.id}
        initialSort={{ id: "open", direction: "desc" }}
        mobileCard={(row) => (
          <span className="flex min-w-0 items-center gap-3">
            <PersonCell
              className="flex-1"
              hue={row.member.hue}
              initials={row.member.initials}
              name={row.member.name}
              secondary={`${shareLabel(row.member.stats.closeRate)} close rate · ${plural(row.openCount, "open lead")}`}
              size="lg"
            />
            <span className="flex shrink-0 flex-col items-end">
              <Money className="font-medium text-sm" value={row.openValue} />
              <span className="text-muted-foreground text-xs">open</span>
            </span>
          </span>
        )}
        onRowClick={(row) => void navigate(paths.app.member(row.member.id))}
        rows={rows}
      />
    </SectionCard>
  );
}

import { StarIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { Money } from "@/components/shared/money";
import { PersonCell } from "@/components/shared/person";
import { MemberStatusBadge } from "@/components/shared/status-badge";
import { number } from "@/lib/format";
import { useEnabledModules } from "@/store";
import { loadLabel, ratingLabel, shareLabel } from "../lib/labels";
import { isFieldRole, ROLE_ORDER } from "../lib/roles";
import type { MemberSnapshot } from "../lib/selectors";
import { MemberSkills, RoleBadge } from "../role-badge";
import { ShareBar } from "../share-bar";

/** Office roles have no field numbers: a quiet dash instead of a row of zeros. */
function FieldValue({ snapshot, children }: { snapshot: MemberSnapshot; children: ReactNode }): ReactElement {
  return isFieldRole(snapshot.member.role) ? <>{children}</> : <span className="text-muted-foreground">—</span>;
}

const fieldSort =
  (value: (row: MemberSnapshot) => number) =>
  (row: MemberSnapshot): number =>
    isFieldRole(row.member.role) ? value(row) : -1;

export function MembersTable({ rows, empty }: { rows: MemberSnapshot[]; empty: ReactNode }): ReactElement {
  const navigate = useNavigate();
  const multiTrade = useEnabledModules().length > 1;

  /*
   * Columns by the width the panel leaves the table (the sidebar is full from lg):
   *   md · role, today   lg · rating   xl · skills or status, jobs done   90rem (1440) · on time, utilization
   * so the table fits its card from a 1024px tablet to a 1440px desktop without scrolling sideways.
   */
  const columns = useMemo((): DataTableColumn<MemberSnapshot>[] => {
    const list: (DataTableColumn<MemberSnapshot> | false)[] = [
      {
        id: "name",
        header: "Member",
        cell: ({ member }) => (
          <PersonCell
            hue={member.hue}
            initials={member.initials}
            name={member.name}
            secondary={member.title}
            status={member.status}
          />
        ),
        sortValue: ({ member }) => member.name,
        className: "w-full max-w-0 min-w-52",
      },
      {
        id: "role",
        header: "Role",
        cell: ({ member }) => <RoleBadge role={member.role} />,
        sortValue: ({ member }) => ROLE_ORDER.indexOf(member.role),
        hideBelow: "md",
      },
      multiTrade && {
        id: "skills",
        header: "Skills",
        cell: ({ member }) => <MemberSkills className="flex-nowrap" max={1} skills={member.skills} />,
        hideBelow: "xl",
      },
      // A single-trade company has no skills column, which leaves room to spell status out;
      // elsewhere the avatar's dot (and the status filter) carries it.
      !multiTrade && {
        id: "status",
        header: "Status",
        cell: ({ member }) => <MemberStatusBadge status={member.status} />,
        sortValue: ({ member }) => member.status,
        hideBelow: "xl",
      },
      {
        id: "today",
        header: "Today",
        cell: (row) => (
          <FieldValue snapshot={row}>
            <span className="nums whitespace-nowrap">{loadLabel(row.today.count, row.today.minutes)}</span>
          </FieldValue>
        ),
        sortValue: fieldSort((row) => row.today.minutes),
        hideBelow: "md",
      },
      {
        id: "utilization",
        header: "Utilization",
        cell: (row) =>
          row.member.role === "technician" ? (
            <ShareBar className="w-24" inline label="Utilization" value={row.member.stats.utilization} />
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
        sortValue: (row) => (row.member.role === "technician" ? row.member.stats.utilization : -1),
        // DataTable's breakpoints stop at xl; this column needs the room a 1440px screen leaves.
        className: "w-32 max-[90rem]:hidden",
      },
      {
        id: "jobs",
        header: "Jobs done",
        align: "right",
        // Sales hand won work to the crew: jobs are not theirs to count.
        cell: (row) =>
          row.member.role === "sales" ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            <FieldValue snapshot={row}>
              <span className="nums">{number(row.member.stats.jobsCompleted)}</span>
            </FieldValue>
          ),
        sortValue: fieldSort((row) => (row.member.role === "sales" ? -1 : row.member.stats.jobsCompleted)),
        hideBelow: "xl",
      },
      {
        id: "ontime",
        header: "On time",
        align: "right",
        cell: (row) => (
          <FieldValue snapshot={row}>
            <span className="nums">{shareLabel(row.member.stats.onTimeRate)}</span>
          </FieldValue>
        ),
        sortValue: fieldSort((row) => row.member.stats.onTimeRate),
        className: "max-[90rem]:hidden",
      },
      {
        id: "rating",
        header: "Rating",
        align: "right",
        cell: (row) => (
          <FieldValue snapshot={row}>
            <span className="nums inline-flex items-center gap-1">
              <StarIcon aria-hidden="true" className="size-3 text-muted-foreground" />
              {ratingLabel(row.member.stats.rating)}
            </span>
          </FieldValue>
        ),
        sortValue: fieldSort((row) => row.member.stats.rating),
        hideBelow: "lg",
      },
      // Always shown, so it stays the table's last column and keeps the card's end gutter.
      {
        id: "revenue",
        header: "Revenue MTD",
        align: "right",
        cell: (row) => (
          <FieldValue snapshot={row}>
            <Money value={row.member.stats.revenueMtd} />
          </FieldValue>
        ),
        sortValue: fieldSort((row) => row.member.stats.revenueMtd),
      },
    ];
    return list.filter((column): column is DataTableColumn<MemberSnapshot> => column !== false);
  }, [multiTrade]);

  return (
    <DataTable
      columns={columns}
      empty={empty}
      getRowId={(row) => row.member.id}
      initialSort={{ id: "role", direction: "asc" }}
      mobileCard={(row) => <MemberMobileRow snapshot={row} />}
      onRowClick={(row) => void navigate(paths.app.member(row.member.id))}
      rows={rows}
    />
  );
}

function MemberMobileRow({ snapshot }: { snapshot: MemberSnapshot }): ReactElement {
  const { member, today } = snapshot;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PersonCell
        className="flex-1"
        hue={member.hue}
        initials={member.initials}
        name={member.name}
        secondary={isFieldRole(member.role) ? `${member.title} · ${loadLabel(today.count, today.minutes)}` : member.title}
        size="lg"
        status={member.status}
      />
      <RoleBadge className="shrink-0" role={member.role} />
    </span>
  );
}

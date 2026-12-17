import { CpuIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonAvatar } from "@/components/shared/person";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { dateTime, dayLabel, relativeTime, time } from "@/lib/format";
import type { Company } from "@/types";
import { AUDIT_KIND, type AuditKind, type AuditRow, SYSTEM_ACTOR } from "./audit-kinds";

function KindChip({ kind }: { kind: AuditKind }): ReactElement {
  const meta = AUDIT_KIND[kind];
  return (
    <Badge className="font-normal text-muted-foreground" variant="outline">
      <meta.icon aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

function Actor({ name }: { name: string }): ReactElement {
  if (name === SYSTEM_ACTOR) {
    return (
      <span className="flex items-center gap-2 text-muted-foreground">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted">
          <CpuIcon aria-hidden="true" className="size-3" />
        </span>
        System
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar name={name} size="xs" />
      <span className="truncate">{name}</span>
    </span>
  );
}

function When({ at }: { at: string }): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="nums cursor-default whitespace-nowrap text-muted-foreground" />}>
        {relativeTime(at)}
      </TooltipTrigger>
      <TooltipPopup>{dateTime(at)}</TooltipPopup>
    </Tooltip>
  );
}

function CompanyLink({ company }: { company?: Company }): ReactElement {
  if (!company) return <span className="text-muted-foreground">Platform</span>;
  return (
    <Link
      className="flex min-w-0 items-center gap-2 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      to={paths.admin.company(company.id)}
    >
      <CompanyAvatar company={company} size="sm" />
      <span className="truncate">{company.name}</span>
    </Link>
  );
}

/** The audit log as a table; on phones a list grouped by day. */
export function AuditTable({ rows }: { rows: AuditRow[] }): ReactElement {
  // The day heading sits on the first entry of each day in the phone list (rows arrive newest first).
  const firstOfDay = useMemo(() => {
    const seen = new Set<string>();
    const ids = new Set<string>();
    for (const row of rows) {
      const day = row.event.at.slice(0, 10);
      if (!seen.has(day)) {
        seen.add(day);
        ids.add(row.event.id);
      }
    }
    return ids;
  }, [rows]);

  const columns = useMemo<DataTableColumn<AuditRow>[]>(
    () => [
      {
        id: "when",
        header: "When",
        cell: (row) => <When at={row.event.at} />,
        sortValue: (row) => row.event.at,
        className: "w-28",
      },
      {
        id: "event",
        header: "Event",
        cell: (row) => (
          <div className="min-w-0 leading-5">
            <div className="truncate font-medium">{row.event.action}</div>
            <div className="truncate text-muted-foreground text-xs">
              {row.detail}
              {/* Who did it, while the Actor column is hidden. */}
              <span className="xl:hidden"> · {row.event.actor}</span>
            </div>
          </div>
        ),
        sortValue: (row) => row.event.action,
        // Takes whatever the other columns leave (company names keep their full width); the detail truncates.
        className: "max-w-0 w-full min-w-48",
      },
      {
        id: "actor",
        header: "Actor",
        cell: (row) => <Actor name={row.event.actor} />,
        sortValue: (row) => row.event.actor,
        hideBelow: "xl",
      },
      {
        id: "company",
        header: "Company",
        cell: (row) => <CompanyLink company={row.company} />,
        sortValue: (row) => row.company?.name ?? "",
        hideBelow: "md",
      },
      {
        id: "kind",
        header: "Kind",
        cell: (row) => <KindChip kind={row.event.kind} />,
        sortValue: (row) => AUDIT_KIND[row.event.kind].label,
        align: "right",
      },
    ],
    [],
  );

  return (
    <DataTable
      columns={columns}
      empty={<EmptyState compact description="Try another search or filter." title="No events match" />}
      getRowId={(row) => row.event.id}
      mobileCard={(row) => (
        <div className="flex flex-col gap-2">
          {firstOfDay.has(row.event.id) && (
            <div className="-mx-4 -mt-3 mb-1 border-b bg-muted/48 px-4 py-1.5 font-medium text-muted-foreground text-xs">
              {dayLabel(row.event.at)}
            </div>
          )}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-medium text-sm">{row.event.action}</div>
              <div className="text-pretty text-muted-foreground text-xs">{row.detail}</div>
            </div>
            <span className="nums shrink-0 text-muted-foreground text-xs">{time(row.event.at)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <Actor name={row.event.actor} />
            {row.company && <CompanyLink company={row.company} />}
            <KindChip kind={row.event.kind} />
          </div>
        </div>
      )}
      pageSize={20}
      rows={rows}
    />
  );
}

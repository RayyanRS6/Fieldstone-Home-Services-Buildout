import type { ReactElement, ReactNode } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { ModuleBadge } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { PersonAvatar, PersonCell } from "@/components/shared/person";
import { EstimateStatusBadge } from "@/components/shared/status-badge";
import { relativeTime, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type EstimateRow, estimateSequence, expiryLabel, STATUS_ORDER } from "../lib/list";
import { CalculatorChip } from "../parts/calculator-chip";

const UNKNOWN_CUSTOMER = "Former customer";

/** A relative time read after a verb: "Started yesterday", not "Started Yesterday". */
const inline = (text: string): string => text.replace(/^(Yesterday|Tomorrow)$/, (word) => word.toLowerCase());

function ActivityCell({ row }: { row: EstimateRow }): ReactElement {
  const { estimate } = row;
  return (
    <span className="nums whitespace-nowrap text-[13px] text-muted-foreground">
      {estimate.sentAt ? relativeTime(estimate.sentAt) : `Started ${inline(relativeTime(estimate.createdAt))}`}
    </span>
  );
}

/** Warning tone while a customer still has to decide and time is running out. */
function ValidityCell({ row }: { row: EstimateRow }): ReactElement {
  const { estimate, expiringSoon, daysLeft } = row;
  if (expiringSoon) {
    return (
      <span className="nums whitespace-nowrap font-medium text-[13px] text-warning-foreground">
        {expiryLabel(daysLeft)}
      </span>
    );
  }
  const settled = estimate.status === "accepted" || estimate.status === "declined" || estimate.status === "expired";
  return (
    <span className={cn("nums whitespace-nowrap text-[13px]", settled ? "text-muted-foreground" : "text-foreground")}>
      {shortDate(estimate.validUntil)}
    </span>
  );
}

/** The title, with the number (and where it came from) underneath. The column gives way last: a cut title is in the tooltip. */
function EstimateCell({ row }: { row: EstimateRow }): ReactElement {
  const { estimate } = row;
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-medium" title={estimate.title}>
        {estimate.title}
      </span>
      <span className="flex min-w-0 items-center gap-2 text-muted-foreground text-xs leading-5">
        <span className="font-mono">{estimate.number}</span>
        {estimate.origin === "calculator" && <CalculatorChip />}
      </span>
    </span>
  );
}

function buildColumns(showModule: boolean): DataTableColumn<EstimateRow>[] {
  const columns: Array<DataTableColumn<EstimateRow> | false> = [
    {
      id: "estimate",
      header: "Estimate",
      cell: (row) => <EstimateCell row={row} />,
      sortValue: (row) => estimateSequence(row.estimate.number),
      className: "max-w-0 min-w-48",
    },
    {
      id: "customer",
      header: "Customer",
      cell: (row) => (
        <PersonCell
          hue={row.customer?.hue}
          initials={row.customer?.initials}
          name={row.customer?.name ?? UNKNOWN_CUSTOMER}
          size="sm"
        />
      ),
      sortValue: (row) => row.customer?.name ?? UNKNOWN_CUSTOMER,
      // The name on one line, whole: the column fits its longest name (never under 176px) and the title gives way.
      className: "w-px min-w-44 whitespace-nowrap",
    },
    // The columns after it fit their content too, so every spare pixel goes to the title.
    showModule && {
      id: "module",
      header: "Industry",
      cell: (row) => <ModuleBadge moduleId={row.estimate.moduleId} />,
      sortValue: (row) => row.estimate.moduleId,
      className: "w-px whitespace-nowrap",
      hideBelow: "xl",
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => <EstimateStatusBadge status={row.estimate.status} />,
      sortValue: (row) => STATUS_ORDER.indexOf(row.estimate.status),
      className: "w-px whitespace-nowrap",
    },
    {
      id: "total",
      header: "Total",
      align: "right",
      cell: (row) => <Money className="font-medium" value={row.total} />,
      sortValue: (row) => row.total,
      className: "w-px whitespace-nowrap",
    },
    {
      id: "sent",
      header: "Sent",
      cell: (row) => <ActivityCell row={row} />,
      sortValue: (row) => Date.parse(row.activityAt),
      className: "w-px whitespace-nowrap",
      hideBelow: "xl",
    },
    {
      id: "valid",
      header: "Valid until",
      cell: (row) => <ValidityCell row={row} />,
      sortValue: (row) => Date.parse(row.estimate.validUntil),
      className: "w-px whitespace-nowrap",
      hideBelow: "xl",
    },
  ];
  return columns.filter((column): column is DataTableColumn<EstimateRow> => column !== false);
}

/** Phones: who, what, how much — then the number, when and the status. */
function MobileRow({ row }: { row: EstimateRow }): ReactElement {
  const { estimate, customer } = row;
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span aria-hidden="true" className="mt-0.5 inline-flex shrink-0">
        <PersonAvatar hue={customer?.hue} initials={customer?.initials} name={customer?.name ?? UNKNOWN_CUSTOMER} size="md" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="truncate font-medium text-sm">{customer?.name ?? UNKNOWN_CUSTOMER}</span>
          <Money className="shrink-0 font-medium text-sm" value={row.total} />
        </div>
        <div className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
          <span className="truncate">{estimate.title}</span>
          {estimate.origin === "calculator" && <CalculatorChip />}
        </div>
        <div className="flex min-w-0 items-center justify-between gap-3 pt-0.5">
          <span className="nums flex min-w-0 items-center gap-1.5 truncate text-muted-foreground text-xs">
            <span className="font-mono">{estimate.number}</span>
            <span aria-hidden="true">·</span>
            {row.expiringSoon ? (
              <span className="font-medium text-warning-foreground">{expiryLabel(row.daysLeft)}</span>
            ) : (
              <span className="truncate">
                {estimate.sentAt
                  ? `Sent ${inline(relativeTime(estimate.sentAt))}`
                  : `Started ${inline(relativeTime(estimate.createdAt))}`}
              </span>
            )}
          </span>
          <EstimateStatusBadge status={estimate.status} />
        </div>
      </div>
    </div>
  );
}

export interface EstimatesTableProps {
  rows: EstimateRow[];
  /** Show the industry column (only when the company runs more than one module). */
  showModule: boolean;
  empty: ReactNode;
}

export function EstimatesTable({ rows, showModule, empty }: EstimatesTableProps): ReactElement {
  const navigate = useNavigate();
  return (
    <DataTable
      columns={buildColumns(showModule)}
      empty={empty}
      getRowId={(row) => row.estimate.id}
      mobileCard={(row) => <MobileRow row={row} />}
      onRowClick={(row) => navigate(paths.app.estimate(row.estimate.id))}
      pageSize={12}
      rows={rows}
    />
  );
}

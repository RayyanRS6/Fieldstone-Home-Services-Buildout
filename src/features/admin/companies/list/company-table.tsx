import { CalculatorIcon, EllipsisIcon, PauseCircleIcon, PlayCircleIcon, StoreIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { ModuleList } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { CompanyStatusBadge, GhlStatusBadge } from "@/components/shared/status-badge";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuLinkItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { COMPANY_STATUS, GHL_STATUS } from "@/data/labels";
import { PLAN_BY_ID } from "@/data/plans";
import { relativeTime, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Company } from "@/types";
import { companyTabHref } from "../metrics";
import { CompanyCell, HealthBar, PlanChip, SeatMeter } from "../parts";
import { useOpenWorkspace } from "../status-actions";

const STATUS_ORDER = Object.keys(COMPANY_STATUS);
const GHL_ORDER = Object.keys(GHL_STATUS);

/** "Synced 4m ago" · "Last sync Nov 21" · "Never synced" */
export function lastSyncLabel(company: Company): string {
  if (!company.ghl.lastSyncAt) return "Never synced";
  return company.ghl.status === "connected" || company.ghl.status === "degraded"
    ? `Synced ${relativeTime(company.ghl.lastSyncAt)}`
    : `Last sync ${shortDate(company.ghl.lastSyncAt)}`;
}

function GhlCell({ company }: { company: Company }): ReactElement {
  return (
    <span className="flex flex-col items-start gap-1">
      <GhlStatusBadge status={company.ghl.status} />
      <span className="nums text-muted-foreground text-xs">{lastSyncLabel(company)}</span>
    </span>
  );
}

/** The row's "…" menu: open the workspace or estimator, suspend or reactivate. */
export function CompanyRowMenu({
  company,
  onSuspend,
}: {
  company: Company;
  onSuspend: (company: Company) => void;
}): ReactElement {
  const openWorkspace = useOpenWorkspace();
  const suspended = company.status === "suspended";
  return (
    <Menu>
      <Tooltip>
        <TooltipTrigger
          render={
            <MenuTrigger
              render={<Button aria-label={`Actions for ${company.name}`} className="-me-1.5" size="icon-sm" variant="ghost" />}
            />
          }
        >
          <EllipsisIcon />
        </TooltipTrigger>
        <TooltipPopup>Actions</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={cn("w-52", MENU_POPUP)}>
        <MenuItem onClick={() => openWorkspace(company.id)}>
          <StoreIcon />
          Open workspace
        </MenuItem>
        <MenuLinkItem render={<Link to={paths.estimate(company.slug)} />}>
          <CalculatorIcon />
          View estimator
        </MenuLinkItem>
        <MenuSeparator />
        <MenuItem onClick={() => onSuspend(company)} variant={suspended ? "default" : "destructive"}>
          {suspended ? <PlayCircleIcon /> : <PauseCircleIcon />}
          {suspended ? "Reactivate" : "Suspend"}
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

function columns(onSuspend: (company: Company) => void): DataTableColumn<Company>[] {
  return [
    {
      id: "company",
      header: "Company",
      cell: (company) => <CompanyCell company={company} />,
      sortValue: (company) => company.name,
      // Takes whatever the nowrap columns leave; `max-w-0` lets the name truncate instead of pushing.
      className: "max-w-0 w-full min-w-48",
    },
    {
      id: "plan",
      header: "Plan",
      cell: (company) => <PlanChip plan={company.plan} />,
      sortValue: (company) => PLAN_BY_ID[company.plan].priceMonthly,
      hideBelow: "md",
    },
    {
      id: "status",
      header: "Status",
      cell: (company) => <CompanyStatusBadge status={company.status} />,
      sortValue: (company) => STATUS_ORDER.indexOf(company.status),
    },
    {
      id: "industries",
      header: "Industries",
      // One line: two badges and "+N", so every row keeps the same height.
      cell: (company) => <ModuleList className="flex-nowrap" max={2} moduleIds={company.modules} size="sm" />,
      sortValue: (company) => company.modules.length,
      hideBelow: "xl",
    },
    {
      id: "seats",
      header: "Seats",
      cell: (company) => <SeatMeter limit={company.seatLimit} used={company.seatsUsed} />,
      sortValue: (company) => company.seatsUsed,
      // From 1400px: narrower, the company names would have to give way.
      className: "max-[87.5rem]:hidden",
    },
    {
      id: "mrr",
      header: "MRR",
      cell: (company) => <Money className="font-medium" value={company.mrr} />,
      sortValue: (company) => company.mrr,
      align: "right",
    },
    {
      id: "ghl",
      header: "GoHighLevel",
      cell: (company) => <GhlCell company={company} />,
      sortValue: (company) => GHL_ORDER.indexOf(company.ghl.status),
      hideBelow: "md",
    },
    {
      id: "health",
      header: "Health",
      cell: (company) => <HealthBar health={company.health} />,
      sortValue: (company) => company.health,
      // From 1400px, with seats: on a laptop the names and industries come first.
      className: "max-[87.5rem]:hidden",
    },
    {
      id: "created",
      header: "Created",
      cell: (company) => <span className="nums text-muted-foreground text-sm">{shortDate(company.createdAt)}</span>,
      sortValue: (company) => company.createdAt,
      // The least-read column waits for a wide screen, so names and industries keep their room at 1280–1440.
      className: "max-2xl:hidden",
    },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      cell: (company) => <CompanyRowMenu company={company} onSuspend={onSuspend} />,
      align: "right",
      className: "w-12",
    },
  ];
}

function MobileCard({ company, menu }: { company: Company; menu: ReactNode }): ReactElement {
  return (
    <div className="flex items-start gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <CompanyCell company={company} secondary={`${company.city}, ${company.state} · ${PLAN_BY_ID[company.plan].name}`} />
          <Money className="nums shrink-0 pt-0.5 font-medium text-sm" value={company.mrr} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 ps-11">
          <CompanyStatusBadge status={company.status} />
          <GhlStatusBadge status={company.ghl.status} />
          <ModuleList max={2} moduleIds={company.modules} size="sm" />
        </div>
      </div>
      <div className="-mt-1">{menu}</div>
    </div>
  );
}

export function CompanyTable({
  rows,
  empty,
  onSuspend,
}: {
  rows: Company[];
  empty: ReactNode;
  onSuspend: (company: Company) => void;
}): ReactElement {
  const navigate = useNavigate();
  return (
    <DataTable
      columns={columns(onSuspend)}
      empty={empty}
      getRowId={(company) => company.id}
      initialSort={{ id: "company", direction: "asc" }}
      mobileCard={(company) => (
        <MobileCard company={company} menu={<CompanyRowMenu company={company} onSuspend={onSuspend} />} />
      )}
      onRowClick={(company) => void navigate(companyTabHref(company.id))}
      rows={rows}
    />
  );
}

import { type ReactElement, useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { chartColor, Donut } from "@/components/charts";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleIcon, ModuleList } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { CompanyStatusBadge } from "@/components/shared/status-badge";
import { PLAN_BY_ID } from "@/data/plans";
import { money, moneyCompact, number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Company } from "@/types";
import { type AddOnRow, addOnRows, type PlanStats } from "./billing";

/** MRR split by plan, add-ons counted with the plan that carries them. */
export function RevenueByPlanCard({
  stats,
  totalMrr,
  className,
}: {
  stats: readonly PlanStats[];
  totalMrr: number;
  className?: string;
}): ReactElement {
  const data = stats.map((entry, index) => ({ label: entry.plan.name, value: entry.mrr, color: chartColor(index) }));
  return (
    <SectionCard className={className} description="Monthly recurring revenue, add-ons included" title="Revenue by plan">
      {totalMrr > 0 ? (
        <Donut centerLabel="MRR" centerValue={moneyCompact(totalMrr)} data={data} format={money} height={176} legend="bottom" />
      ) : (
        <EmptyState compact description="Plan revenue shows here once a company is billed." title="No revenue yet" />
      )}
    </SectionCard>
  );
}

/** What each live industry earns beyond plan allowances. */
export function AddOnsCard({ companies, className }: { companies: readonly Company[]; className?: string }): ReactElement {
  const rows = useMemo(() => addOnRows(companies), [companies]);
  const total = rows.reduce((sum, row) => sum + row.mrr, 0);
  const paying = rows.reduce((sum, row) => sum + row.paying, 0);

  const columns = useMemo<DataTableColumn<AddOnRow>[]>(
    () => [
      {
        id: "module",
        header: "Industry",
        cell: (row) => (
          <Link
            className="flex items-center gap-2.5 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            to={paths.admin.module(row.module.id)}
          >
            <ModuleIcon moduleId={row.module.id} size="sm" />
            {row.module.name}
          </Link>
        ),
        sortValue: (row) => row.module.name,
      },
      {
        id: "price",
        header: "Add-on price",
        cell: (row) => (
          <span className="nums text-muted-foreground">
            <Money value={row.module.monthlyPrice} />
            /mo
          </span>
        ),
        sortValue: (row) => row.module.monthlyPrice,
        align: "right",
      },
      {
        id: "running",
        header: "Companies",
        cell: (row) => <span className="nums">{number(row.running)}</span>,
        sortValue: (row) => row.running,
        align: "right",
        hideBelow: "md",
      },
      {
        id: "paying",
        header: "As an add-on",
        cell: (row) => (
          <span className={cn("nums", row.paying === 0 && "text-muted-foreground")}>{number(row.paying)}</span>
        ),
        sortValue: (row) => row.paying,
        align: "right",
      },
      {
        id: "mrr",
        header: "Add-on MRR",
        cell: (row) =>
          row.mrr > 0 ? <Money className="font-medium" value={row.mrr} /> : <span className="text-muted-foreground">—</span>,
        sortValue: (row) => row.mrr,
        align: "right",
      },
    ],
    [],
  );

  return (
    <SectionCard
      className={className}
      description="Industries beyond a plan’s included count bill monthly on top of it"
      flush
      footer={
        <div className="flex items-center justify-between gap-4">
          <span>{plural(paying, "paid add-on")} across all companies</span>
          <span className="nums font-medium text-foreground">{money(total)}/mo</span>
        </div>
      }
      title="Industry add-ons"
    >
      <DataTable
        columns={columns}
        dense
        getRowId={(row) => row.module.id}
        mobileCard={(row) => (
          <div className="flex items-center gap-3">
            <ModuleIcon moduleId={row.module.id} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="font-medium text-sm">{row.module.name}</div>
              {/* As the table's "As an add-on" column: a trial or onboarding account is billed at list price, not paying
                  yet. The words sit outside `nums`, whose tabular hyphen would space out "add-on". */}
              <div className="text-muted-foreground text-xs">
                <span className="nums">
                  {money(row.module.monthlyPrice)}/mo · {plural(row.running, "company", "companies")} · {number(row.paying)}
                </span>{" "}
                as an add-on
              </div>
            </div>
            <span className="nums shrink-0 font-medium text-sm">{row.mrr > 0 ? money(row.mrr) : "—"}</span>
          </div>
        )}
        rows={rows}
      />
    </SectionCard>
  );
}

/** Every account and what it pays, most valuable first. */
export function AccountsCard({ companies }: { companies: readonly Company[] }): ReactElement {
  const navigate = useNavigate();
  const columns = useMemo<DataTableColumn<Company>[]>(
    () => [
      {
        id: "company",
        header: "Company",
        cell: (company) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <CompanyAvatar company={company} size="sm" />
            <Link
              className="truncate rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              to={paths.admin.company(company.id)}
            >
              {company.name}
            </Link>
          </div>
        ),
        sortValue: (company) => company.name,
        // Takes whatever the nowrap columns leave; `max-w-0` lets the name truncate instead of pushing.
        className: "max-w-0 w-full min-w-48",
      },
      {
        id: "plan",
        header: "Plan",
        cell: (company) => (
          <span className="flex items-center gap-2">
            {PLAN_BY_ID[company.plan].name}
            {company.status !== "active" && <CompanyStatusBadge size="sm" status={company.status} />}
          </span>
        ),
        sortValue: (company) => PLAN_BY_ID[company.plan].priceMonthly,
      },
      {
        id: "modules",
        header: "Industries",
        cell: (company) =>
          company.modules.length > 0 ? (
            <ModuleList className="flex-nowrap" max={2} moduleIds={company.modules} />
          ) : (
            <span className="text-muted-foreground">None yet</span>
          ),
        sortValue: (company) => company.modules.length,
        hideBelow: "xl",
      },
      {
        id: "seats",
        header: "Seats",
        cell: (company) => (
          <span className={cn("nums", company.seatsUsed >= company.seatLimit ? "text-warning-foreground" : "text-muted-foreground")}>
            {number(company.seatsUsed)} / {number(company.seatLimit)}
          </span>
        ),
        sortValue: (company) => company.seatsUsed / Math.max(company.seatLimit, 1),
        align: "right",
        hideBelow: "md",
      },
      {
        id: "mrr",
        header: "MRR",
        cell: (company) => <Money className="font-medium" value={company.mrr} />,
        sortValue: (company) => company.mrr,
        align: "right",
      },
    ],
    [],
  );

  return (
    <SectionCard description="What every account is worth a month" flush title="Accounts">
      <DataTable
        columns={columns}
        empty={<EmptyState compact title="No companies yet" />}
        getRowId={(company) => company.id}
        initialSort={{ id: "mrr", direction: "desc" }}
        mobileCard={(company) => (
          <div className="flex items-center gap-3">
            <CompanyAvatar company={company} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-sm">{company.name}</div>
              <div className="nums truncate text-muted-foreground text-xs">
                {PLAN_BY_ID[company.plan].name} · {plural(company.modules.length, "industry", "industries")} ·{" "}
                {number(company.seatsUsed)}/{number(company.seatLimit)} seats
              </div>
            </div>
            {/* The status sits under the amount it explains (a trial's list price, a suspended account's $0), so the
                name keeps the row's width. */}
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Money className="font-medium text-sm" value={company.mrr} />
              {company.status !== "active" && <CompanyStatusBadge size="sm" status={company.status} />}
            </div>
          </div>
        )}
        onRowClick={(company) => void navigate(paths.admin.company(company.id))}
        rows={[...companies]}
      />
    </SectionCard>
  );
}

import { type ReactElement, useMemo } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { ModuleList } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { CardLink } from "@/features/dashboard/card-parts";
import { useCompanies } from "@/store";
import type { Company } from "@/types";
import { companyTabHref } from "../metrics";
import { CompanyCell, HealthBar, PlanChip, SeatMeter } from "../parts";

const TOP = 6;

const COLUMNS: DataTableColumn<Company>[] = [
  {
    id: "company",
    header: "Company",
    cell: (company) => <CompanyCell company={company} />,
    // Takes whatever the nowrap columns leave; `max-w-0` lets the name truncate instead of pushing.
    className: "max-w-0 w-full min-w-48",
  },
  { id: "plan", header: "Plan", cell: (company) => <PlanChip plan={company.plan} />, hideBelow: "md" },
  {
    id: "industries",
    header: "Industries",
    cell: (company) => <ModuleList className="flex-nowrap" max={2} moduleIds={company.modules} size="sm" />,
    hideBelow: "lg",
  },
  {
    id: "seats",
    header: "Seats",
    cell: (company) => <SeatMeter limit={company.seatLimit} used={company.seatsUsed} />,
    hideBelow: "xl",
  },
  {
    id: "mrr",
    header: "MRR",
    cell: (company) => <Money className="font-medium" value={company.mrr} />,
    align: "right",
  },
  {
    id: "health",
    header: "Health",
    cell: (company) => <HealthBar health={company.health} />,
    align: "right",
    hideBelow: "sm",
  },
];

/** The biggest accounts by what they pay us. */
export function TopAccountsCard({ className }: { className?: string }): ReactElement {
  const companies = useCompanies();
  const navigate = useNavigate();
  const rows = useMemo(() => [...companies].sort((a, b) => b.mrr - a.mrr).slice(0, TOP), [companies]);

  return (
    <SectionCard
      action={<CardLink to={paths.admin.companies}>All companies</CardLink>}
      className={className}
      description="By monthly recurring revenue"
      flush
      title="Top accounts"
    >
      <DataTable
        columns={COLUMNS}
        getRowId={(company) => company.id}
        mobileCard={(company) => (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <CompanyCell company={company} secondary={`${company.city}, ${company.state} · ${company.modules.length} ${company.modules.length === 1 ? "industry" : "industries"}`} />
            </div>
            <Money className="shrink-0 font-medium text-sm" value={company.mrr} />
          </div>
        )}
        onRowClick={(company) => void navigate(companyTabHref(company.id))}
        rows={rows}
      />
    </SectionCard>
  );
}

import { type ReactElement, useMemo } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { ModuleDot } from "@/components/shared/module-badge";
import { CompanyStatusBadge } from "@/components/shared/status-badge";
import { moneyCompact, plural } from "@/lib/format";
import { useCompanies } from "@/store";
import type { Company, CompanyStatus } from "@/types";
import { PreviewWindow } from "./preview-window";

const ROWS = 4;

/** Up to `count` companies in platform order, favouring one of each status so the preview shows the range. */
function pickVaried(companies: Company[], count: number): Company[] {
  const statuses = new Set<CompanyStatus>();
  const picked = new Set<string>();
  for (const company of companies) {
    if (picked.size === count) break;
    if (statuses.has(company.status)) continue;
    statuses.add(company.status);
    picked.add(company.id);
  }
  for (const company of companies) {
    if (picked.size === count) break;
    picked.add(company.id);
  }
  return companies.filter((company) => picked.has(company.id));
}

/** The admin console's company list: avatars, activated modules and account status. */
export function AdminPreview(): ReactElement {
  const companies = useCompanies();
  const rows = useMemo(() => pickVaried(companies, ROWS), [companies]);
  const mrr = useMemo(() => companies.reduce((sum, company) => sum + company.mrr, 0), [companies]);

  return (
    <PreviewWindow
      meta={`${plural(companies.length, "account")} · ${moneyCompact(mrr)} MRR`}
      title="Companies"
    >
      <ul className="divide-y">
        {rows.map((company) => (
          <li className="flex items-center gap-2.5 px-3 py-2" key={company.id}>
            <CompanyAvatar company={company} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-xs">{company.name}</span>
              <span className="block truncate text-[0.6875rem] text-muted-foreground">
                {company.city}, {company.state}
              </span>
            </span>
            <span className="hidden shrink-0 items-center gap-1 @xs:flex">
              {company.modules.map((moduleId) => (
                <ModuleDot className="size-1.5" key={moduleId} moduleId={moduleId} />
              ))}
            </span>
            <CompanyStatusBadge className="shrink-0" size="sm" status={company.status} />
          </li>
        ))}
      </ul>
    </PreviewWindow>
  );
}

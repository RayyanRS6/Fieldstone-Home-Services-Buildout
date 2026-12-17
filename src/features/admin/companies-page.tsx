import { subDays } from "date-fns";
import { Building2Icon, PlusIcon, SearchXIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleDot } from "@/components/shared/module-badge";
import { Page, PageHeader } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { StatStrip } from "@/components/shared/stat-card";
import { ToneDot } from "@/components/shared/status-badge";
import { FilterChips, FilterSelect, SearchInput, Toolbar } from "@/components/shared/toolbar";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { COMPANY_STATUS, GHL_STATUS } from "@/data/labels";
import { LIVE_MODULES } from "@/data/modules";
import { PLANS } from "@/data/plans";
import { money, number, percent, plural } from "@/lib/format";
import { useCompanies } from "@/store";
import type { CompanyStatus, GhlStatus, ModuleId, PlanId } from "@/types";
import { CompanyTable } from "./companies/list/company-table";
import {
  attentionCompanyIds,
  attentionItems,
  COMPANY_STATUSES,
  GHL_STATUSES,
  trialDaysLeft,
  trialEndsLabel,
} from "./companies/metrics";
import { SuspendDialog } from "./companies/status-actions";
import { NewCompanyDialog } from "./companies/wizard/new-company-dialog";

export default function AdminCompaniesPage(): ReactElement {
  const companies = useCompanies();
  const now = useNow(60_000);
  const [creating, setCreating] = useState(false);
  const [suspendingId, setSuspendingId] = useState<string>();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<CompanyStatus | "all">("all");
  const [plan, setPlan] = useState<PlanId | "all">("all");
  const [industry, setIndustry] = useState<ModuleId | "all">("all");
  const [ghl, setGhl] = useState<GhlStatus | "all">("all");

  const attention = useMemo(() => attentionCompanyIds(attentionItems(companies, new Date(now))), [companies, now]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return companies.filter(
      (c) =>
        (status === "all" || c.status === status) &&
        (plan === "all" || c.plan === plan) &&
        (industry === "all" || c.modules.includes(industry)) &&
        (ghl === "all" || c.ghl.status === ghl) &&
        (!needle || [c.name, c.city, c.state, c.ownerName, c.ownerEmail].some((field) => field.toLowerCase().includes(needle))),
    );
  }, [companies, query, status, plan, industry, ghl]);

  const filtered = query !== "" || status !== "all" || plan !== "all" || industry !== "all" || ghl !== "all";
  const clearFilters = (): void => {
    setQuery("");
    setStatus("all");
    setPlan("all");
    setIndustry("all");
    setGhl("all");
  };

  const active = companies.filter((c) => c.status === "active").length;
  const trials = companies.filter((c) => c.status === "trial");
  const nextTrial = trials
    .map((c) => ({ company: c, days: trialDaysLeft(c, new Date(now)) }))
    .filter((t): t is { company: typeof t.company; days: number } => t.days !== undefined)
    .sort((a, b) => a.days - b.days)[0];
  const joined = companies.filter((c) => Date.parse(c.createdAt) >= subDays(new Date(now), 30).getTime()).length;
  const totalMrr = companies.reduce((sum, c) => sum + c.mrr, 0);
  const suspending = companies.find((c) => c.id === suspendingId);

  return (
    <>
      <Page>
        <PageHeader
          actions={
            <Button onClick={() => setCreating(true)}>
              <PlusIcon aria-hidden="true" />
              New company
            </Button>
          }
          description="Every company account on the platform — plan, industries, users and GoHighLevel connection."
          title="Companies"
        />

        <StatStrip
          items={[
            {
              label: "Total",
              value: number(companies.length),
              hint: `${money(totalMrr)} MRR · ${plural(joined, "new account")} in 30 days`,
            },
            {
              label: "Active",
              value: number(active),
              hint: companies.length > 0 ? `${percent(active / companies.length)} of accounts` : "No accounts yet",
            },
            {
              label: "On trial",
              value: number(trials.length),
              hint: nextTrial ? `${nextTrial.company.name} · ${trialEndsLabel(nextTrial.days).toLowerCase()}` : "No trials running",
            },
            {
              label: "Needs attention",
              value: number(attention.size),
              hint: attention.size > 0 ? "Billing, GoHighLevel or onboarding" : "Every account is in good shape",
            },
          ]}
        />

        <div className="flex min-w-0 flex-col gap-3">
          <FilterChips
            className="max-sm:-mx-4 max-sm:px-4 max-sm:mask-fade-x"
            onChange={setStatus}
            options={[
              { value: "all", label: "All", count: companies.length },
              ...COMPANY_STATUSES.map((value) => ({
                value,
                label: COMPANY_STATUS[value].label,
                count: companies.filter((c) => c.status === value).length,
              })),
            ]}
            value={status}
          />
          <Toolbar>
            <SearchInput
              className="w-full sm:w-auto sm:flex-[1_1_14rem] lg:w-72 lg:flex-none"
              onChange={setQuery}
              placeholder="Search name, city or owner"
              value={query}
            />
            <FilterSelect
              allLabel="Any"
              label="Plan"
              onChange={setPlan}
              options={PLANS.map((p) => ({ value: p.id, label: p.name }))}
              value={plan}
            />
            <FilterSelect
              allLabel="Any"
              label="Industry"
              onChange={setIndustry}
              options={LIVE_MODULES.map((m) => ({ value: m.id, label: m.name, icon: <ModuleDot moduleId={m.id} /> }))}
              value={industry}
            />
            <FilterSelect
              allLabel="Any"
              label="GHL"
              onChange={setGhl}
              options={GHL_STATUSES.map((value) => ({
                value,
                label: GHL_STATUS[value].label,
                icon: <ToneDot tone={GHL_STATUS[value].tone} />,
              }))}
              value={ghl}
            />
          </Toolbar>
          <SectionCard
            description={
              filtered
                ? `${plural(rows.length, "company", "companies")} match · ${money(rows.reduce((s, c) => s + c.mrr, 0))} MRR`
                : `${plural(companies.length, "company", "companies")} · ${money(totalMrr)} MRR`
            }
            flush
            title="All companies"
          >
            <CompanyTable
              empty={
                companies.length === 0 ? (
                  <EmptyState
                    action={
                      <Button onClick={() => setCreating(true)} variant="outline">
                        <PlusIcon aria-hidden="true" />
                        New company
                      </Button>
                    }
                    description="Create the first account to give a home services company its own workspace."
                    icon={Building2Icon}
                    title="No companies yet"
                  />
                ) : (
                  <EmptyState
                    action={
                      <Button onClick={clearFilters} variant="outline">
                        Clear filters
                      </Button>
                    }
                    description="Try another name or city, or widen the filters."
                    icon={SearchXIcon}
                    title="No companies match"
                  />
                )
              }
              onSuspend={(company) => setSuspendingId(company.id)}
              rows={rows}
            />
          </SectionCard>
        </div>
      </Page>
      <NewCompanyDialog onOpenChange={setCreating} open={creating} />
      {suspending && (
        <SuspendDialog
          company={suspending}
          onOpenChange={(open) => {
            if (!open) setSuspendingId(undefined);
          }}
          open
        />
      )}
    </>
  );
}

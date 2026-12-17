import { type ReactElement, useMemo, useState } from "react";
import { Page, PageHeader } from "@/components/shared/page";
import { StatStrip } from "@/components/shared/stat-card";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { PLAN_BY_ID } from "@/data/plans";
import { money, number, percent, plural } from "@/lib/format";
import { useCompanies } from "@/store";
import type { PlanId } from "@/types";
import { AccountsCard, AddOnsCard, RevenueByPlanCard } from "./platform/plans/billing-cards";
import { type BillingPeriod, billingTotals, planStats } from "./platform/plans/billing";
import { EditPlanSheet } from "./platform/plans/edit-plan-sheet";
import { PlanCard } from "./platform/plans/plan-card";

const PERIODS: { value: BillingPeriod; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

export default function AdminPlansPage(): ReactElement {
  const companies = useCompanies();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  // Which plan the editor is open on; `opened` re-keys it so every opening starts from the plan's values.
  const [editing, setEditing] = useState<{ planId: PlanId; opened: number } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const stats = useMemo(() => planStats(companies), [companies]);
  const totals = useMemo(() => billingTotals(companies), [companies]);
  const suspended = companies.filter((company) => company.status === "suspended").length;
  // Trials and onboarding accounts count in MRR at list price (the platform's convention) without paying yet.
  const trials = companies.filter((company) => company.status === "trial" && company.mrr > 0).length;
  const onboarding = companies.filter((company) => company.status === "onboarding" && company.mrr > 0).length;
  // A count never wraps away from its noun ("· 1" at a line end, "suspended account at $0" below).
  const nb = (text: string): string => text.replace(" ", " ");
  const notYetBilled = [trials > 0 && nb(plural(trials, "trial")), onboarding > 0 && nb(`${number(onboarding)} onboarding`)]
    .filter(Boolean)
    .join(" and ");
  const inMrrHint =
    [
      notYetBilled && `${notYetBilled} at list price`,
      suspended > 0 && `${nb(plural(suspended, "suspended account"))} at ${money(0)}`,
    ]
      .filter(Boolean)
      .join(" · ") || "Every account is billed";

  return (
    <>
      <Page>
        <PageHeader
          actions={
            <SegmentedControl aria-label="Billing period" data-testid="billing-period" role="group">
              {PERIODS.map((option) => (
                <SegmentedControlItem
                  aria-pressed={option.value === period}
                  data-pressed={option.value === period ? "" : undefined}
                  data-value={option.value}
                  key={option.value}
                  onClick={() => setPeriod(option.value)}
                >
                  {option.label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          }
          description="Every plan includes a seat allowance and a number of industries. Industries beyond that bill as add-ons, so a company pays for exactly the trades it runs."
          title="Plans & billing"
        />

        <StatStrip
          items={[
            {
              label: period === "monthly" ? "MRR" : "ARR",
              value: money(period === "monthly" ? totals.mrr : totals.mrr * 12),
              hint: period === "monthly" ? `${money(totals.mrr * 12)} annual run rate` : `${money(totals.mrr)} a month`,
            },
            {
              label: "Accounts in MRR",
              value: number(totals.paying),
              hint: inMrrHint,
            },
            {
              label: "Average per account",
              value: totals.paying > 0 ? money(totals.arpa) : "—",
              hint: "ARPA, monthly",
            },
            {
              label: "Add-on MRR",
              value: money(totals.addOnMrr),
              hint: totals.mrr > 0 ? `${percent(totals.addOnMrr / totals.mrr, 1)} of MRR` : "No revenue yet",
            },
          ]}
        />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {stats.map((entry) => (
            <PlanCard
              key={entry.plan.id}
              onEdit={() => {
                setEditing((current) => ({ planId: entry.plan.id, opened: (current?.opened ?? 0) + 1 }));
                setEditorOpen(true);
              }}
              period={period}
              stats={entry}
            />
          ))}
        </div>

        <div className="grid min-w-0 gap-4 xl:grid-cols-3">
          <RevenueByPlanCard stats={stats} totalMrr={totals.mrr} />
          <AddOnsCard className="xl:col-span-2" companies={companies} />
        </div>

        <AccountsCard companies={companies} />
      </Page>
      {editing && (
        <EditPlanSheet
          key={`${editing.planId}-${editing.opened}`}
          onOpenChange={setEditorOpen}
          open={editorOpen}
          plan={PLAN_BY_ID[editing.planId]}
        />
      )}
    </>
  );
}

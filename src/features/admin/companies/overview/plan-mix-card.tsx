import { type ReactElement, useMemo } from "react";
import { paths } from "@/app/paths";
import { chartColor, Donut } from "@/components/charts";
import { SectionCard } from "@/components/shared/section-card";
import { PLAN_BY_ID } from "@/data/plans";
import { CardLink } from "@/features/dashboard/card-parts";
import { money, number, percent, plural } from "@/lib/format";
import { useCompanies } from "@/store";
import { planMix } from "../metrics";

/** Companies per plan, and how much of the MRR each plan brings in. */
export function PlanMixCard({ className }: { className?: string }): ReactElement {
  const companies = useCompanies();
  const mix = useMemo(() => planMix(companies), [companies]);
  const slices = mix.map((entry, index) => ({
    label: PLAN_BY_ID[entry.plan].name,
    value: entry.companies,
    color: chartColor(index),
  }));

  return (
    <SectionCard
      action={<CardLink to={paths.admin.plans}>Plans</CardLink>}
      className={className}
      contentClassName="flex flex-col gap-5"
      description="Companies per plan · share of MRR"
      title="Plan mix"
    >
      <Donut
        centerLabel={companies.length === 1 ? "company" : "companies"}
        centerValue={number(companies.length)}
        data={slices}
        format={(value) => plural(value, "company", "companies")}
        height={176}
        legend="none"
      />
      <ul className="flex flex-col">
        {/* Fixed number columns with tight gaps, so "Enterprise" keeps its room in a half-width card. */}
        <li aria-hidden="true" className="flex items-center gap-2 pb-2 text-muted-foreground text-xs">
          <span className="me-1 size-2 shrink-0" />
          <span className="flex-1">Plan</span>
          <span className="w-16 text-end">Companies</span>
          <span className="w-16 text-end">MRR</span>
          <span className="w-10 text-end">Share</span>
        </li>
        {mix.map((entry, index) => (
          <li className="flex items-center gap-2 border-t py-2 text-sm last:pb-0" key={entry.plan}>
            <span aria-hidden="true" className="me-1 size-2 shrink-0 rounded-full" style={{ backgroundColor: chartColor(index) }} />
            <span className="min-w-0 flex-1 truncate font-medium">{PLAN_BY_ID[entry.plan].name}</span>
            <span className="nums w-16 text-end text-muted-foreground tabular-nums">{number(entry.companies)}</span>
            <span className="nums w-16 text-end tabular-nums">{money(entry.mrr)}</span>
            <span className="nums w-10 text-end text-muted-foreground text-xs tabular-nums">{percent(entry.share)}</span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

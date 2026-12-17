/**
 * Billing figures for the plans page, from the live company list. MRR is what
 * the store computed for each company (plan + add-ons, nothing while
 * suspended), so these numbers always match the companies screens.
 */
import { LIVE_MODULES } from "@/data/modules";
import { PLANS } from "@/data/plans";
import type { Company, IndustryModule, Plan } from "@/types";
import { addOnMrr, billedAddOns } from "../selectors";

export type BillingPeriod = "monthly" | "yearly";

export interface PlanStats {
  plan: Plan;
  companies: Company[];
  /** Monthly recurring revenue from the plan's companies, add-ons included. */
  mrr: number;
}

export function planStats(companies: readonly Company[]): PlanStats[] {
  return PLANS.map((plan) => {
    const onPlan = companies.filter((company) => company.plan === plan.id);
    return { plan, companies: onPlan, mrr: onPlan.reduce((total, company) => total + company.mrr, 0) };
  });
}

export interface BillingTotals {
  mrr: number;
  /** Companies with a bill this month (suspended accounts pay nothing). */
  paying: number;
  /** Average revenue per paying account; 0 when nobody pays yet. */
  arpa: number;
  addOnMrr: number;
}

export function billingTotals(companies: readonly Company[]): BillingTotals {
  const mrr = companies.reduce((total, company) => total + company.mrr, 0);
  const paying = companies.filter((company) => company.mrr > 0).length;
  return {
    mrr,
    paying,
    arpa: paying > 0 ? mrr / paying : 0,
    addOnMrr: companies.reduce((total, company) => total + addOnMrr(company), 0),
  };
}

export interface AddOnRow {
  module: IndustryModule;
  /** Companies running the module, inside or beyond their plan allowance. */
  running: number;
  /** Companies paying for it as an add-on. */
  paying: number;
  mrr: number;
}

export function addOnRows(companies: readonly Company[]): AddOnRow[] {
  const billed = companies.map((company) => billedAddOns(company));
  return LIVE_MODULES.map((mod) => {
    const paying = billed.filter((ids) => ids.includes(mod.id)).length;
    return {
      module: mod,
      running: companies.filter((company) => company.modules.includes(mod.id)).length,
      paying,
      mrr: paying * mod.monthlyPrice,
    };
  });
}

/** The monthly price a yearly plan works out to, and what it saves against paying monthly. */
export function yearlyBreakdown(plan: Plan): { perMonth: number; saving: number } {
  return { perMonth: plan.priceYearly / 12, saving: plan.priceMonthly * 12 - plan.priceYearly };
}

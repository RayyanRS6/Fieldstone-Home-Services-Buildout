/**
 * Subscription plans and how a company's monthly price is worked out: a plan
 * covers a seat allowance and a number of industry modules, and every module
 * beyond that bills as an add-on.
 */
import type { ModuleId, Plan, PlanId } from "@/types";

/** Every plan by id. Typed as a record so a missing plan fails the typecheck. */
export const PLAN_BY_ID: Record<PlanId, Plan> = {
  starter: {
    id: "starter",
    name: "Starter",
    description: "For owner-operators and small crews running a single trade",
    priceMonthly: 149,
    priceYearly: 1490,
    seatsIncluded: 5,
    modulesIncluded: 1,
    features: [
      "Two-way GoHighLevel sync",
      "Lead pipeline and customer records",
      "Interactive price calculator",
      "Estimates from your price book",
      "Scheduling and dispatch calendar",
      "Technician mobile app (PWA)",
      "Email support",
    ],
  },
  growth: {
    id: "growth",
    name: "Growth",
    description: "For growing teams that want job costing, automations and clearer margins",
    priceMonthly: 349,
    priceYearly: 3490,
    seatsIncluded: 15,
    modulesIncluded: 2,
    features: [
      "Everything in Starter",
      "Job costing with budget vs. actual",
      "Expense tracking and approvals",
      "GoHighLevel automations and follow-ups",
      "Shared inbox for SMS, email and calls",
      "Team performance and revenue reports",
      "Priority chat support",
    ],
    highlighted: true,
  },
  scale: {
    id: "scale",
    name: "Scale",
    description: "For multi-trade operations running several crews and service lines",
    priceMonthly: 749,
    priceYearly: 7490,
    seatsIncluded: 40,
    modulesIncluded: 4,
    features: [
      "Everything in Growth",
      "Custom roles and permissions",
      "Revenue reporting across service lines",
      "API access and webhooks",
      "Branded estimator on your own domain",
      "Guided onboarding and data migration",
      "Phone support with a 4-hour response",
    ],
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    description: "For regional operators and franchise groups with security and rollout needs",
    priceMonthly: 1499,
    priceYearly: 14990,
    seatsIncluded: 150,
    modulesIncluded: 6,
    features: [
      "Everything in Scale",
      "Single sign-on (SAML SSO)",
      "Dedicated success manager",
      "Audit log and scheduled data exports",
      "Sandbox workspace for training",
      "99.9% uptime SLA",
      "Custom contract and invoicing",
    ],
  },
};

/** Plans in ladder order, cheapest first — for pricing tables and plan pickers. */
export const PLANS: Plan[] = Object.values(PLAN_BY_ID);

/**
 * Monthly add-on price (USD) of each industry module once a company is past
 * its plan's included count. Mirrors `IndustryModule.monthlyPrice`; kept here
 * so pricing maths never has to load the module catalog.
 */
export const MODULE_ADDON_PRICE: Record<ModuleId, number> = {
  hvac: 99,
  plumbing: 89,
  roofing: 99,
  renovation: 129,
  electrical: 89,
  landscaping: 69,
  pest_control: 59,
  cleaning: 59,
  garage_door: 59,
  painting: 69,
};

/**
 * Monthly recurring revenue for a plan and module mix: the plan price plus an
 * add-on for every module beyond the plan's included count. The plan absorbs
 * the priciest modules, so the billed extras are always the cheapest ones —
 * the result does not depend on the order modules were activated in.
 */
export function companyMrr(plan: PlanId, modules: ModuleId[]): number {
  const { priceMonthly, modulesIncluded } = PLAN_BY_ID[plan];
  const addOns = [...new Set(modules)]
    .map((moduleId) => MODULE_ADDON_PRICE[moduleId])
    .sort((a, b) => b - a)
    .slice(modulesIncluded);
  return addOns.reduce((total, price) => total + price, priceMonthly);
}

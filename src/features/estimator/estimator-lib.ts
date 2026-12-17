/**
 * Pure helpers for the customer estimator: what a choice does to the price,
 * the range the running estimate shows, the customer-facing name of an
 * industry. Every number comes from the pricing engine in `@/lib/calculator`
 * — nothing is priced here.
 */
import { describeEffect, evaluateCalculator, isAnswered, priceRange } from "@/lib/calculator";
import type { ModuleCatalog } from "@/lib/catalog";
import { MINUS, money } from "@/lib/format";
import type {
  CalcAnswers,
  CalcMultiQuestion,
  CalcQuestion,
  CalcResult,
  CalcService,
  CalcSingleQuestion,
  CalculatorConfig,
  ModuleId,
} from "@/types";

export type CalcAnswer = CalcAnswers[string];

/** How long the questionnaire takes, for the reassurance row. */
export const MINUTES_TO_COMPLETE = 2;

/** The house easing (--ease-out-quint) for motion/react transitions. */
export const EASE_OUT_QUINT: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * For the price bar's icons on the summary: hidden while the estimator is narrower than 22.25rem (phones under
 * ~388 px), where the widest range ("$31,600 – $40,300") and "Send estimate" only fit side by side without them.
 */
export const NARROW_BAR_HIDDEN = "@max-[22.25rem]/estimator:hidden";

/** "+$1,200" · "−$450" — a price change with a true minus. */
export function signedMoney(amount: number): string {
  return `${amount < 0 ? MINUS : "+"}${money(Math.abs(amount))}`;
}

/* ── Price impact of a choice ──────────────────────────────────────────── */

/** What one option does to the price, ready for its card. */
export interface PriceImpact {
  /** "+$1,200" · "−$200" · "Included" · "+$680 per room" */
  label: string;
  /** The dollar change, when it can be known at this point of the flow. */
  amount?: number;
  /** Second line for percentage choices: "+16%". */
  hint?: string;
}

/**
 * The answers on the branch before `questionId` — what a question's options
 * are priced against. Later answers are left out, so an option's impact is
 * its own line, not the knock-on effect on everything after it.
 */
function answersBefore(service: CalcService, answers: CalcAnswers, questionId: string): CalcAnswers {
  const { path } = evaluateCalculator(service, answers, 0);
  const before: CalcAnswers = {};
  for (const question of path) {
    if (question.id === questionId) break;
    const answer = answers[question.id];
    if (answer !== undefined) before[question.id] = answer;
  }
  return before;
}

/**
 * The price impact of every option of a choice question, evaluated against
 * the answers before it: "+$1,200", "Included", "−$200", or "+$1,050" with a
 * "+16%" hint for percentage options. A per-unit price whose count is asked
 * later reads as its rate ("+$680 per room").
 */
export function optionImpacts(
  service: CalcService,
  answers: CalcAnswers,
  question: CalcSingleQuestion | CalcMultiQuestion,
): Map<string, PriceImpact> {
  const before = answersBefore(service, answers, question.id);
  const base = evaluateCalculator(service, before, 0).total;
  const impacts = new Map<string, PriceImpact>();

  for (const option of question.options) {
    const effect = option.price;
    if (!effect) {
      impacts.set(option.id, { label: "Included", amount: 0 });
      continue;
    }
    const value: CalcAnswer = question.type === "single" ? option.id : [option.id];
    const countUnknown = effect.type === "per_unit" && typeof before[effect.unitQuestionId] !== "number";
    // One option alone is not a valid answer to a "pick at least two" question, so it cannot be evaluated by itself.
    if (countUnknown || !isAnswered(question, value)) {
      impacts.set(option.id, { label: describeEffect(effect, service) });
      continue;
    }
    const amount = evaluateCalculator(service, { ...before, [question.id]: value }, 0).total - base;
    impacts.set(option.id, {
      label: amount === 0 ? "Included" : signedMoney(amount),
      amount,
      hint: effect.type === "multiplier" && amount !== 0 ? describeEffect(effect, service) : undefined,
    });
  }
  return impacts;
}

/** What a multi-choice selection adds on top of the answers before it — the running "Add-ons: +$X". */
export function selectionImpact(
  service: CalcService,
  answers: CalcAnswers,
  question: CalcMultiQuestion,
  selection: string[],
): number {
  const before = answersBefore(service, answers, question.id);
  const base = evaluateCalculator(service, before, 0).total;
  return evaluateCalculator(service, { ...before, [question.id]: selection }, 0).total - base;
}

/* ── The running range ─────────────────────────────────────────────────── */

/** The running estimate as the estimate card and the price bar show it. */
export interface ShownEstimate {
  low: number;
  high: number;
  /**
   * The answers so far come to less than any finished estimate they can still reach (a question that always adds to
   * the price is still ahead), so the range shown is the cheapest of those estimates': the service's "From" price
   * and up.
   */
  starting: boolean;
}

/**
 * The range the running estimate shows: it never starts below the "From" price the service list prints
 * (`priceBounds(service, rangePct).min`). Until the answers come to more than `cheapestTotal` — the cheapest
 * finished estimate the answers so far can still reach (`cheapestCompletion(service, answers)`; with no answers
 * `priceBounds(service, 0).min`, whose range starts at that same "From" price) — it is that estimate's range; a
 * complete estimate always shows its own.
 */
export function shownEstimate(live: CalcResult, cheapestTotal: number, rangePct: number): ShownEstimate {
  if (live.complete || live.total >= cheapestTotal) return { low: live.low, high: live.high, starting: false };
  return { ...priceRange(cheapestTotal, rangePct), starting: true };
}

/* ── Drafts ────────────────────────────────────────────────────────────── */

/**
 * What a multi-choice or number question shows when it opens: the customer's
 * earlier answer, else nothing ticked / the question's default value.
 * Single-choice questions have no draft — picking an option is the answer.
 */
export function initialDraft(question: CalcQuestion, answers: CalcAnswers): CalcAnswer | undefined {
  const existing = answers[question.id];
  switch (question.type) {
    case "single":
      return undefined;
    case "multi":
      return Array.isArray(existing) ? existing : [];
    case "number":
      if (typeof existing === "number" && isAnswered(question, existing)) return existing;
      return Math.min(question.max, Math.max(question.min, question.defaultValue));
  }
}

/** Whether two answers say the same thing (selections compared item by item, in the question's order). */
export function sameAnswer(a: CalcAnswer | undefined, b: CalcAnswer | undefined): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((id, index) => id === b[index]);
  return a === b;
}

/* ── Names ─────────────────────────────────────────────────────────────── */

/** How a homeowner would name each trade. */
const INDUSTRY_NAME: Partial<Record<ModuleId, string>> = {
  hvac: "Heating & cooling",
  plumbing: "Plumbing",
  roofing: "Roofing & gutters",
  renovation: "Remodeling",
  electrical: "Electrical",
};

/**
 * The customer-facing name of an industry: a module narrowed to one service
 * line is called by that line ("Bathroom remodels"), so a bathroom-only
 * company never reads as a general remodeler.
 */
export function industryName(moduleId: ModuleId, entry: ModuleCatalog | undefined): string {
  if (entry?.scoped && entry.granted.length === 1) return entry.granted[0].name;
  return INDUSTRY_NAME[moduleId] ?? entry?.module.name ?? moduleId;
}

/** Calculators that can actually run: at least one service. */
export function runnableCalculators(calculators: CalculatorConfig[]): CalculatorConfig[] {
  return calculators.filter((config) => config.services.length > 0);
}

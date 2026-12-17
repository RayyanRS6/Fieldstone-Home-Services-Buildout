/**
 * Pricing engine for the customer-facing price calculator: one guided
 * questionnaire per service. Pure functions over the Calc* types (no React,
 * no store), so the public estimator, the workspace calculator page and the
 * admin catalog always show the same numbers.
 *
 * How a service is evaluated
 * - Walk from `firstQuestionId`. An answered single-choice question continues
 *   at the chosen option's `next`, falling back to the question's `next`;
 *   multi-choice and number questions continue at the question's `next`.
 *   A missing `next` ends the flow, and so does a dangling id or a loop.
 * - The first question on that walk without a valid answer is `current`.
 * - Price lines follow the walk: the base line, then one line per priced
 *   answer. Amounts are whole dollars, so the lines always add up to the total.
 *
 * Typical use
 *   const result = evaluateCalculator(service, answers, config.rangePct);
 *   // ask result.current, then: answers = pruneAnswers(service, { ...answers, [question.id]: value })
 *   // once result.complete: resultToLineItems(result) for the estimate, summarizeAnswers(...) for the lead
 */
import { MINUS, money } from "@/lib/format";
import type {
  CalcAnswers,
  CalcLine,
  CalcMultiQuestion,
  CalcNumberQuestion,
  CalcOption,
  CalcPriceEffect,
  CalcQuestion,
  CalcResult,
  CalcService,
  CalcSingleQuestion,
  CalculatorConfig,
  EstimateLineItem,
  LineItemKind,
} from "@/types";

/** Id of the base-price line in `CalcResult.lines`. */
export const BASE_LINE_ID = "base";

/** What `describeAnswer` returns for a missing or invalid answer. */
const NOT_ANSWERED = "Not answered";

/** `priceBounds` search limits: distinct routes through a service, and number questions whose min/max get combined. */
const MAX_ROUTES = 256;
const MAX_CORNER_QUESTIONS = 6;

type CalcAnswer = CalcAnswers[string];
type NextId = string | null | undefined;

/** A question paired with its validated answer. */
type AnsweredStep =
  | { type: "single"; question: CalcSingleQuestion; option: CalcOption }
  | { type: "multi"; question: CalcMultiQuestion; options: CalcOption[] }
  | { type: "number"; question: CalcNumberQuestion; value: number };

/** One question on the active branch; `step` is absent until it has a valid answer. */
interface Visit {
  question: CalcQuestion;
  step?: AnsweredStep;
}

/** A number answer on the branch, kept with its unit so per-unit lines can explain their math. */
interface Quantity {
  value: number;
  unit: string;
}

/* ── Formatting ────────────────────────────────────────────────────────── */

const quantityFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** Regular English plurals only ("rooms" → "room", "stories" → "story"); anything else is left alone. */
function singular(unit: string): string {
  if (/ies$/.test(unit)) return `${unit.slice(0, -3)}y`;
  if (/(ch|sh|x|ss)es$/.test(unit)) return unit.slice(0, -2);
  if (/[^s]s$/.test(unit)) return unit.slice(0, -1);
  return unit;
}

/** "1,850 sq ft" · "3 rooms" · "1 room" */
function formatQuantity(value: number, unit: string): string {
  const label = value === 1 ? singular(unit) : unit;
  return label ? `${quantityFormat.format(value)} ${label}` : quantityFormat.format(value);
}

/** "$4.25" · "$325" — cents only when the rate has them. */
function formatRate(amount: number): string {
  return money(amount, { cents: !Number.isInteger(amount) });
}

/** 1.15 → "+15%", 0.97 → "−3%" (a true minus sign, like every other formatter) */
function formatFactor(factor: number): string {
  const pct = Math.round((factor - 1) * 1000) / 10;
  return `${pct > 0 ? "+" : pct < 0 ? MINUS : ""}${Math.abs(pct)}%`;
}

/** Round to whole dollars, half away from zero. Floating-point noise is trimmed first, so 15% of $1,850 is $278, not $277. */
function wholeDollars(value: number): number {
  const dollars = Math.round(Math.round(Math.abs(value) * 1e6) / 1e6);
  return value < 0 && dollars !== 0 ? -dollars : dollars;
}

/* ── Answers ───────────────────────────────────────────────────────────── */

/** Validate an answer against its question. Returns nothing when the answer is missing or not acceptable. */
function resolveAnswer(question: CalcQuestion, answer: CalcAnswer | undefined): AnsweredStep | undefined {
  switch (question.type) {
    case "single": {
      if (typeof answer !== "string") return undefined;
      const option = question.options.find((o) => o.id === answer);
      return option ? { type: "single", question, option } : undefined;
    }
    case "multi": {
      if (!Array.isArray(answer)) return undefined;
      const picked = new Set(answer);
      // Options keep the question's order, whatever order they were ticked in.
      const options = question.options.filter((o) => picked.has(o.id));
      if (options.length !== picked.size || options.length < (question.min ?? 0)) return undefined;
      return { type: "multi", question, options };
    }
    case "number": {
      if (typeof answer !== "number" || !Number.isFinite(answer)) return undefined;
      if (answer < question.min || answer > question.max) return undefined;
      return { type: "number", question, value: answer };
    }
  }
}

function describeStep(step: AnsweredStep): string {
  switch (step.type) {
    case "single":
      return step.option.label;
    case "multi":
      return step.options.length > 0 ? step.options.map((o) => o.label).join(", ") : "None";
    case "number":
      return formatQuantity(step.value, step.question.unit);
  }
}

/**
 * Whether a question has a valid answer: an existing option id (single), a
 * list of existing option ids with at least `min` entries (multi), or a finite
 * number within `min`–`max` (number). An optional multi question still needs
 * an explicit answer — store `[]` once the customer skips or confirms it.
 */
export function isAnswered(question: CalcQuestion, answer: CalcAnswers[string] | undefined): boolean {
  return resolveAnswer(question, answer) !== undefined;
}

/** The answer in words: "Heat pump", "1,850 sq ft", "Smart thermostat, UV air purifier", "None" (or "Not answered"). */
export function describeAnswer(question: CalcQuestion, answer: CalcAnswers[string] | undefined): string {
  const step = resolveAnswer(question, answer);
  return step ? describeStep(step) : NOT_ANSWERED;
}

/* ── Flow ──────────────────────────────────────────────────────────────── */

function indexQuestions(service: CalcService): Map<string, CalcQuestion> {
  return new Map(service.questions.map((question) => [question.id, question]));
}

function nextIdAfter(step: AnsweredStep): NextId {
  return step.type === "single" ? step.option.next || step.question.next : step.question.next;
}

/** Where the flow continues past a question that has no answer yet. */
function defaultNextId(question: CalcQuestion): NextId {
  if (question.next) return question.next;
  if (question.type !== "single") return null;
  // No `next` of its own but every option continues somewhere: a pure fork, so assume its first branch.
  const [first] = question.options;
  return first && question.options.every((option) => option.next) ? first.next : null;
}

/**
 * Every question on the active branch, in order. Answered questions route by
 * their answer; unanswered ones are passed on the default route, so answers
 * further along stay on the branch while an earlier question is being redone.
 */
function traceFlow(service: CalcService, answers: CalcAnswers): Visit[] {
  const byId = indexQuestions(service);
  const seen = new Set<string>();
  const visits: Visit[] = [];
  let id: NextId = service.firstQuestionId;
  while (id) {
    const question = byId.get(id);
    // A dangling id or a loop back to an earlier question ends the flow instead of hanging it.
    if (!question || seen.has(id)) break;
    seen.add(id);
    const step = resolveAnswer(question, answers[id]);
    visits.push({ question, step });
    id = step ? nextIdAfter(step) : defaultNextId(question);
  }
  return visits;
}

/** The answered questions at the start of the branch — everything before the first gap. */
function answeredSteps(visits: Visit[]): AnsweredStep[] {
  const steps: AnsweredStep[] = [];
  for (const visit of visits) {
    if (!visit.step) break;
    steps.push(visit.step);
  }
  return steps;
}

/**
 * Drop answers to questions that are no longer on the active branch (for
 * example after the customer goes back and picks a different option). Answers
 * on the branch are kept as they are, even beyond a question that is being
 * redone. Returns the same object when there is nothing to drop.
 */
export function pruneAnswers(service: CalcService, answers: CalcAnswers): CalcAnswers {
  const active = new Set(traceFlow(service, answers).map((visit) => visit.question.id));
  const entries = Object.entries(answers);
  const kept = entries.filter(([questionId]) => active.has(questionId));
  return kept.length === entries.length ? answers : Object.fromEntries(kept);
}

/** The answered questions on the active branch with their answers in words — for review steps and lead notes. */
export function summarizeAnswers(
  service: CalcService,
  answers: CalcAnswers,
): { question: CalcQuestion; answer: string }[] {
  return answeredSteps(traceFlow(service, answers)).map((step) => ({
    question: step.question,
    answer: describeStep(step),
  }));
}

/**
 * The customer's answers the way the office reads them back — "Home size: 1,850 sq ft", "Shower type: Fully
 * tiled" — leaving out add-on questions they skipped. Lead notes and estimate scopes are built from these.
 */
export function answerPairs(service: CalcService, answers: CalcAnswers): string[] {
  return summarizeAnswers(service, answers)
    .filter((entry) => entry.answer !== "None")
    .map((entry) => `${questionLabel(entry.question)}: ${entry.answer}`);
}

/** Up to four short answers ("Home size: 1,850 sq ft · System type: Heat pump") — what a lead card has room for. */
export function briefAnswers(service: CalcService, answers: CalcAnswers): string {
  return answerPairs(service, answers)
    .filter((pair) => pair.length <= 48)
    .slice(0, 4)
    .join(" · ");
}

/**
 * The scope of an estimate a customer built in the price calculator. The seeded data uses the same words
 * (src/data/gen/estimating.ts), so live and seeded estimates read alike.
 */
export function calculatorScope(service: CalcService, answers: CalcAnswers): string {
  const pairs = answerPairs(service, answers);
  return `Built by the customer in the online price calculator.${pairs.length > 0 ? ` ${pairs.join(" · ")}.` : ""} Final pricing is confirmed after a site visit.`;
}

/**
 * The notes on a lead that came in through the price calculator — "Built their own estimate in the price
 * calculator. Home size: 1,850 sq ft · System type: Heat pump." — then the customer's own note, if any.
 */
export function calculatorLeadNotes(service: CalcService, answers: CalcAnswers, note?: string): string {
  const brief = briefAnswers(service, answers);
  const story = `Built their own estimate in the price calculator.${brief ? ` ${brief}.` : ""}`;
  const extra = note?.trim();
  return extra ? `${story} ${extra}` : story;
}

/** Where the customer is, for "Question 3 of 6": questions answered so far and all questions on the active branch. */
export function countSteps(service: CalcService, answers: CalcAnswers): { answered: number; total: number } {
  const visits = traceFlow(service, answers);
  return { answered: answeredSteps(visits).length, total: visits.length };
}

/* ── Pricing ───────────────────────────────────────────────────────────── */

/** Whole-dollar amount an effect adds on top of `subtotal`. `unitsFor` gives the number answered for a question on the branch (0 if none). */
function effectAmount(
  effect: CalcPriceEffect,
  subtotal: number,
  unitsFor: (questionId: string) => number,
): number {
  switch (effect.type) {
    case "flat":
      return wholeDollars(effect.amount);
    case "per_unit":
      return wholeDollars(effect.amount * unitsFor(effect.unitQuestionId));
    case "multiplier":
      return wholeDollars(subtotal * (effect.factor - 1));
  }
}

/** The math behind a per-unit or percentage line. Flat amounts need no explanation. */
function effectDetail(
  effect: CalcPriceEffect,
  subtotal: number,
  quantities: ReadonlyMap<string, Quantity>,
): string | undefined {
  switch (effect.type) {
    case "flat":
      return undefined;
    case "per_unit": {
      const quantity = quantities.get(effect.unitQuestionId);
      return quantity
        ? `${formatQuantity(quantity.value, quantity.unit)} × ${formatRate(effect.amount)}`
        : undefined;
    }
    case "multiplier":
      return `${formatFactor(effect.factor)} of ${money(subtotal)}`;
  }
}

/**
 * How picking an option changes the price, for option cards and editors:
 * "+$1,200", "−$450", "+$680 per room", "+16%". A number question's own rate
 * reads the same way when passed as a per-unit effect on itself.
 */
export function describeEffect(effect: CalcPriceEffect, service: CalcService): string {
  const signed = (amount: number): string => `${amount < 0 ? MINUS : "+"}${formatRate(Math.abs(amount))}`;
  switch (effect.type) {
    case "flat":
      return signed(effect.amount);
    case "per_unit": {
      const unitQuestion = service.questions.find((question) => question.id === effect.unitQuestionId);
      const unit = unitQuestion?.type === "number" ? singular(unitQuestion.unit) : "";
      return `${signed(effect.amount)} ${unit ? `per ${unit}` : "each"}`;
    }
    case "multiplier":
      return formatFactor(effect.factor);
  }
}

/**
 * What a question is called where its answer is listed rather than asked —
 * price lines, the review step, lead notes: its `summary` ("Shower type"),
 * or the question itself when it has none.
 */
export function questionLabel(question: CalcQuestion): string {
  return question.summary?.trim() || question.title;
}

/**
 * Price lines for the answered part of a branch, in walk order.
 * Labels: single-choice lines read "Shower type — Fully tiled" (a lone option
 * such as "Attic" means little on an estimate), multi-choice lines use the
 * option label (add-ons name themselves), number lines read "Home size —
 * 1,850 sq ft". An option's `lineLabel` replaces the whole label when the
 * customer-facing wording would read oddly on an estimate. Zero-amount lines
 * are left out.
 */
function priceLines(service: CalcService, steps: AnsweredStep[]): CalcLine[] {
  const quantities = new Map<string, Quantity>();
  for (const step of steps) {
    if (step.type === "number") quantities.set(step.question.id, { value: step.value, unit: step.question.unit });
  }
  const unitsFor = (questionId: string): number => quantities.get(questionId)?.value ?? 0;

  const lines: CalcLine[] = [];
  let subtotal = 0;
  const add = (line: CalcLine): void => {
    if (line.amount === 0) return;
    lines.push(line);
    subtotal += line.amount;
  };
  const addOption = (question: CalcSingleQuestion | CalcMultiQuestion, option: CalcOption, label: string): void => {
    if (!option.price) return;
    add({
      id: `${question.id}:${option.id}`,
      label: option.lineLabel?.trim() || label,
      detail: effectDetail(option.price, subtotal, quantities),
      amount: effectAmount(option.price, subtotal, unitsFor),
    });
  };

  add({ id: BASE_LINE_ID, label: service.baseLabel, amount: wholeDollars(service.basePrice) });
  for (const step of steps) {
    switch (step.type) {
      case "single":
        addOption(step.question, step.option, `${questionLabel(step.question)} — ${step.option.label}`);
        break;
      case "multi":
        for (const option of step.options) addOption(step.question, option, option.label);
        break;
      case "number": {
        const { question, value } = step;
        if (!question.pricePerUnit) break;
        const quantity = formatQuantity(value, question.unit);
        add({
          id: question.id,
          label: `${questionLabel(question)} — ${quantity}`,
          detail: `${quantity} × ${formatRate(question.pricePerUnit)}`,
          amount: wholeDollars(value * question.pricePerUnit),
        });
        break;
      }
    }
  }
  return lines;
}

/** Round to the step people quote prices in: $10 below $2k, $50 below $20k, $100 above. */
export function friendlyRound(value: number): number {
  const size = Math.abs(value);
  const step = size < 2_000 ? 10 : size < 20_000 ? 50 : 100;
  return Math.round(value / step) * step;
}

/**
 * The range shown for a total: total × (1 ∓ rangePct), each end rounded to a
 * friendly step and never past the total itself. A range of 0 returns the
 * exact total for both ends.
 */
export function priceRange(total: number, rangePct: number): { low: number; high: number } {
  const pct = Number.isFinite(rangePct) ? Math.min(Math.max(rangePct, 0), 1) : 0;
  if (pct === 0) return { low: total, high: total };
  return {
    low: Math.min(total, friendlyRound(total * (1 - pct))),
    high: Math.max(total, friendlyRound(total * (1 + pct))),
  };
}

/**
 * Evaluate a service against the customer's answers so far: the questions on
 * the active branch, the next question to ask, progress, and the running
 * price with its low/high range.
 */
export function evaluateCalculator(service: CalcService, answers: CalcAnswers, rangePct: number): CalcResult {
  const visits = traceFlow(service, answers);
  const steps = answeredSteps(visits);
  const current = steps.length < visits.length ? visits[steps.length].question : undefined;

  const lines = priceLines(service, steps);
  const total = Math.max(0, lines.reduce((sum, line) => sum + line.amount, 0));

  return {
    path: visits.slice(0, steps.length + 1).map((visit) => visit.question),
    current,
    complete: !current,
    // Answered ÷ (answered + still ahead), counting unanswered questions along their default route.
    progress: current ? steps.length / visits.length : 1,
    lines,
    total,
    ...priceRange(total, rangePct),
  };
}

/* ── Price bounds ──────────────────────────────────────────────────────── */

/** One stop on a route through a service. For a choice question, `choices` are the options that keep the flow on this route. */
type RouteStop =
  | { type: "single"; choices: CalcOption[] }
  | { type: "multi"; question: CalcMultiQuestion }
  | { type: "number"; question: CalcNumberQuestion };

type AmountOf = (option: CalcOption, subtotal: number) => number;
/** Math.min for the cheapest path, Math.max for the most expensive one. */
type Best = (a: number, b: number) => number;

/** Every distinct sequence of questions a customer can complete, capped at MAX_ROUTES. */
function listRoutes(service: CalcService): RouteStop[][] {
  const byId = indexQuestions(service);
  const routes: RouteStop[][] = [];
  const visit = (id: NextId, route: RouteStop[], seen: ReadonlySet<string>): void => {
    if (routes.length >= MAX_ROUTES) return;
    const question = id ? byId.get(id) : undefined;
    if (!question || seen.has(question.id)) {
      routes.push(route);
      return;
    }
    const seenHere = new Set(seen).add(question.id);
    switch (question.type) {
      case "single": {
        // Options that continue at the same question share a route, so only real forks multiply the search.
        // A question without options cannot be answered: no route is recorded through it.
        const forks = new Map<string, CalcOption[]>();
        for (const option of question.options) {
          const target = option.next || question.next || "";
          forks.set(target, [...(forks.get(target) ?? []), option]);
        }
        for (const [target, choices] of forks) visit(target, [...route, { type: "single", choices }], seenHere);
        return;
      }
      case "multi":
        // Needs more picks than it has options: no complete path runs through here either.
        if ((question.min ?? 0) > question.options.length) return;
        visit(question.next, [...route, { type: "multi", question }], seenHere);
        return;
      case "number":
        visit(question.next, [...route, { type: "number", question }], seenHere);
        return;
    }
  };
  visit(service.firstQuestionId, [], new Set());
  return routes;
}

/** Min/max combinations for the number questions on a route — all of them while that stays small, else just all-min and all-max. */
function numberCorners(questions: CalcNumberQuestion[]): Map<string, number>[] {
  if (questions.length > MAX_CORNER_QUESTIONS) {
    return [
      new Map(questions.map((question) => [question.id, question.min])),
      new Map(questions.map((question) => [question.id, question.max])),
    ];
  }
  let corners: Map<string, number>[] = [new Map()];
  for (const question of questions) {
    corners = corners.flatMap((corner) => [
      new Map(corner).set(question.id, question.min),
      new Map(corner).set(question.id, question.max),
    ]);
  }
  return corners;
}

/**
 * Best subtotal after a multi-choice question. `reach[n]` is the best subtotal
 * with n options taken so far, counting no further than the required minimum —
 * so a minimum can force in options that move the price the wrong way, and
 * without one this is simply "take whatever helps".
 */
function multiExtreme(question: CalcMultiQuestion, subtotal: number, amountOf: AmountOf, best: Best): number {
  const required = Math.min(question.min ?? 0, question.options.length);
  let reach: (number | undefined)[] = [subtotal, ...new Array<undefined>(required)];
  for (const option of question.options) {
    // Skipping the option leaves every count where it is; taking it moves one count up.
    const next = [...reach];
    reach.forEach((running, taken) => {
      if (running === undefined) return;
      const count = Math.min(taken + 1, required);
      const withOption = running + amountOf(option, running);
      const known = next[count];
      next[count] = known === undefined ? withOption : best(known, withOption);
    });
    reach = next;
  }
  return reach[required] ?? subtotal;
}

/**
 * Cheapest or most expensive total along one route with its number answers
 * fixed. Every step only grows with the subtotal coming into it (as long as
 * multipliers are not negative), so the best choice at each step gives the
 * best total overall.
 */
function routeExtreme(
  service: CalcService,
  route: RouteStop[],
  values: ReadonlyMap<string, number>,
  best: Best,
): number {
  const unitsFor = (questionId: string): number => values.get(questionId) ?? 0;
  const amountOf: AmountOf = (option, subtotal) =>
    option.price ? effectAmount(option.price, subtotal, unitsFor) : 0;

  let subtotal = wholeDollars(service.basePrice);
  for (const stop of route) {
    switch (stop.type) {
      case "single": {
        const entering = subtotal;
        subtotal = stop.choices
          .map((option) => entering + amountOf(option, entering))
          .reduce((a, b) => best(a, b));
        break;
      }
      case "multi":
        subtotal = multiExtreme(stop.question, subtotal, amountOf, best);
        break;
      case "number":
        subtotal += wholeDollars(unitsFor(stop.question.id) * (stop.question.pricePerUnit ?? 0));
        break;
    }
  }
  return Math.max(0, subtotal);
}

/**
 * The span of finished estimates a service can produce: `min` is the low end
 * of its cheapest path, `max` the high end of its most expensive one — for
 * "from $X" labels. Number questions are tried at their min and max, and the
 * search is bounded, so it stays fast on large questionnaires.
 */
export function priceBounds(service: CalcService, rangePct: number): { min: number; max: number } {
  let cheapest = Number.POSITIVE_INFINITY;
  let priciest = Number.NEGATIVE_INFINITY;
  for (const route of listRoutes(service)) {
    const numberQuestions = route.flatMap((stop) => (stop.type === "number" ? [stop.question] : []));
    for (const values of numberCorners(numberQuestions)) {
      cheapest = Math.min(cheapest, routeExtreme(service, route, values, Math.min));
      priciest = Math.max(priciest, routeExtreme(service, route, values, Math.max));
    }
  }
  // No path can be completed (e.g. a choice question without options): quote the base price.
  if (!Number.isFinite(cheapest)) {
    cheapest = Math.max(0, wholeDollars(service.basePrice));
    priciest = cheapest;
  }
  return { min: priceRange(cheapest, rangePct).low, max: priceRange(priciest, rangePct).high };
}

/**
 * The cheapest finished estimate the answers so far still allow: `priceBounds(service, 0).min` with every
 * answered question on the branch held to its answer — a choice to the option picked, add-ons to the ones
 * ticked, a number to its value. With no answers it is the service's own cheapest estimate, and it never
 * comes out below it. For the running "starting price" once the customer has picked a path.
 */
export function cheapestCompletion(service: CalcService, answers: CalcAnswers): number {
  const kept = pruneAnswers(service, answers);
  const narrowed: CalcService = {
    ...service,
    questions: service.questions.map((question): CalcQuestion => {
      const step = resolveAnswer(question, kept[question.id]);
      switch (step?.type) {
        case "single":
          return { ...step.question, options: [step.option] };
        case "multi":
          return { ...step.question, options: step.options, min: step.options.length };
        case "number":
          return { ...step.question, min: step.value, max: step.value };
        default:
          return question;
      }
    }),
  };
  return priceBounds(narrowed, 0).min;
}

/** Headline numbers for a calculator: how much it covers and the price span across all of its services. */
export function calculatorStats(config: CalculatorConfig): {
  services: number;
  questions: number;
  from: number;
  upTo: number;
} {
  const bounds = config.services.map((service) => priceBounds(service, config.rangePct));
  return {
    services: config.services.length,
    questions: config.services.reduce((count, service) => count + service.questions.length, 0),
    from: bounds.length > 0 ? Math.min(...bounds.map((b) => b.min)) : 0,
    upTo: bounds.length > 0 ? Math.max(...bounds.map((b) => b.max)) : 0,
  };
}

/* ── Estimates ─────────────────────────────────────────────────────────── */

/** Wording that makes a calculator line obviously labor or obviously materials. */
const LABOR_WORDS =
  /\b(labou?r|installation|removal|haul[- ]?away|tune[- ]?up|diagnostic|service (call|visit)|trip charge)\b/i;
const MATERIAL_WORDS = /\b(materials?|supplies|parts)\b/i;
/** Plans, warranties and discounts are neither, whatever else their label mentions. */
const NEITHER_WORDS = /\b(warranty|membership|plan|discount|credit)\b/i;

/** "other" unless the label plainly names labor or materials (and not both — a bundle stays "other"). */
function lineKind(line: CalcLine): LineItemKind {
  if (line.amount < 0 || NEITHER_WORDS.test(line.label)) return "other";
  const labor = LABOR_WORDS.test(line.label);
  const material = MATERIAL_WORDS.test(line.label);
  if (labor === material) return "other";
  return labor ? "labor" : "material";
}

/**
 * Turn an evaluated calculator result into estimate line items: one item per
 * price line (qty 1), so the items add up to `result.total` exactly. `costRatio`
 * is the share of each price assumed to be cost; discounts carry no cost.
 */
export function resultToLineItems(result: CalcResult, costRatio = 0.6): EstimateLineItem[] {
  return result.lines.map((line) => ({
    id: `calc:${line.id}`,
    kind: lineKind(line),
    name: line.label,
    description: line.detail,
    qty: 1,
    unit: "ea",
    unitPrice: line.amount,
    unitCost: line.amount > 0 ? wholeDollars(line.amount * costRatio) : 0,
  }));
}

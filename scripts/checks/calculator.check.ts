/**
 * Runtime checks for the calculator engine (src/lib/calculator.ts) and for
 * every industry module's calculator data.
 *
 *   node scripts/run-ts.mjs scripts/checks/calculator.check.ts
 *
 * Part 1 pins the engine's behavior on a small fixture with hand-computed
 * numbers. Part 2 is generic over MODULES — modules without a calculator (or
 * without services) are skipped — so a new industry is validated as soon as
 * its data lands. A module's flows must also name one of its service
 * categories, be walked path by path in full, and read like an estimate: short
 * question summaries, and price lines that never sound like the customer
 * talking. Every failure is collected and thrown at the end; a clean run
 * prints a short summary.
 */
import { BoxIcon } from "lucide-react";
import { MODULES } from "@/data/modules";
import {
  BASE_LINE_ID,
  calculatorStats,
  countSteps,
  describeAnswer,
  describeEffect,
  evaluateCalculator,
  friendlyRound,
  isAnswered,
  priceBounds,
  priceRange,
  pruneAnswers,
  questionLabel,
  resultToLineItems,
  summarizeAnswers,
} from "@/lib/calculator";
import { money } from "@/lib/format";
import type {
  CalcAnswers,
  CalcMultiQuestion,
  CalcNumberQuestion,
  CalcQuestion,
  CalcResult,
  CalcService,
  CalcSingleQuestion,
  IndustryModule,
} from "@/types";

type Answer = CalcAnswers[string];
type Bounds = { min: number; max: number };
type Check = (condition: boolean, message: string, detail?: () => string) => void;

/**
 * Finished paths walked per service before the walk gives up (bounds are then only checked for containment).
 * A module flow must stay under it: a partial walk would silently skip its exact-bounds and wording checks.
 */
const MAX_PATHS = 50_000;
/** Multi-choice questions with more options than this are sampled instead of trying every subset (same rule for modules). */
const MAX_SUBSET_OPTIONS = 6;
/** An answer key that belongs to no question — pruning must always drop it. */
const STRAY_ID = "__not-a-question__";
/** A question's summary heads its price lines, the review step and lead notes. */
const MAX_SUMMARY = 24;
/** An option's lineLabel is a whole estimate row on a phone. */
const MAX_LINE_LABEL = 48;

/* ── Failure collection ────────────────────────────────────────────────── */

/** message → detail of its first occurrence, so thousands of paths failing the same way read as one line. */
const failures = new Map<string, string>();
let assertions = 0;

function scoped(scope: string): Check {
  return (condition, message, detail) => {
    assertions += 1;
    const key = `${scope}: ${message}`;
    if (!condition && !failures.has(key)) failures.set(key, detail ? detail() : "");
  };
}

const same = (actual: unknown, expected: unknown): boolean => JSON.stringify(actual) === JSON.stringify(expected);
const got = (actual: unknown) => (): string => `got ${JSON.stringify(actual)}`;
const ids = (items: { id: string }[]): string[] => items.map((item) => item.id);

/** Answers as a string that ignores key order. */
const canonical = (answers: CalcAnswers): string =>
  JSON.stringify(Object.entries(answers).sort(([a], [b]) => a.localeCompare(b)));

/* ── Generic service checks ────────────────────────────────────────────── */

/** Static shape: ids are unique and every `next` / `unitQuestionId` points at a real question. */
function checkStructure(service: CalcService, check: Check): void {
  const byId = new Map<string, CalcQuestion>();
  for (const question of service.questions) {
    check(!byId.has(question.id), `duplicate question id "${question.id}"`);
    byId.set(question.id, question);
  }
  check(service.questions.length > 0, "has no questions");
  check(byId.has(service.firstQuestionId), `firstQuestionId "${service.firstQuestionId}" does not exist`);
  check(Number.isFinite(service.basePrice) && service.basePrice >= 0, "basePrice must be zero or more");

  for (const question of service.questions) {
    const at = `question "${question.id}"`;
    if (typeof question.next === "string") {
      check(byId.has(question.next), `${at}: next "${question.next}" does not exist`);
    }
    if (question.type === "number") {
      check(question.min < question.max, `${at}: min must be below max`);
      check(question.step > 0, `${at}: step must be positive`);
      check(
        question.defaultValue >= question.min && question.defaultValue <= question.max,
        `${at}: defaultValue is outside min–max`,
      );
      for (const preset of question.presets ?? []) {
        check(
          preset.value >= question.min && preset.value <= question.max,
          `${at}: preset "${preset.label}" is outside min–max`,
        );
      }
      continue;
    }
    check(question.options.length > 0, `${at}: has no options`);
    check(new Set(ids(question.options)).size === question.options.length, `${at}: duplicate option ids`);
    if (question.type === "multi") {
      check((question.min ?? 0) <= question.options.length, `${at}: min is larger than its number of options`);
    }
    for (const option of question.options) {
      const where = `${at} option "${option.id}"`;
      if (option.next !== undefined) {
        check(question.type === "single", `${where}: next is only followed on single-choice questions`);
        check(byId.has(option.next), `${where}: next "${option.next}" does not exist`);
      }
      if (option.price?.type === "per_unit") {
        check(
          byId.get(option.price.unitQuestionId)?.type === "number",
          `${where}: unitQuestionId "${option.price.unitQuestionId}" is not a number question`,
        );
      }
      if (option.price?.type === "multiplier") {
        check(option.price.factor > 0, `${where}: multiplier factor must be positive`);
      }
    }
  }
}

/** Every branch terminates (no loop through any combination of `next`s) and every question can be reached. */
function checkGraph(service: CalcService, check: Check): void {
  const byId = new Map(service.questions.map((question) => [question.id, question]));
  const targets = (question: CalcQuestion): string[] => {
    const next = question.type === "single" ? question.options.map((o) => o.next || question.next) : [question.next];
    return [...new Set(next.filter((id): id is string => typeof id === "string" && id !== ""))];
  };
  const finished = new Set<string>();
  const onStack = new Set<string>();
  const visit = (id: string): void => {
    if (finished.has(id)) return;
    if (onStack.has(id)) {
      check(false, `the flow loops back to question "${id}"`);
      return;
    }
    const question = byId.get(id);
    if (!question) return;
    onStack.add(id);
    for (const target of targets(question)) visit(target);
    onStack.delete(id);
    finished.add(id);
  };
  visit(service.firstQuestionId);
  for (const question of service.questions) {
    check(finished.has(question.id), `question "${question.id}" can never be reached`);
  }
}

/** What a customer answers by accepting defaults: stay on the default route, skip optional extras, keep the preset number. */
function defaultAnswer(question: CalcQuestion): Answer {
  switch (question.type) {
    case "single":
      return (question.options.find((o) => !o.next) ?? question.options[0]).id;
    case "multi":
      return ids(question.options.slice(0, question.min ?? 0));
    case "number":
      return question.defaultValue;
  }
}

function subsets<T>(items: T[]): T[][] {
  return items.reduce<T[][]>((all, item) => [...all, ...all.map((set) => [...set, item])], [[]]);
}

/** Answers to try for a question. `exhaustive` is false when a large multi-choice question is only sampled. */
function candidateAnswers(question: CalcQuestion): { answers: Answer[]; exhaustive: boolean } {
  switch (question.type) {
    case "single":
      return { answers: ids(question.options), exhaustive: true };
    case "number":
      return { answers: [...new Set([question.min, question.defaultValue, question.max])], exhaustive: true };
    case "multi": {
      const optionIds = ids(question.options);
      const required = question.min ?? 0;
      if (optionIds.length > MAX_SUBSET_OPTIONS) {
        return { answers: [optionIds.slice(0, required), optionIds], exhaustive: false };
      }
      return { answers: subsets(optionIds).filter((set) => set.length >= required), exhaustive: true };
    }
  }
}

interface PathWalk {
  paths: number;
  exhaustive: boolean;
  /** Lowest `low` and highest `high` seen across finished paths. */
  lowest: number;
  highest: number;
  /** Off-branch answers that pruning removed across all paths (0 means the service has no real branch). */
  pruned: number;
  /** Every price-line label a finished path produced. */
  labels: Set<string>;
}

/** Checks that hold for one finished questionnaire. */
function checkFinishedPath(bounds: Bounds, answers: CalcAnswers, result: CalcResult, check: Check): void {
  const where = (): string => `answers ${canonical(answers)}`;
  check(result.complete && result.progress === 1, "a finished path must be complete with progress 1", where);
  check(
    same(ids(result.path).sort(), Object.keys(answers).sort()),
    "path does not match the answered questions",
    where,
  );
  check(
    result.path.every((question) => isAnswered(question, answers[question.id])),
    "a question on a finished path is unanswered",
    where,
  );

  const lineSum = result.lines.reduce((sum, line) => sum + line.amount, 0);
  check(result.total === Math.max(0, lineSum), "total is not the sum of its lines", where);
  check(
    result.lines.every((line) => Number.isInteger(line.amount) && line.amount !== 0),
    "lines must be non-zero whole dollars",
    where,
  );
  check(new Set(ids(result.lines)).size === result.lines.length, "duplicate line ids", where);
  // One estimate lists each thing once: a label twice reads like a billing mistake, a summary twice like a form bug.
  check(
    new Set(result.lines.map((line) => line.label)).size === result.lines.length,
    "two price lines on one estimate share a label",
    () => `${result.lines.map((line) => line.label).join(" | ")}, ${where()}`,
  );
  const asked = result.path.map((question) => questionLabel(question));
  check(new Set(asked).size === asked.length, "two questions on one path share a summary", () => `${asked.join(" | ")}, ${where()}`);
  check(result.low <= result.total && result.total <= result.high, "total is outside its own range", where);
  check(
    bounds.min <= result.low && result.high <= bounds.max,
    "estimate falls outside priceBounds",
    () => `${money(result.low)}–${money(result.high)} vs ${money(bounds.min)}–${money(bounds.max)}, ${where()}`,
  );

  // A per-unit option is silently free when its number question is not asked on this path.
  for (const question of result.path) {
    if (question.type === "number") continue;
    const answer = answers[question.id];
    const chosen = question.options.filter((o) => (Array.isArray(answer) ? answer.includes(o.id) : answer === o.id));
    for (const option of chosen) {
      if (option.price?.type !== "per_unit") continue;
      const unitQuestionId = option.price.unitQuestionId;
      check(
        result.path.some((asked) => asked.id === unitQuestionId),
        `option "${question.id}:${option.id}" is priced per unit of "${unitQuestionId}", which this path never asks`,
        where,
      );
    }
  }

  const items = resultToLineItems(result);
  const itemSum = items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
  check(items.length === result.lines.length, "resultToLineItems must return one item per line", where);
  check(
    lineSum < 0 || itemSum === result.total,
    "line items do not add up to the total",
    () => `${itemSum} vs ${result.total}, ${where()}`,
  );
  check(new Set(ids(items)).size === items.length, "duplicate line item ids", where);
  check(
    items.every((item) => item.unitCost >= 0 && item.unitCost <= Math.abs(item.unitPrice)),
    "line item cost is out of range",
    where,
  );
}

/** Walk every way through a service (bounded), checking each finished path. */
function walkAllPaths(service: CalcService, rangePct: number, bounds: Bounds, check: Check): PathWalk {
  const walk: PathWalk = {
    paths: 0,
    exhaustive: true,
    lowest: Infinity,
    highest: -Infinity,
    pruned: 0,
    labels: new Set(),
  };
  // A valid answer to every question of the service, on whichever branch it sits.
  const everything: CalcAnswers = Object.fromEntries(service.questions.map((q) => [q.id, defaultAnswer(q)]));

  const visit = (answers: CalcAnswers, depth: number): void => {
    if (walk.paths >= MAX_PATHS) {
      walk.exhaustive = false;
      return;
    }
    const result = evaluateCalculator(service, answers, rangePct);
    const { current } = result;
    const steps = countSteps(service, answers);
    check(
      steps.answered === Object.keys(answers).length &&
        (current ? result.progress === steps.answered / steps.total : steps.answered === steps.total),
      "countSteps must agree with evaluateCalculator",
      () => `${JSON.stringify(steps)} at ${canonical(answers)}`,
    );
    if (!current) {
      walk.paths += 1;
      walk.lowest = Math.min(walk.lowest, result.low);
      walk.highest = Math.max(walk.highest, result.high);
      for (const line of result.lines) walk.labels.add(line.label);
      checkFinishedPath(bounds, answers, result, check);

      // Nothing to drop → the same object back. Buried among answers to every other question → only this path survives.
      check(
        pruneAnswers(service, answers) === answers,
        "pruneAnswers must return the same object when nothing is off-branch",
      );
      const mixed: CalcAnswers = { ...everything, ...answers, [STRAY_ID]: 1 };
      const pruned = pruneAnswers(service, mixed);
      check(
        canonical(pruned) === canonical(answers),
        "pruneAnswers must keep exactly the answers on the active branch",
        () => `${canonical(mixed)} → ${canonical(pruned)}`,
      );
      walk.pruned += service.questions.length - result.path.length;
      return;
    }
    check(result.progress >= 0 && result.progress < 1, "progress must stay within 0–1 until the last answer");
    if (depth >= service.questions.length) {
      check(false, "the flow keeps asking after every question was answered");
      return;
    }
    const candidates = candidateAnswers(current);
    if (!candidates.exhaustive) walk.exhaustive = false;
    for (const answer of candidates.answers) visit({ ...answers, [current.id]: answer }, depth + 1);
  };

  visit({}, 0);
  return walk;
}

/** All checks for one service. Returns its path walk for the summary, or nothing when the structure is already broken. */
function checkService(scope: string, service: CalcService, rangePct: number): PathWalk | undefined {
  const check = scoped(scope);
  const failuresBefore = failures.size;
  checkStructure(service, check);
  checkGraph(service, check);
  // Dynamic checks on a broken graph only add noise.
  if (failures.size > failuresBefore) return undefined;

  const base = Math.round(service.basePrice);
  const bounds = priceBounds(service, rangePct);

  // Nothing answered yet: the base price, waiting on the first question.
  const empty = evaluateCalculator(service, {}, rangePct);
  check(empty.total === base, "an empty answer set must cost the base price", got(empty.total));
  check(
    empty.current?.id === service.firstQuestionId,
    "an empty answer set must wait on the first question",
    got(empty.current?.id),
  );
  check(!empty.complete && empty.progress === 0, "an empty answer set must show zero progress", got(empty.progress));
  check(same(ids(empty.path), [service.firstQuestionId]), "an empty answer set must have a one-question path");
  check(
    same(ids(empty.lines), base === 0 ? [] : [BASE_LINE_ID]),
    "an empty answer set must list only the base line",
    got(empty.lines),
  );
  check(!isAnswered(empty.path[0], undefined), "isAnswered must be false for a missing answer");

  // The default path: accept every default until the flow ends.
  let answers: CalcAnswers = {};
  let result = empty;
  for (let step = 0; result.current && step < service.questions.length; step += 1) {
    answers = { ...answers, [result.current.id]: defaultAnswer(result.current) };
    result = evaluateCalculator(service, answers, rangePct);
  }
  check(result.complete && result.progress === 1 && !result.current, "the default path must finish with progress 1");
  check(
    bounds.min <= result.total && result.total <= bounds.max,
    "the default total must sit inside priceBounds",
    got([bounds.min, result.total, bounds.max]),
  );
  const summary = summarizeAnswers(service, answers);
  check(
    same(summary.map((entry) => entry.question.id), ids(result.path)),
    "summarizeAnswers must cover the answered path",
  );
  check(
    summary.every(
      (entry) => entry.answer !== "" && entry.answer === describeAnswer(entry.question, answers[entry.question.id]),
    ),
    "summarizeAnswers must describe each answer the way describeAnswer does",
  );
  check(
    canonical(pruneAnswers(service, { ...answers, [STRAY_ID]: 1 })) === canonical(answers),
    "pruneAnswers must drop answers to unknown questions",
  );

  // Every other path, and whether the bounds are exactly the cheapest and most expensive of them.
  const walk = walkAllPaths(service, rangePct, bounds, check);
  check(walk.paths > 0, "no path through the service can be finished");
  if (walk.exhaustive && walk.paths > 0) {
    check(
      bounds.min === walk.lowest,
      "priceBounds.min is not the cheapest finished estimate",
      got([bounds.min, walk.lowest]),
    );
    check(
      bounds.max === walk.highest,
      "priceBounds.max is not the most expensive finished estimate",
      got([bounds.max, walk.highest]),
    );
  }
  return walk;
}

/* ── Part 1: engine behavior on a fixture ──────────────────────────────── */

const area: CalcNumberQuestion = {
  id: "area",
  type: "number",
  title: "How big?",
  unit: "sq ft",
  min: 100,
  max: 1000,
  step: 10,
  defaultValue: 200,
  pricePerUnit: 4.25,
  next: "finish",
};

const finish: CalcSingleQuestion = {
  id: "finish",
  type: "single",
  title: "Which finish?",
  next: "extras",
  options: [
    { id: "standard", label: "Standard" },
    { id: "premium", label: "Premium", price: { type: "multiplier", factor: 1.15 } },
    { id: "custom", label: "Custom", price: { type: "flat", amount: 500 }, next: "trim" },
  ],
};

/** Only asked after "custom" — the fixture's one branch. */
const trim: CalcSingleQuestion = {
  id: "trim",
  type: "single",
  title: "Add trim?",
  next: "extras",
  options: [
    { id: "yes", label: "Yes", price: { type: "per_unit", amount: 1.5, unitQuestionId: "area" } },
    { id: "no", label: "No" },
  ],
};

const extras: CalcMultiQuestion = {
  id: "extras",
  type: "multi",
  title: "Extras?",
  next: "rooms",
  options: [
    { id: "sealer", label: "Sealer", price: { type: "per_unit", amount: 0.5, unitQuestionId: "area" } },
    { id: "haul", label: "Haul-away", price: { type: "flat", amount: 120 } },
    // Priced by a question that is asked later: worth nothing until that one is answered.
    { id: "doors", label: "Door trim", price: { type: "per_unit", amount: 50, unitQuestionId: "rooms" } },
    { id: "loyalty", label: "Loyalty discount", price: { type: "multiplier", factor: 0.9 } },
  ],
};

const rooms: CalcNumberQuestion = {
  id: "rooms",
  type: "number",
  title: "How many rooms?",
  unit: "rooms",
  min: 1,
  max: 6,
  step: 1,
  defaultValue: 1,
};

const fixture: CalcService = {
  id: "fixture",
  name: "Fixture",
  description: "Covers every question type and price effect, with one branch.",
  icon: BoxIcon,
  basePrice: 1000,
  baseLabel: "Base",
  duration: "1 day",
  firstQuestionId: area.id,
  questions: [area, finish, trim, extras, rooms],
};

/** A one-off service around the given questions, starting at "a". */
const serviceOf = (...questions: CalcQuestion[]): CalcService => ({ ...fixture, firstQuestionId: "a", questions });

function checkEngine(): PathWalk | undefined {
  const check = scoped("engine");

  // Answers, validated per question type.
  check(
    isAnswered(finish, "premium") && !isAnswered(finish, "nope") && !isAnswered(finish, ["premium"]),
    "single answers must be an existing option id",
  );
  check(isAnswered(extras, []) && isAnswered(extras, ["haul", "sealer"]), "an optional multi question accepts an empty list");
  check(
    !isAnswered(extras, undefined) && !isAnswered(extras, ["haul", "nope"]),
    "multi answers must be given explicitly and list only existing options",
  );
  check(
    !isAnswered({ ...extras, min: 1 }, []) && isAnswered({ ...extras, min: 1 }, ["haul"]),
    "multi answers must reach the question's min",
  );
  check(isAnswered(area, 100) && isAnswered(area, 1000), "number answers include min and max");
  check(
    !isAnswered(area, 99) && !isAnswered(area, 1001) && !isAnswered(area, Number.NaN) && !isAnswered(area, "200"),
    "number answers must be finite numbers within min–max",
  );

  check(describeAnswer(finish, "premium") === "Premium", "describeAnswer: single");
  check(
    describeAnswer(extras, ["haul", "sealer"]) === "Sealer, Haul-away",
    "describeAnswer: multi keeps option order",
    got(describeAnswer(extras, ["haul", "sealer"])),
  );
  check(describeAnswer(extras, []) === "None", "describeAnswer: empty multi");
  check(
    describeAnswer(area, 850) === "850 sq ft" && describeAnswer({ ...area, max: 5000 }, 1850) === "1,850 sq ft",
    "describeAnswer: number with unit",
  );
  check(
    describeAnswer(rooms, 1) === "1 room" && describeAnswer(rooms, 3) === "3 rooms",
    "describeAnswer: singular unit for 1",
    got(describeAnswer(rooms, 1)),
  );
  check(describeAnswer(finish, undefined) === "Not answered", "describeAnswer: missing answer");

  // Price lines in walk order, with hand-computed amounts.
  const answers: CalcAnswers = { area: 200, finish: "premium", extras: ["loyalty", "sealer"], rooms: 1 };
  const result = evaluateCalculator(fixture, answers, 0.1);
  check(
    same(result.lines, [
      { id: "base", label: "Base", amount: 1000 },
      { id: "area", label: "How big? — 200 sq ft", detail: "200 sq ft × $4.25", amount: 850 },
      // 15% of 1,850 is 277.5: half a dollar rounds up, floating point or not.
      { id: "finish:premium", label: "Which finish? — Premium", detail: "+15% of $1,850", amount: 278 },
      { id: "extras:sealer", label: "Sealer", detail: "200 sq ft × $0.50", amount: 100 },
      { id: "extras:loyalty", label: "Loyalty discount", detail: "−10% of $2,228", amount: -223 },
    ]),
    "price lines of a finished path",
    got(result.lines),
  );
  check(
    result.total === 2005 && result.low === 1800 && result.high === 2200,
    "total and friendly range",
    got([result.total, result.low, result.high]),
  );
  check(
    result.complete && result.progress === 1 && same(ids(result.path), ["area", "finish", "extras", "rooms"]),
    "a finished path skips the branch question",
  );

  // The branch: "custom" asks one more question, then rejoins.
  const branched = evaluateCalculator(fixture, { area: 200, finish: "custom" }, 0.1);
  check(
    branched.current?.id === "trim" && branched.progress === 2 / 5,
    "an option's next takes the branch",
    got([branched.current?.id, branched.progress]),
  );
  check(
    same(countSteps(fixture, {}), { answered: 0, total: 4 }) &&
      same(countSteps(fixture, { area: 200, finish: "custom" }), { answered: 2, total: 5 }) &&
      same(countSteps(fixture, answers), { answered: 4, total: 4 }),
    "countSteps follows the active branch",
    got(countSteps(fixture, { area: 200, finish: "custom" })),
  );

  // Price hints for option cards.
  const hints = [...finish.options, ...trim.options, ...extras.options].flatMap((option) =>
    option.price ? [describeEffect(option.price, fixture)] : [],
  );
  check(
    same(hints, ["+15%", "+$500", "+$1.50 per sq ft", "+$0.50 per sq ft", "+$120", "+$50 per room", "−10%"]),
    "describeEffect",
    got(hints),
  );
  check(
    describeEffect({ type: "flat", amount: -450 }, fixture) === "−$450" &&
      describeEffect({ type: "per_unit", amount: 4.25, unitQuestionId: area.id }, fixture) === "+$4.25 per sq ft" &&
      describeEffect({ type: "per_unit", amount: 80, unitQuestionId: "missing" }, fixture) === "+$80 each",
    "describeEffect: discounts, a number question's own rate, unknown unit",
  );
  const trimmed = evaluateCalculator(fixture, { area: 200, finish: "custom", trim: "yes" }, 0.1);
  check(
    trimmed.current?.id === "extras" &&
      same(trimmed.lines.at(-1), { id: "trim:yes", label: "Add trim? — Yes", detail: "200 sq ft × $1.50", amount: 300 }),
    "per-unit option on the branch",
    got(trimmed.lines.at(-1)),
  );

  // A per-unit option whose number question comes later is free until that question is answered.
  const waiting = evaluateCalculator(fixture, { area: 200, finish: "standard", extras: ["doors"] }, 0.1);
  check(
    waiting.total === 1850 && waiting.current?.id === "rooms",
    "a per-unit amount is 0 while its question is unanswered",
    got(waiting.total),
  );
  const counted = evaluateCalculator(fixture, { area: 200, finish: "standard", extras: ["doors"], rooms: 3 }, 0.1);
  check(
    same(counted.lines.at(-1), { id: "extras:doors", label: "Door trim", detail: "3 rooms × $50", amount: 150 }),
    "a per-unit amount uses a number answered later on the path",
    got(counted.lines.at(-1)),
  );

  // Going back: off-branch answers neither price nor survive pruning; answers past a reopened question do.
  const stale: CalcAnswers = { area: 200, finish: "standard", trim: "yes", extras: [], rooms: 2 };
  check(evaluateCalculator(fixture, stale, 0.1).total === 1850, "off-branch answers must not affect the price");
  check(
    same(pruneAnswers(fixture, stale), { area: 200, finish: "standard", extras: [], rooms: 2 }),
    "pruneAnswers drops the old branch",
    got(pruneAnswers(fixture, stale)),
  );
  const reopened: CalcAnswers = { area: 200, trim: "yes", extras: ["haul"], rooms: 2 };
  check(
    same(pruneAnswers(fixture, reopened), { area: 200, extras: ["haul"], rooms: 2 }),
    "pruneAnswers keeps answers beyond a reopened question",
    got(pruneAnswers(fixture, reopened)),
  );
  const midway = evaluateCalculator(fixture, reopened, 0.1);
  check(
    midway.current?.id === "finish" && midway.progress === 1 / 4 && midway.total === 1850,
    "a reopened question becomes current and later answers wait",
    got([midway.current?.id, midway.progress, midway.total]),
  );

  // Broken data must end the flow, not hang it.
  const looped = evaluateCalculator(
    serviceOf({ ...finish, id: "a", next: "b" }, { ...finish, id: "b", next: "a" }),
    { a: "standard", b: "standard" },
    0.1,
  );
  check(looped.complete && looped.path.length === 2, "a loop ends the flow once every question is answered");
  const dangling = evaluateCalculator(serviceOf({ ...finish, id: "a", next: "missing" }), { a: "standard" }, 0.1);
  check(dangling.complete && dangling.total === 1000, "a dangling next ends the flow");
  const lost = evaluateCalculator({ ...fixture, firstQuestionId: "missing" }, {}, 0.1);
  check(lost.complete && lost.path.length === 0 && lost.total === 1000, "a missing first question leaves the base price");
  const refund: CalcSingleQuestion = {
    ...finish,
    id: "a",
    next: null,
    options: [{ id: "refund", label: "Refund", price: { type: "flat", amount: -5000 } }],
  };
  check(evaluateCalculator(serviceOf(refund), { a: "refund" }, 0.1).total === 0, "the total never drops below zero");
  check(
    same(priceBounds(serviceOf({ ...refund, options: [] }), 0.1), { min: 900, max: 1100 }),
    "priceBounds falls back to the base price when no path can be finished",
  );

  // Friendly rounding: $10 steps below $2k, $50 below $20k, $100 above.
  check(
    same([1994, 1996, 2020, 19_980, 20_040, 20_060].map(friendlyRound), [1990, 2000, 2000, 20_000, 20_000, 20_100]),
    "friendlyRound steps",
  );
  check(same(priceRange(89, 0.1), { low: 80, high: 100 }), "priceRange of a small total", got(priceRange(89, 0.1)));
  check(same(priceRange(8437, 0.1), { low: 7600, high: 9300 }), "priceRange of a mid total", got(priceRange(8437, 0.1)));
  check(
    same(priceRange(25_430, 0.1), { low: 22_900, high: 28_000 }),
    "priceRange of a large total",
    got(priceRange(25_430, 0.1)),
  );
  check(same(priceRange(1004, 0), { low: 1004, high: 1004 }), "a zero range keeps the exact total");
  check(
    same(priceRange(1009, 0.001), { low: 1009, high: 1010 }),
    "rounding never pushes a range past its total",
    got(priceRange(1009, 0.001)),
  );

  // Estimate line items: one per line, labor or material only when the label plainly says so.
  const labelled = resultToLineItems({
    ...result,
    lines: [
      { id: "1", label: "Extra labor for attic access", amount: 200 },
      { id: "2", label: "Standard installation", amount: 200 },
      { id: "3", label: "Drywall materials", amount: 200 },
      { id: "4", label: "Parts and labor", amount: 200 },
      { id: "5", label: "10-year labor warranty", amount: 200 },
      { id: "6", label: "Smart thermostat", amount: 200 },
      { id: "7", label: "Removal credit", amount: -50 },
    ],
  });
  check(
    same(labelled.map((item) => item.kind), ["labor", "labor", "material", "other", "other", "other", "other"]),
    "line item kinds",
    got(labelled.map((item) => item.kind)),
  );
  check(
    same(labelled.map((item) => item.unitCost), [120, 120, 120, 120, 120, 120, 0]),
    "line item costs default to 60% and discounts cost nothing",
    got(labelled.map((item) => item.unitCost)),
  );
  check(
    same(resultToLineItems(result, 0.5).map((item) => item.unitCost), [500, 425, 139, 50, 0]),
    "line item costs follow costRatio",
  );
  check(
    same(resultToLineItems(result)[1], {
      id: "calc:area",
      kind: "other",
      name: "How big? — 200 sq ft",
      description: "200 sq ft × $4.25",
      qty: 1,
      unit: "ea",
      unitPrice: 850,
      unitCost: 510,
    }),
    "line item shape",
    got(resultToLineItems(result)[1]),
  );

  // The same generic checks the modules get, including bounds that match a brute-force walk.
  return checkService("engine fixture", fixture, 0.1);
}

/* ── Module wording: how answers read once they are listed ─────────────── */

/** First or second person: the customer's voice or ours, never an estimate's. */
const PERSONAL = /\b(?:I|I['’]m|me|my|you|your)\b/i;
/** How a customer answers, not what an estimate lists: "I'm flexible", "Yes, show me the line", "No, add one", "Not sure". */
const ANSWER_VOICE = /^(?:I['’](?:m|ve|d|ll)\b|I |Yes\b|No,|Not sure\b)/;

/**
 * Why a price line would read wrong on an estimate, or undefined when it reads
 * fine. A single-choice line is "<summary> — <option>", so the option half is
 * judged on its own too: "Timing — I'm flexible" needs a lineLabel.
 */
function lineProblem(label: string): string | undefined {
  if (label.trim() === "") return "is empty";
  if (label.includes("?")) return "asks a question";
  if (/^[a-z]/.test(label)) return "starts in lowercase";
  if (label.split(" — ").some((part) => ANSWER_VOICE.test(part))) return "reads like the customer's answer";
  if (PERSONAL.test(label)) return "speaks to or as the customer";
  return undefined;
}

/** "Shutoff valves" counted in "valves" reads "Shutoff valves — 3 valves" on the estimate. */
function endsOnUnit(summary: string, unit: string): boolean {
  const lastWord = (text: string): string => (text.toLowerCase().split(/\s+/).at(-1) ?? "").replace(/s$/, "");
  return lastWord(summary) !== "" && lastWord(summary) === lastWord(unit);
}

/**
 * What a module flow owes the estimate beyond the engine: the service category
 * it sells, a short noun-phrase summary on every question, and lineLabels only
 * where they can show.
 */
function checkWording(mod: IndustryModule, service: CalcService, check: Check): void {
  const categoryId = service.categoryId;
  check(
    categoryId !== undefined && mod.serviceCategories.some((category) => category.id === categoryId),
    categoryId === undefined ? "has no categoryId" : `categoryId "${categoryId}" is not a ${mod.name} service category`,
  );
  for (const question of service.questions) {
    const at = `question "${question.id}"`;
    const summary = question.summary ?? "";
    check(summary.trim() !== "", `${at}: has no summary`);
    if (summary.trim() !== "") {
      check(summary === summary.trim(), `${at}: summary has spaces around it`, got(summary));
      check(summary.length <= MAX_SUMMARY, `${at}: summary is longer than ${MAX_SUMMARY} characters`, got(summary));
      check(/^[A-Z]/.test(summary), `${at}: summary must start with a capital letter`, got(summary));
      check(
        !summary.includes("?") && !PERSONAL.test(summary),
        `${at}: summary must name the answer, not ask the customer`,
        got(summary),
      );
    }
    if (question.type === "number") {
      check(
        !endsOnUnit(summary, question.unit),
        `${at}: summary ends on its own unit, so the line reads "${summary} — 3 ${question.unit}"`,
      );
      continue;
    }
    for (const option of question.options) {
      if (option.lineLabel === undefined) continue;
      const where = `${at} option "${option.id}"`;
      const lineLabel = option.lineLabel.trim();
      const problem = lineProblem(lineLabel);
      check(option.price !== undefined, `${where}: has a lineLabel but no price, so it never makes a line`);
      check(lineLabel.length <= MAX_LINE_LABEL, `${where}: lineLabel is longer than ${MAX_LINE_LABEL} characters`, got(lineLabel));
      check(problem === undefined, `${where}: lineLabel reads oddly on an estimate`, () => `"${lineLabel}" ${problem ?? ""}`);
    }
  }
}

/** Every price line the walk saw must read like an estimate, and the walk must have seen them all. */
function checkWalkedLines(walk: PathWalk, check: Check): void {
  check(walk.exhaustive, `only part of the flow was walked (${walk.paths} paths): raise MAX_PATHS / MAX_SUBSET_OPTIONS or split it`);
  for (const label of walk.labels) {
    const problem = lineProblem(label);
    check(problem === undefined, `price line "${label}" reads oddly on an estimate`, () => problem ?? "");
  }
}

/* ── Part 2: every module's calculator ─────────────────────────────────── */

const report: string[] = [];
const withoutCalculator: string[] = [];
let serviceCount = 0;
let pathCount = 0;
let lineCount = 0;

const fixtureWalk = checkEngine();
if (fixtureWalk) report.push(`Engine fixture: ${fixtureWalk.paths} paths, bounds match a brute-force walk`);

for (const mod of MODULES) {
  const config = mod.calculator;
  if (!config || config.services.length === 0) {
    if (mod.status === "live") withoutCalculator.push(mod.name);
    continue;
  }
  const check = scoped(mod.name);
  check(config.moduleId === mod.id, `calculator.moduleId is "${config.moduleId}"`);
  check(config.rangePct >= 0 && config.rangePct <= 0.5, "rangePct should be between 0 and 0.5", got(config.rangePct));
  check(new Set(ids(config.services)).size === config.services.length, "duplicate service ids");
  const questionIds = config.services.flatMap((service) => ids(service.questions));
  // Not an error, but answers kept in one map across services would collide — worth a line in the report.
  const sharedIds = [...new Set(questionIds.filter((id, index) => questionIds.indexOf(id) !== index))];

  const stats = calculatorStats(config);
  const bounds = config.services.map((service) => priceBounds(service, config.rangePct));
  check(
    stats.services === config.services.length && stats.questions === questionIds.length,
    "calculatorStats counts services and questions",
    got(stats),
  );
  check(
    stats.from === Math.min(...bounds.map((b) => b.min)) && stats.upTo === Math.max(...bounds.map((b) => b.max)),
    "calculatorStats from/upTo must span the services' bounds",
    got(stats),
  );

  report.push(
    `${mod.name}: ${stats.services} services, ${stats.questions} questions, ${money(stats.from)} to ${money(stats.upTo)}`,
  );
  config.services.forEach((service, index) => {
    const scope = `${mod.name} › ${service.name}`;
    checkWording(mod, service, scoped(scope));
    const walk = checkService(scope, service, config.rangePct);
    if (!walk) return;
    checkWalkedLines(walk, scoped(scope));
    serviceCount += 1;
    pathCount += walk.paths;
    lineCount += walk.labels.size;
    const coverage = walk.exhaustive ? "all paths" : "sampled";
    const branch = walk.pruned > 0 ? "" : ", NO BRANCH";
    report.push(
      `  ${service.name} [${service.categoryId ?? "no category"}]: ${service.questions.length} questions, ${walk.paths} paths (${coverage}${branch}), ${walk.labels.size} price lines, ${money(bounds[index].min)} to ${money(bounds[index].max)}`,
    );
  });
  if (sharedIds.length > 0) report.push(`  note: question ids used by more than one service: ${sharedIds.join(", ")}`);
}

console.log(report.join("\n"));
if (withoutCalculator.length > 0) console.log(`No calculator yet: ${withoutCalculator.join(", ")}`);

if (failures.size > 0) {
  const list = [...failures].map(([message, detail]) => (detail ? `  - ${message}\n      ${detail}` : `  - ${message}`));
  throw new Error(`calculator check failed (${failures.size}):\n${list.join("\n")}`);
}
console.log(
  `Calculator checks passed: ${serviceCount} services, ${pathCount} paths, ${lineCount} price lines, ${assertions} assertions`,
);

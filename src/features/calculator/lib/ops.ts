/**
 * Immutable edits of a calculator config — pure functions, no React, no store.
 * Each returns a new object, or the very same one when nothing changed, and
 * leaves every service it was not asked about exactly as it was (including the
 * ones the builder hides because they sit outside the company's scope).
 */
import { MODULE_BY_ID } from "@/data/modules";
import { calcServiceInScope } from "@/lib/catalog";
import { uid } from "@/lib/id";
import type {
  CalcMultiQuestion,
  CalcNumberQuestion,
  CalcOption,
  CalcQuestion,
  CalcService,
  CalcSingleQuestion,
  CalculatorConfig,
  Company,
  ModuleId,
} from "@/types";

/**
 * "Then go to → End of flow" on an option. It is deliberately not a question
 * id: the engine ends a flow at any id it cannot find, and the builder's own
 * checks know this one is intended.
 */
export const FLOW_END = "flow:end";

export type QuestionType = CalcQuestion["type"];
export type ChoiceQuestion = CalcSingleQuestion | CalcMultiQuestion;

export function isChoice(question: CalcQuestion): question is ChoiceQuestion {
  return question.type !== "number";
}

/* ── Generic list helpers ─────────────────────────────────────────────── */

/** Move the item at `from` to `to`, shifting the rest. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  next.splice(to, 0, moved);
  return next;
}

function mapById<T extends { id: string }>(items: T[], id: string, recipe: (item: T) => T): T[] {
  let changed = false;
  const next = items.map((item) => {
    if (item.id !== id) return item;
    const updated = recipe(item);
    if (updated !== item) changed = true;
    return updated;
  });
  return changed ? next : items;
}

/* ── Config and services ──────────────────────────────────────────────── */

export function mapService(
  config: CalculatorConfig,
  serviceId: string,
  recipe: (service: CalcService) => CalcService,
): CalculatorConfig {
  const services = mapById(config.services, serviceId, recipe);
  return services === config.services ? config : { ...config, services };
}

export function mapQuestion(
  service: CalcService,
  questionId: string,
  recipe: (question: CalcQuestion) => CalcQuestion,
): CalcService {
  const questions = mapById(service.questions, questionId, recipe);
  return questions === service.questions ? service : { ...service, questions };
}

export function mapOption(
  question: CalcQuestion,
  optionId: string,
  recipe: (option: CalcOption) => CalcOption,
): CalcQuestion {
  if (!isChoice(question)) return question;
  const options = mapById(question.options, optionId, recipe);
  return options === question.options ? question : { ...question, options };
}

/**
 * Reorder the services the builder shows. Only their slots are permuted, so a
 * service hidden by the company's scope keeps its place in the stored list.
 */
export function moveVisibleService(
  config: CalculatorConfig,
  visibleIds: readonly string[],
  activeId: string,
  overId: string,
): CalculatorConfig {
  const from = visibleIds.indexOf(activeId);
  const to = visibleIds.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return config;
  const order = moveItem(visibleIds, from, to);
  const byId = new Map(config.services.map((service) => [service.id, service]));
  const visible = new Set(visibleIds);
  let slot = 0;
  const services = config.services.map((service) => {
    if (!visible.has(service.id)) return service;
    const id = order[slot];
    slot += 1;
    return (id !== undefined ? byId.get(id) : undefined) ?? service;
  });
  return { ...config, services };
}

/** A copy of a service with fresh ids (every internal reference remapped), placed right after it. */
export function duplicateService(config: CalculatorConfig, serviceId: string): { config: CalculatorConfig; copyId?: string } {
  const index = config.services.findIndex((service) => service.id === serviceId);
  const original = config.services[index];
  if (!original) return { config };
  const ids = new Map(original.questions.map((question) => [question.id, uid("q")]));
  const remap = (id: string): string => ids.get(id) ?? id;

  const questions = original.questions.map((question): CalcQuestion => {
    const next = question.next ? remap(question.next) : (question.next ?? null);
    if (!isChoice(question)) {
      return { ...question, id: remap(question.id), next, presets: question.presets?.map((preset) => ({ ...preset })) };
    }
    return {
      ...question,
      id: remap(question.id),
      next,
      options: question.options.map((option) => ({
        ...option,
        id: uid("opt"),
        next: option.next && option.next !== FLOW_END ? remap(option.next) : option.next,
        price: option.price?.type === "per_unit" ? { ...option.price, unitQuestionId: remap(option.price.unitQuestionId) } : option.price,
      })),
    };
  });
  const copy: CalcService = {
    ...original,
    id: uid(`${config.moduleId}-calc`),
    name: `${original.name} (copy)`,
    popular: false,
    firstQuestionId: remap(original.firstQuestionId),
    questions,
  };
  const services = [...config.services];
  services.splice(index + 1, 0, copy);
  return { config: { ...config, services }, copyId: copy.id };
}

export function removeService(config: CalculatorConfig, serviceId: string): CalculatorConfig {
  const services = config.services.filter((service) => service.id !== serviceId);
  return services.length === config.services.length ? config : { ...config, services };
}

/* ── Blanks ───────────────────────────────────────────────────────────── */

export function blankOption(label: string, price?: number): CalcOption {
  return price ? { id: uid("opt"), label, price: { type: "flat", amount: price } } : { id: uid("opt"), label };
}

function blankChoiceOptions(type: "single" | "multi"): CalcOption[] {
  return type === "single"
    ? [blankOption("Standard"), blankOption("Premium", 500)]
    : [blankOption("Extended labor warranty", 350), blankOption("Priority scheduling", 150)];
}

function numberDefaults(): Pick<CalcNumberQuestion, "unit" | "min" | "max" | "step" | "defaultValue"> {
  return { unit: "units", min: 1, max: 20, step: 1, defaultValue: 1 };
}

/** A new question of each type, worded so it already reads sensibly in the preview. */
export function blankQuestion(type: QuestionType): CalcQuestion {
  const id = uid("q");
  switch (type) {
    case "single":
      return {
        id,
        type,
        title: "Which option fits your project?",
        summary: "Option",
        next: null,
        options: blankChoiceOptions("single"),
      };
    case "multi":
      return {
        id,
        type,
        title: "Would you like any add-ons?",
        summary: "Add-ons",
        next: null,
        min: 0,
        options: blankChoiceOptions("multi"),
      };
    case "number":
      return { id, type, title: "How many do you need?", summary: "Quantity", next: null, ...numberDefaults() };
  }
}

/** "Add service": a working flow from the first click — one single-choice question with two options. */
export function blankService(moduleId: ModuleId, categoryId: string | undefined): CalcService {
  const question = blankQuestion("single");
  const service: CalcService = {
    id: uid(`${moduleId}-calc`),
    name: "New service",
    description: "Say in a sentence what's included, so homeowners know they picked the right thing.",
    icon: MODULE_BY_ID[moduleId].icon,
    basePrice: 1000,
    baseLabel: "Standard service",
    duration: "1 day",
    firstQuestionId: question.id,
    questions: [question],
  };
  return categoryId ? { ...service, categoryId } : service;
}

/** A calculator for an industry that has none yet (a scope with no ready-made flows): the industry's wording, no services. */
export function blankConfig(moduleId: ModuleId): CalculatorConfig {
  const defaults = MODULE_BY_ID[moduleId].calculator;
  return {
    moduleId,
    headline: defaults?.headline ?? `Price your ${MODULE_BY_ID[moduleId].name} project in minutes`,
    intro: defaults?.intro ?? "Answer a few quick questions and see a price range right away.",
    rangePct: defaults?.rangePct ?? 0.1,
    disclaimer:
      defaults?.disclaimer ?? "Estimates are a guide. We confirm the final price after a free on-site visit.",
    services: [],
    published: false,
  };
}

/**
 * "Reset to industry defaults": the industry's stock calculator narrowed to the
 * company's scope, with its current published flag. Services the company has
 * outside its scope are not shown here, so they are kept as they are.
 */
export function industryDefaults(
  company: Pick<Company, "serviceScope">,
  current: CalculatorConfig,
): CalculatorConfig {
  const defaults = MODULE_BY_ID[current.moduleId].calculator ?? blankConfig(current.moduleId);
  const inScope = defaults.services.filter((service) => calcServiceInScope(company, current.moduleId, service));
  const restored = new Set(inScope.map((service) => service.id));
  const hidden = current.services.filter(
    (service) => !calcServiceInScope(company, current.moduleId, service) && !restored.has(service.id),
  );
  return { ...defaults, services: [...inScope, ...hidden], published: current.published };
}

/* ── Flow wiring ──────────────────────────────────────────────────────── */

/** Where the flow goes after a question when nothing overrides it — the engine's rule, pure forks included. */
export function defaultNext(question: CalcQuestion): string | null {
  if (question.next) return question.next;
  if (question.type !== "single") return null;
  const [first] = question.options;
  return first && question.options.every((option) => option.next) ? (first.next ?? null) : null;
}

/** The questions along the default route, in order (stops at the end, a missing id or a loop). */
export function mainPath(service: CalcService): CalcQuestion[] {
  const byId = new Map(service.questions.map((question) => [question.id, question]));
  const seen = new Set<string>();
  const path: CalcQuestion[] = [];
  let id: string | null = service.firstQuestionId || null;
  while (id) {
    const question = byId.get(id);
    if (!question || seen.has(id)) break;
    seen.add(id);
    path.push(question);
    id = defaultNext(question);
  }
  return path;
}

/** Put `question` straight after `afterId` in the flow: it inherits that question's next, and that question now leads to it. */
export function insertQuestionAfter(service: CalcService, afterId: string, question: CalcQuestion): CalcService {
  const index = service.questions.findIndex((candidate) => candidate.id === afterId);
  const after = service.questions[index];
  if (!after) return appendQuestion(service, question);
  const inserted: CalcQuestion = { ...question, next: after.next ?? null };
  const questions = [...service.questions];
  questions.splice(index, 1, { ...after, next: inserted.id }, inserted);
  return { ...service, questions };
}

/** Add a question at the end of the default route (or as the first question of an empty service). */
export function appendQuestion(service: CalcService, question: CalcQuestion): CalcService {
  const last = mainPath(service).at(-1);
  if (!last) {
    return { ...service, firstQuestionId: question.id, questions: [...service.questions, { ...question, next: null }] };
  }
  return insertQuestionAfter(service, last.id, question);
}

/** A copy with fresh ids, placed right after the original. */
export function duplicateQuestion(service: CalcService, questionId: string): { service: CalcService; copyId?: string } {
  const original = service.questions.find((question) => question.id === questionId);
  if (!original) return { service };
  const id = uid("q");
  const title = `${original.title} (copy)`;
  const copy: CalcQuestion = isChoice(original)
    ? { ...original, id, title, options: original.options.map((option) => ({ ...option, id: uid("opt") })) }
    : { ...original, id, title, presets: original.presets?.map((preset) => ({ ...preset })) };
  return { service: insertQuestionAfter(service, questionId, copy), copyId: id };
}

/** What deleting a question also changes, for the confirmation. */
export function removalImpact(service: CalcService, questionId: string): { branches: number; prices: number } {
  let branches = 0;
  let prices = 0;
  for (const question of service.questions) {
    if (question.id === questionId || !isChoice(question)) continue;
    for (const option of question.options) {
      if (option.next === questionId) branches += 1;
      if (option.price?.type === "per_unit" && option.price.unitQuestionId === questionId) prices += 1;
    }
  }
  return { branches, prices };
}

/**
 * Delete a question and mend every reference to it, so nothing dangles:
 * whatever led to it now leads where it led, a branch into it continues there
 * (or ends, if it was the last stop), and per-unit prices that counted its
 * answer are removed.
 */
export function removeQuestion(service: CalcService, questionId: string): CalcService {
  const target = service.questions.find((question) => question.id === questionId);
  if (!target) return service;
  const continuation = target.next ?? null;

  const questions = service.questions
    .filter((question) => question.id !== questionId)
    .map((question): CalcQuestion => {
      const rewired = question.next === questionId ? (continuation === question.id ? null : continuation) : question.next;
      const base = rewired === question.next ? question : { ...question, next: rewired };
      if (!isChoice(base)) return base;
      let changed = false;
      const options = base.options.map((option) => {
        let next = option.next;
        if (next === questionId) {
          const to = continuation ?? FLOW_END;
          next = to === (base.next ?? FLOW_END) || to === base.id ? undefined : to;
        }
        const dropPrice = option.price?.type === "per_unit" && option.price.unitQuestionId === questionId;
        if (next === option.next && !dropPrice) return option;
        changed = true;
        const { next: _next, price, ...rest } = option;
        return {
          ...rest,
          ...(next ? { next } : {}),
          ...(price && !dropPrice ? { price } : {}),
        };
      });
      return changed ? { ...base, options } : base;
    });

  const firstQuestionId =
    service.firstQuestionId === questionId ? (continuation ?? questions[0]?.id ?? "") : service.firstQuestionId;
  return { ...service, firstQuestionId, questions };
}

/**
 * Change a question's type. Single and multiple choice keep their options
 * (branches only work on single choice, so they are dropped going to multiple);
 * a number question and a choice question have nothing to carry over.
 */
export function changeQuestionType(question: CalcQuestion, type: QuestionType): CalcQuestion {
  if (question.type === type) return question;
  const base = {
    id: question.id,
    title: question.title,
    next: question.next ?? null,
    ...(question.summary !== undefined ? { summary: question.summary } : {}),
    ...(question.subtitle !== undefined ? { subtitle: question.subtitle } : {}),
    ...(question.help !== undefined ? { help: question.help } : {}),
  };
  switch (type) {
    case "number":
      return { ...base, type, ...numberDefaults() };
    case "single":
      return { ...base, type, options: isChoice(question) ? question.options : blankChoiceOptions("single") };
    case "multi":
      return {
        ...base,
        type,
        min: 0,
        options: isChoice(question)
          ? question.options.map(({ next: _next, ...option }) => option)
          : blankChoiceOptions("multi"),
      };
  }
}

/** Whether changing the type throws away work worth a confirmation (options with prices or branches, or more than the stock two). */
export function typeChangeLosesWork(question: CalcQuestion, type: QuestionType): boolean {
  if (question.type === type) return false;
  if (question.type === "number") return type !== "number" && (question.presets?.length ?? 0) > 0;
  if (type !== "number") return false;
  return question.options.length > 2 || question.options.some((option) => option.price || option.next);
}

export function addOption(question: CalcQuestion): { question: CalcQuestion; optionId?: string } {
  if (!isChoice(question)) return { question };
  const option = blankOption(`Option ${question.options.length + 1}`);
  return { question: { ...question, options: [...question.options, option] }, optionId: option.id };
}

export function removeOption(question: CalcQuestion, optionId: string): CalcQuestion {
  if (!isChoice(question)) return question;
  const options = question.options.filter((option) => option.id !== optionId);
  if (options.length === question.options.length) return question;
  if (question.type === "multi" && (question.min ?? 0) > options.length) {
    return { ...question, options, min: options.length };
  }
  return { ...question, options };
}

export function moveOption(question: CalcQuestion, activeId: string, overId: string): CalcQuestion {
  if (!isChoice(question)) return question;
  const ids = question.options.map((option) => option.id);
  const from = ids.indexOf(activeId);
  const to = ids.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return question;
  return { ...question, options: moveItem(question.options, from, to) };
}

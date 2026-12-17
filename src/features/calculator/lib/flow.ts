/**
 * How a service's questions are laid out in the builder: the default route as
 * a numbered spine, and every question that only a particular answer reaches
 * tucked under the question it branches from ("↳ if ‘Heat pump’"), with
 * where that branch rejoins. Pure, so the flow view and the selects that name
 * questions ("2 · Home size") always agree.
 */
import { questionLabel } from "@/lib/calculator";
import type { CalcOption, CalcQuestion, CalcService } from "@/types";
import { defaultNext, FLOW_END, isChoice } from "./ops";

/** Where a route leaves for. */
export type FlowExit =
  | { kind: "question"; questionId: string }
  | { kind: "end" }
  /** Points at a question that no longer exists. */
  | { kind: "missing" };

/** Answers that send the customer somewhere other than the question's default next. */
export type FlowRoute =
  /** Questions only these answers reach, shown indented under their question. */
  | { kind: "branch"; options: CalcOption[]; nodes: FlowNode[]; exit: FlowExit }
  /** A jump to a question shown elsewhere, or straight to the end. */
  | { kind: "jump"; options: CalcOption[]; exit: FlowExit };

export interface FlowNode {
  question: CalcQuestion;
  /** "1", "2" on the default route · "1a", "1b" inside a branch from question 1. */
  step: string;
  routes: FlowRoute[];
}

export interface FlowLayout {
  /** The default route, in order. */
  spine: FlowNode[];
  /** Questions no answer can reach. */
  orphans: CalcQuestion[];
  /** questionId → step label, for every placed question. */
  steps: ReadonlyMap<string, string>;
  /** What the default route runs into at its end. */
  spineExit: FlowExit;
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

function letter(index: number): string {
  return index < LETTERS.length ? (LETTERS[index] ?? "") : `${LETTERS[index % LETTERS.length]}${Math.floor(index / LETTERS.length)}`;
}

function exitFor(id: string | null | undefined, byId: ReadonlyMap<string, CalcQuestion>): FlowExit {
  if (!id || id === FLOW_END) return { kind: "end" };
  return byId.has(id) ? { kind: "question", questionId: id } : { kind: "missing" };
}

export function layoutFlow(service: CalcService): FlowLayout {
  const byId = new Map(service.questions.map((question) => [question.id, question]));
  const placed = new Set<string>();
  const steps = new Map<string, string>();

  // 1. The spine: the default route from the first question.
  const spineQuestions: CalcQuestion[] = [];
  let cursor: string | null = service.firstQuestionId || null;
  while (cursor) {
    const question = byId.get(cursor);
    if (!question || placed.has(cursor)) break;
    placed.add(cursor);
    spineQuestions.push(question);
    steps.set(question.id, String(spineQuestions.length));
    cursor = defaultNext(question);
  }
  const spineExit: FlowExit = cursor && placed.has(cursor) ? { kind: "question", questionId: cursor } : exitFor(cursor, byId);

  // 2. Branches, depth first in reading order, lettered per spine step ("1a", "1b"…).
  const letterCount = new Map<string, number>();
  const nextLabel = (spineStep: string): string => {
    const used = letterCount.get(spineStep) ?? 0;
    letterCount.set(spineStep, used + 1);
    return `${spineStep}${letter(used)}`;
  };

  const routesOf = (question: CalcQuestion, spineStep: string): FlowRoute[] => {
    if (question.type !== "single") return [];
    const own = defaultNext(question);
    // Group the options that leave for the same place, keeping option order.
    const groups = new Map<string, CalcOption[]>();
    for (const option of question.options) {
      if (!option.next || option.next === own) continue;
      groups.set(option.next, [...(groups.get(option.next) ?? []), option]);
    }
    const routes: FlowRoute[] = [];
    for (const [target, options] of groups) {
      const exit = exitFor(target, byId);
      if (exit.kind !== "question" || placed.has(target)) {
        routes.push({ kind: "jump", options, exit });
        continue;
      }
      const nodes: FlowNode[] = [];
      let id: string | null = target;
      while (id) {
        const node = byId.get(id);
        if (!node || placed.has(id)) break;
        placed.add(id);
        const step = nextLabel(spineStep);
        steps.set(id, step);
        nodes.push({ question: node, step, routes: [] });
        id = defaultNext(node);
      }
      // Nested branches are resolved after the chain is placed, so a branch never claims a question of its own chain.
      for (const node of nodes) node.routes = routesOf(node.question, spineStep);
      routes.push({ kind: "branch", options, nodes, exit: id && placed.has(id) ? { kind: "question", questionId: id } : exitFor(id, byId) });
    }
    return routes;
  };

  const spine: FlowNode[] = spineQuestions.map((question) => ({
    question,
    step: steps.get(question.id) ?? "",
    routes: [],
  }));
  for (const node of spine) node.routes = routesOf(node.question, node.step);

  // 3. Whatever is left can never be reached.
  const orphans = service.questions.filter((question) => !placed.has(question.id));
  return { spine, orphans, steps, spineExit };
}

/** "2 · Home size" — how selects and notes name a question. Orphans read "Not reachable · …". */
export function stepName(question: CalcQuestion, steps: ReadonlyMap<string, string>): string {
  const step = steps.get(question.id);
  const label = questionLabel(question) || "Untitled question";
  return step ? `${step} · ${label}` : `Not reachable · ${label}`;
}

/** "‘Heat pump’" · "‘Gas’ or ‘Propane’" · "‘A’, ‘B’ or ‘C’" */
export function optionList(options: readonly CalcOption[]): string {
  const names = options.map((option) => `‘${option.label.trim() || "Untitled option"}’`);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
}

/** The one-line summary of a collapsed question card. */
export function questionSummary(
  question: CalcQuestion,
  service: CalcService,
  formatUnit: (question: CalcQuestion & { type: "number" }) => string,
): string {
  if (!isChoice(question)) return formatUnit(question);
  const count = question.options.length;
  const noun =
    question.type === "multi" ? (count === 1 ? "add-on" : "add-ons") : count === 1 ? "option" : "options";
  const parts = [`${count} ${noun}`];
  if (question.type === "multi") {
    const min = question.min ?? 0;
    parts.push(min > 0 ? `pick at least ${min}` : "optional");
  } else {
    const own = defaultNext(question);
    const targets = [...new Set(question.options.flatMap((option) => (option.next && option.next !== own ? [option.next] : [])))];
    const [first] = targets;
    if (targets.length === 1 && first) {
      const target = service.questions.find((candidate) => candidate.id === first);
      parts.push(target ? `branches to ‘${questionLabel(target)}’` : first === FLOW_END ? "can end the flow" : "branches to a missing question");
    } else if (targets.length > 1) {
      parts.push(`${targets.length} branches`);
    }
  }
  return parts.join(" · ");
}

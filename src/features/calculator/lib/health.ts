/**
 * Flow health: plain-language problems in one service's question flow, worked
 * out from the config alone (pure, no React). The engine never crashes on any
 * of these — a dangling id or a loop just ends the flow early — so they are
 * the things that would quietly give a homeowner a short or wrong estimate.
 */
import { questionLabel } from "@/lib/calculator";
import type { CalcQuestion, CalcService } from "@/types";
import { FLOW_END, isChoice } from "./ops";

export interface FlowIssue {
  /** Stable key for lists. */
  id: string;
  /** "error": customers get a wrong or cut-short estimate. "warning": worth a look. */
  tone: "error" | "warning";
  title: string;
  detail?: string;
  /** The question to open from "Go to". */
  questionId?: string;
}

function name(question: CalcQuestion): string {
  return `‘${questionLabel(question).trim() || "Untitled question"}’`;
}

function optionName(label: string): string {
  return `‘${label.trim() || "Untitled option"}’`;
}

/** Every question an answer to `question` can lead to (existing ids only). */
function targetsOf(question: CalcQuestion, byId: ReadonlyMap<string, CalcQuestion>): string[] {
  const next =
    question.type === "single" ? question.options.map((option) => option.next || question.next) : [question.next];
  return [...new Set(next.filter((id): id is string => typeof id === "string" && id !== FLOW_END && byId.has(id)))];
}

/** Questions reachable from the start, optionally pretending one question is not there. */
function reachable(service: CalcService, byId: ReadonlyMap<string, CalcQuestion>, without?: string): Set<string> {
  const seen = new Set<string>();
  const queue = byId.has(service.firstQuestionId) && service.firstQuestionId !== without ? [service.firstQuestionId] : [];
  while (queue.length > 0) {
    const id = queue.shift();
    if (id === undefined || seen.has(id)) continue;
    seen.add(id);
    const question = byId.get(id);
    if (!question) continue;
    for (const target of targetsOf(question, byId)) if (target !== without && !seen.has(target)) queue.push(target);
  }
  return seen;
}

/** Whether some answer to `question` ends the flow (no next, the end marker, or an id that is gone). */
function canEnd(question: CalcQuestion, byId: ReadonlyMap<string, CalcQuestion>): boolean {
  const next =
    question.type === "single" ? question.options.map((option) => option.next || question.next) : [question.next];
  return next.some((id) => !id || id === FLOW_END || !byId.has(id));
}

/**
 * Whether a customer can finish the flow through `through` without ever being
 * asked `skipped` — the case where a per-unit price has no quantity to count.
 * (Order does not matter: the engine counts a quantity answered later too.)
 */
function finishesWithout(
  service: CalcService,
  byId: ReadonlyMap<string, CalcQuestion>,
  through: string,
  skipped: string,
): boolean {
  if (!reachable(service, byId, skipped).has(through)) return false;
  const seen = new Set<string>();
  const queue = [through];
  while (queue.length > 0) {
    const id = queue.shift();
    if (id === undefined || seen.has(id)) continue;
    seen.add(id);
    const question = byId.get(id);
    if (!question) continue;
    if (canEnd(question, byId)) return true;
    for (const target of targetsOf(question, byId)) if (target !== skipped && !seen.has(target)) queue.push(target);
  }
  return false;
}

/** Questions that a path loops back to. */
function loopTargets(service: CalcService, byId: ReadonlyMap<string, CalcQuestion>): string[] {
  const finished = new Set<string>();
  const onStack = new Set<string>();
  const loops = new Set<string>();
  const visit = (id: string): void => {
    if (finished.has(id)) return;
    if (onStack.has(id)) {
      loops.add(id);
      return;
    }
    const question = byId.get(id);
    if (!question) return;
    onStack.add(id);
    for (const target of targetsOf(question, byId)) visit(target);
    onStack.delete(id);
    finished.add(id);
  };
  if (byId.has(service.firstQuestionId)) visit(service.firstQuestionId);
  return [...loops];
}

export function checkService(service: CalcService): FlowIssue[] {
  if (service.questions.length === 0) {
    return [
      {
        id: "empty",
        tone: "error",
        title: "No questions yet",
        detail: "Customers would only see the base price. Add the first question.",
      },
    ];
  }

  const byId = new Map(service.questions.map((question) => [question.id, question]));
  const issues: FlowIssue[] = [];

  if (!byId.has(service.firstQuestionId)) {
    issues.push({
      id: "start",
      tone: "error",
      title: "The flow has no first question",
      detail: "Customers would go straight to the price. Point the flow at a first question.",
      questionId: service.questions[0]?.id,
    });
  }

  for (const question of service.questions) {
    const at = question.id;
    if (!question.title.trim()) {
      issues.push({ id: `title:${at}`, tone: "warning", title: "A question has no wording", detail: "Customers would see an empty heading.", questionId: at });
    }
    if (typeof question.next === "string" && question.next !== "" && !byId.has(question.next)) {
      issues.push({
        id: `next:${at}`,
        tone: "error",
        title: `${name(question)} leads to a question that no longer exists`,
        detail: "The flow stops there. Pick its next question again.",
        questionId: at,
      });
    }

    if (!isChoice(question)) {
      if (question.min >= question.max) {
        issues.push({ id: `range:${at}`, tone: "error", title: `${name(question)}: the minimum must be below the maximum`, questionId: at });
      } else if (question.defaultValue < question.min || question.defaultValue > question.max) {
        issues.push({ id: `default:${at}`, tone: "warning", title: `${name(question)} starts outside its own range`, detail: "Set a starting value between the minimum and maximum.", questionId: at });
      }
      if (question.step <= 0) {
        issues.push({ id: `step:${at}`, tone: "error", title: `${name(question)} needs a step above zero`, questionId: at });
      }
      continue;
    }

    if (question.options.length === 0) {
      issues.push({ id: `options:${at}`, tone: "error", title: `${name(question)} has no options`, detail: "Customers can't answer it, so they can't finish.", questionId: at });
    }
    if (question.type === "multi" && (question.min ?? 0) > question.options.length) {
      issues.push({ id: `min:${at}`, tone: "error", title: `${name(question)} asks for more picks than it has options`, questionId: at });
    }
    if (question.options.some((option) => !option.label.trim())) {
      issues.push({ id: `label:${at}`, tone: "warning", title: `${name(question)} has an option without a label`, questionId: at });
    }

    for (const option of question.options) {
      const where = `${at}:${option.id}`;
      if (question.type === "single" && option.next && option.next !== FLOW_END && !byId.has(option.next)) {
        issues.push({
          id: `branch:${where}`,
          tone: "error",
          title: `${optionName(option.label)} branches to a question that no longer exists`,
          detail: `Its “Then go to” on ${name(question)} needs a new destination.`,
          questionId: at,
        });
      }
      const price = option.price;
      if (price?.type === "per_unit") {
        const unit = byId.get(price.unitQuestionId);
        if (unit?.type !== "number") {
          issues.push({
            id: `unit:${where}`,
            tone: "error",
            title: `${optionName(option.label)} is priced per unit of a question that doesn't ask for a number`,
            detail: `It adds nothing to the estimate. Pick a number question for it on ${name(question)}.`,
            questionId: at,
          });
        } else if (finishesWithout(service, byId, at, unit.id)) {
          issues.push({
            // One warning per question and quantity, however many of its options count it.
            id: `order:${at}:${unit.id}`,
            tone: "warning",
            title: `${name(unit)} isn't asked on every path through ${name(question)}`,
            detail: `Answers priced per ${questionLabel(unit).toLowerCase()} come out at $0 for customers who never see that question.`,
            questionId: at,
          });
        }
      }
      if (price?.type === "multiplier" && !(price.factor > 0)) {
        issues.push({ id: `factor:${where}`, tone: "error", title: `${optionName(option.label)} needs a multiplier above zero`, questionId: at });
      }
    }
  }

  for (const id of loopTargets(service, byId)) {
    const question = byId.get(id);
    if (!question) continue;
    issues.push({
      id: `loop:${id}`,
      tone: "error",
      title: `The flow loops back to ${name(question)}`,
      detail: "Customers would be asked it twice — the calculator stops there instead. Change a “Next question” or “Then go to”.",
      questionId: id,
    });
  }

  const reached = reachable(service, byId);
  for (const question of service.questions) {
    if (reached.has(question.id)) continue;
    issues.push({
      id: `orphan:${question.id}`,
      tone: "warning",
      title: `${name(question)} is never asked`,
      detail: "No question or answer leads to it. Link it into the flow or delete it.",
      questionId: question.id,
    });
  }

  return [...new Map(issues.map((issue) => [issue.id, issue])).values()];
}

/** Issue counts per service id, for the services list. */
export function issuesByService(services: readonly CalcService[]): ReadonlyMap<string, FlowIssue[]> {
  return new Map(services.map((service) => [service.id, checkService(service)]));
}

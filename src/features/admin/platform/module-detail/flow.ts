/**
 * A calculator service's questionnaire as an outline: the main path from the
 * first question, and for every option that jumps elsewhere, the sub-path it
 * opens and the question where that sub-path rejoins. Pure, so it is easy to
 * reason about and cheap to memoise.
 */
import { describeEffect } from "@/lib/calculator";
import type { CalcOption, CalcQuestion, CalcService } from "@/types";

export interface FlowOption {
  option: CalcOption;
  /** "+$1,200" · "+$40 per sq ft" · "+15%" — undefined when the choice does not change the price. */
  effect?: string;
  /** The sub-path this option opens instead of the question's default next step. */
  branch?: FlowPath;
}

export interface FlowStep {
  question: CalcQuestion;
  /** A number question's own rate, e.g. "+$40 per sq ft". */
  rate?: string;
  options: FlowOption[];
}

export interface FlowPath {
  steps: FlowStep[];
  /** Where the path joins a question already listed above it; undefined when it ends the flow. */
  rejoins?: CalcQuestion;
}

/** Deep enough for every flow we ship; a guard against configs that branch without end. */
const MAX_DEPTH = 4;

export function buildFlow(service: CalcService): FlowPath {
  const byId = new Map(service.questions.map((question) => [question.id, question]));

  const walk = (startId: string | null | undefined, stop: ReadonlySet<string>, depth: number): FlowPath => {
    const questions: CalcQuestion[] = [];
    const seen = new Set<string>();
    let rejoins: CalcQuestion | undefined;
    let id = startId ?? null;
    while (id) {
      const question = byId.get(id);
      if (!question || seen.has(id)) break;
      if (stop.has(id)) {
        rejoins = question;
        break;
      }
      seen.add(id);
      questions.push(question);
      id = question.next ?? null;
    }

    // Everything listed so far — this path and the ones around it — is where a branch can rejoin.
    const listed = new Set([...stop, ...seen]);
    const steps = questions.map<FlowStep>((question) => ({
      question,
      rate:
        question.type === "number" && question.pricePerUnit
          ? describeEffect({ type: "per_unit", amount: question.pricePerUnit, unitQuestionId: question.id }, service)
          : undefined,
      options:
        question.type === "number"
          ? []
          : question.options.map((option) => ({
              option,
              effect: option.price ? describeEffect(option.price, service) : undefined,
              branch:
                option.next && option.next !== question.next && depth < MAX_DEPTH
                  ? walk(option.next, listed, depth + 1)
                  : undefined,
            })),
    }));
    return { steps, rejoins };
  };

  return walk(service.firstQuestionId, new Set(), 0);
}

/** "Pick one" · "Pick any" · "Pick at least 2" · "Number, 30–100 sq ft" */
export function answerKind(question: CalcQuestion): string {
  switch (question.type) {
    case "single":
      return "Pick one";
    case "multi":
      return question.min && question.min > 0 ? `Pick at least ${question.min}` : "Pick any";
    case "number":
      return `Number, ${question.min.toLocaleString("en-US")}–${question.max.toLocaleString("en-US")} ${question.unit}`;
  }
}

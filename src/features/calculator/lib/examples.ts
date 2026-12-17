/**
 * "On the estimate" examples: how one answer will read once it is listed —
 * the same wording rules as the pricing engine (`priceLines` in
 * @/lib/calculator), worked out for a single option or number question so the
 * builder can show it right beside the fields that decide it.
 */
import { describeAnswer, isAnswered, questionLabel } from "@/lib/calculator";
import { MINUS, money, number } from "@/lib/format";
import type { CalcNumberQuestion, CalcOption, CalcService } from "@/types";
import type { ChoiceQuestion } from "./ops";

export interface ExampleLine {
  label: string;
  /** The math, for per-unit and percentage lines. */
  detail?: string;
  /** Whole dollars; zero means the engine leaves the line off the estimate. */
  amount: number;
}

function rate(amount: number): string {
  return money(amount, { cents: !Number.isInteger(amount) });
}

/** "1,800 sq ft" · "1 room" — the engine's own wording when the value is in range. */
function quantity(question: CalcNumberQuestion, value: number): string {
  if (isAnswered(question, value)) return describeAnswer(question, value);
  const unit = question.unit.trim();
  return unit ? `${number(value)} ${unit}` : number(value);
}

/** The default wording the engine gives an option's line, before any `lineLabel`. */
export function defaultOptionLine(question: ChoiceQuestion, option: CalcOption): string {
  const label = option.label.trim() || "Untitled option";
  return question.type === "single" ? `${questionLabel(question)} — ${label}` : label;
}

/**
 * An option's estimate line. Per-unit prices are shown at the number question's
 * starting value, and multipliers against the base price — the examples a
 * customer who accepts the defaults would see.
 */
export function optionExample(service: CalcService, question: ChoiceQuestion, option: CalcOption): ExampleLine {
  const label = option.lineLabel?.trim() || defaultOptionLine(question, option);
  const price = option.price;
  if (!price) return { label, amount: 0 };
  switch (price.type) {
    case "flat":
      return { label, amount: Math.round(price.amount) };
    case "per_unit": {
      const unit = service.questions.find((candidate) => candidate.id === price.unitQuestionId);
      if (unit?.type !== "number") return { label, amount: 0 };
      return {
        label,
        detail: `${quantity(unit, unit.defaultValue)} × ${rate(price.amount)}`,
        amount: Math.round(price.amount * unit.defaultValue),
      };
    }
    case "multiplier": {
      const pct = Math.round((price.factor - 1) * 1000) / 10;
      const sign = pct > 0 ? "+" : pct < 0 ? MINUS : "";
      return {
        label,
        detail: `${sign}${Math.abs(pct)}% of ${money(service.basePrice)}`,
        amount: Math.round(service.basePrice * (price.factor - 1)),
      };
    }
  }
}

/** A number question's line at its starting value. */
export function numberExample(question: CalcNumberQuestion): ExampleLine {
  const amount = question.defaultValue;
  const label = `${questionLabel(question)} — ${quantity(question, amount)}`;
  if (!question.pricePerUnit) return { label, amount: 0 };
  return {
    label,
    detail: `${quantity(question, amount)} × ${rate(question.pricePerUnit)}`,
    amount: Math.round(amount * question.pricePerUnit),
  };
}

/** The question-level example: its first priced answer, else its first answer. */
export function questionExample(service: CalcService, question: ChoiceQuestion | CalcNumberQuestion): ExampleLine | undefined {
  if (question.type === "number") return numberExample(question);
  const option = question.options.find((candidate) => candidate.price) ?? question.options[0];
  return option ? optionExample(service, question, option) : undefined;
}

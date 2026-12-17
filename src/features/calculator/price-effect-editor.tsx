import { type ReactElement, useId } from "react";
import { FormField } from "@/components/shared/form-field";
import { MoneyInput } from "@/components/shared/inputs";
import { questionLabel } from "@/lib/calculator";
import type { CalcNumberQuestion, CalcPriceEffect, CalcService } from "@/types";
import { ChoiceSelect } from "./choice-select";
import { FactorInput } from "./fields";

type EffectType = CalcPriceEffect["type"] | "none";

const EFFECT_LABEL: Record<EffectType, string> = {
  none: "No change",
  flat: "Flat amount",
  per_unit: "Per unit",
  multiplier: "Multiplier",
};

/** Largest discount or surcharge a flat amount accepts. */
const FLAT_LIMIT = 1_000_000;

export interface PriceEffectEditorProps {
  service: CalcService;
  value: CalcPriceEffect | undefined;
  onChange: (price: CalcPriceEffect | undefined) => void;
}

/**
 * How picking an option moves the price: nothing, a flat amount (negative for a
 * discount), an amount per unit of a number question, or a multiplier on
 * everything priced before it.
 */
export function PriceEffectEditor({ service, value, onChange }: PriceEffectEditorProps): ReactElement {
  const id = useId();
  const type: EffectType = value?.type ?? "none";
  const numberQuestions = service.questions.filter((question): question is CalcNumberQuestion => question.type === "number");
  const amount = value && value.type !== "multiplier" ? value.amount : 0;

  const changeType = (next: EffectType): void => {
    switch (next) {
      case "none":
        onChange(undefined);
        return;
      case "flat":
        onChange({ type: "flat", amount });
        return;
      case "per_unit":
        onChange({
          type: "per_unit",
          amount,
          unitQuestionId: value?.type === "per_unit" ? value.unitQuestionId : (numberQuestions[0]?.id ?? ""),
        });
        return;
      case "multiplier":
        onChange({ type: "multiplier", factor: value?.type === "multiplier" ? value.factor : 1.1 });
    }
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 @[24rem]/option:grid-cols-2">
      <FormField htmlFor={`${id}type`} label="Price">
        <ChoiceSelect<EffectType>
          id={`${id}type`}
          items={(["none", "flat", "per_unit", "multiplier"] as const).map((effect) => ({
            value: effect,
            label: EFFECT_LABEL[effect],
            disabled: effect === "per_unit" && numberQuestions.length === 0,
            content:
              effect === "per_unit" && numberQuestions.length === 0 ? (
                <span className="flex flex-col">
                  {EFFECT_LABEL[effect]}
                  <span className="text-muted-foreground text-xs">Add a number question first</span>
                </span>
              ) : undefined,
          }))}
          onChange={changeType}
          value={type}
        />
      </FormField>

      {value?.type === "flat" && (
        <FormField hint={value.amount < 0 ? "A discount — shown with a minus." : undefined} label="Amount">
          <MoneyInput
            cents={false}
            min={-FLAT_LIMIT}
            onChange={(next) => onChange({ type: "flat", amount: Math.min(FLAT_LIMIT, next ?? 0) })}
            value={value.amount}
          />
        </FormField>
      )}

      {value?.type === "per_unit" && (
        <>
          <FormField label="Amount per unit">
            <MoneyInput onChange={(next) => onChange({ ...value, amount: next ?? 0 })} value={value.amount} />
          </FormField>
          <FormField className="@[24rem]/option:col-span-2" htmlFor={`${id}unit`} label="Counted from">
            <ChoiceSelect
              id={`${id}unit`}
              items={numberQuestions.map((question) => ({
                value: question.id,
                label: question.unit.trim() ? `${questionLabel(question)} (${question.unit.trim()})` : questionLabel(question),
              }))}
              missingLabel="A question that no longer asks for a number"
              onChange={(unitQuestionId) => onChange({ ...value, unitQuestionId })}
              placeholder="Pick a number question"
              value={value.unitQuestionId || undefined}
            />
          </FormField>
        </>
      )}

      {value?.type === "multiplier" && (
        <FormField hint="Applies to everything priced before this question." htmlFor={`${id}factor`} label="Multiply by">
          <FactorInput id={`${id}factor`} onChange={(factor) => onChange({ type: "multiplier", factor })} value={value.factor} />
        </FormField>
      )}
    </div>
  );
}

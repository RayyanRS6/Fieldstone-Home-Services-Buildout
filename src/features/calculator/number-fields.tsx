import { PlusIcon, XIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FormField } from "@/components/shared/form-field";
import { MoneyInput, QuantityInput } from "@/components/shared/inputs";
import { Button } from "@/components/ui/button";
import { describeEffect } from "@/lib/calculator";
import { number } from "@/lib/format";
import type { CalcNumberQuestion } from "@/types";
import { useServiceEditor } from "./editor-context";
import { CommitInput } from "./fields";
import { numberExample } from "./lib/examples";
import { IconAction, LineExample } from "./parts";

const MAX_PRESETS = 5;

/** The body of a number question: its unit and range, the price per unit, and the quick-pick presets. */
export function NumberFields({ question }: { question: CalcNumberQuestion }): ReactElement {
  const { service, editQuestion } = useServiceEditor();
  const edit = (patch: Partial<Omit<CalcNumberQuestion, "id" | "type">>): void =>
    editQuestion(question.id, (current) => (current.type === "number" ? { ...current, ...patch } : current));
  const presets = question.presets ?? [];
  const setPresets = (next: { label: string; value: number }[]): void => edit({ presets: next.length > 0 ? next : undefined });
  const unit = question.unit.trim() || "units";

  return (
    <div className="@container/number flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 @[22rem]/number:grid-cols-2">
        <FormField hint="Plural, as customers read it: “sq ft”, “rooms”." label="Unit">
          <CommitInput onCommit={(text) => edit({ unit: text })} placeholder="units" value={question.unit} />
        </FormField>
        <FormField
          hint={
            question.pricePerUnit
              ? `Reads as “${describeEffect({ type: "per_unit", amount: question.pricePerUnit, unitQuestionId: question.id }, service)}”.`
              : "Leave empty if the quantity only feeds other prices."
          }
          label="Price per unit"
          optional
        >
          <MoneyInput
            onChange={(value) => edit({ pricePerUnit: value ? value : undefined })}
            value={question.pricePerUnit}
          />
        </FormField>
        <FormField label="Minimum">
          <QuantityInput onChange={(min) => edit({ min })} step={question.step > 0 ? question.step : 1} unit={unit} value={question.min} />
        </FormField>
        <FormField label="Maximum">
          <QuantityInput onChange={(max) => edit({ max })} step={question.step > 0 ? question.step : 1} unit={unit} value={question.max} />
        </FormField>
        <FormField hint="How much − and + move it." label="Step">
          <QuantityInput min={1} onChange={(step) => edit({ step })} value={question.step} />
        </FormField>
        <FormField hint="Where the slider starts." label="Starting value">
          <QuantityInput
            max={question.max}
            min={question.min}
            onChange={(defaultValue) => edit({ defaultValue })}
            step={question.step > 0 ? question.step : 1}
            unit={unit}
            value={question.defaultValue}
          />
        </FormField>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h4 className="font-medium text-[13px]">Presets</h4>
          <span className="text-muted-foreground text-xs">One-tap answers, like “Average home · 1,800”</span>
        </div>
        {presets.length > 0 && (
          <ul className="flex flex-col gap-2">
            {presets.map((preset, index) => (
              // Presets have no ids; their position is their identity while editing.
              <li className="flex min-w-0 items-center gap-2" key={index}>
                <CommitInput
                  aria-label={`Preset ${index + 1} label`}
                  className="min-w-0 flex-1"
                  onCommit={(label) => setPresets(presets.map((item, i) => (i === index ? { ...item, label } : item)))}
                  placeholder="Label"
                  value={preset.label}
                />
                <QuantityInput
                  className="w-36 shrink-0"
                  max={question.max}
                  min={question.min}
                  onChange={(value) => setPresets(presets.map((item, i) => (i === index ? { ...item, value } : item)))}
                  step={question.step > 0 ? question.step : 1}
                  value={preset.value}
                />
                <IconAction
                  icon={XIcon}
                  label={`Remove preset ${preset.label || index + 1}`}
                  onClick={() => setPresets(presets.filter((_, i) => i !== index))}
                />
              </li>
            ))}
          </ul>
        )}
        <Button
          className="w-fit text-muted-foreground hover:text-foreground"
          disabled={presets.length >= MAX_PRESETS}
          onClick={() =>
            setPresets([...presets, { label: `About ${number(question.defaultValue)} ${unit}`, value: question.defaultValue }])
          }
          size="sm"
          variant="ghost"
        >
          <PlusIcon aria-hidden="true" />
          Add preset
        </Button>
      </div>

      <LineExample caption={`On the estimate, at ${number(question.defaultValue)} ${unit}`} line={numberExample(question)} />
    </div>
  );
}

import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { ArrowRightIcon, MinusIcon, PlusIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { FieldTooltipPopup } from "@/components/shell/field-screen";
import { describeAnswer, describeEffect, questionLabel } from "@/lib/calculator";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalcNumberQuestion, CalcResult, CalcService } from "@/types";

export interface NumberQuestionProps {
  service: CalcService;
  question: CalcNumberQuestion;
  value: number;
  /** The running estimate with this value in it, for the "adds $X" line. */
  live: CalcResult;
  labelledBy: string;
  onChange: (value: number) => void;
  onContinue: (value: number) => void;
}

/** "1,850 sq ft" → ["1,850", "sq ft"]; "1 valve" → ["1", "valve"]. */
function splitQuantity(text: string): [string, string] {
  const space = text.indexOf(" ");
  return space === -1 ? [text, ""] : [text.slice(0, space), text.slice(space + 1)];
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactElement;
}): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            // The outline button's inner highlight follows the circle too.
            className="size-11 shrink-0 rounded-full before:rounded-full sm:size-10"
            disabled={disabled}
            onClick={onClick}
            size="icon"
            variant="outline"
          />
        }
      >
        {children}
      </TooltipTrigger>
      <FieldTooltipPopup>{label}</FieldTooltipPopup>
    </Tooltip>
  );
}

/** A number: the value big, a slider, − / + and preset chips. The price follows every move. */
export function NumberQuestion({
  service,
  question,
  value,
  live,
  labelledBy,
  onChange,
  onContinue,
}: NumberQuestionProps): ReactElement {
  const { min, max, step } = question;
  const set = (next: number): void => {
    const snapped = Math.round((next - min) / step) * step + min;
    onChange(Math.min(max, Math.max(min, Number(snapped.toFixed(6)))));
  };
  const [amount, unit] = splitQuantity(describeAnswer(question, value));
  const [minAmount, minUnit] = splitQuantity(describeAnswer(question, min));
  const [maxAmount, maxUnit] = splitQuantity(describeAnswer(question, max));
  const noun = questionLabel(question).toLowerCase();
  const priced = live.lines.find((line) => line.id === question.id);
  const rate = question.pricePerUnit
    ? describeEffect({ type: "per_unit", amount: question.pricePerUnit, unitQuestionId: question.id }, service)
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-xs/5 @md/step:p-6">
        <div aria-hidden="true" className="flex items-baseline justify-center gap-2">
          <span className="nums font-semibold text-5xl tracking-tight @md/step:text-6xl">{amount}</span>
          {unit && <span className="font-medium text-lg text-muted-foreground">{unit}</span>}
        </div>

        <div className="flex items-center gap-3">
          <StepButton disabled={value <= min} label={`Decrease ${noun}`} onClick={() => set(value - step)}>
            <MinusIcon aria-hidden="true" />
          </StepButton>
          <SliderPrimitive.Root
            className="min-w-0 flex-1"
            largeStep={step * 10}
            max={max}
            min={min}
            onValueChange={(next) => set(next)}
            step={step}
            thumbAlignment="edge"
            value={value}
          >
            <SliderPrimitive.Control className="flex h-11 w-full touch-none select-none items-center">
              <SliderPrimitive.Track className="relative h-2 w-full rounded-full bg-muted dark:bg-input">
                <SliderPrimitive.Indicator className="rounded-full bg-tenant" />
                <SliderPrimitive.Thumb
                  aria-labelledby={labelledBy}
                  className="block size-7 rounded-full border-2 border-tenant bg-background shadow-md/10 outline-none transition-[box-shadow,scale] duration-150 has-focus-visible:ring-4 has-focus-visible:ring-tenant/25 data-dragging:scale-110"
                  getAriaValueText={(_formatted, next) => describeAnswer(question, next)}
                />
              </SliderPrimitive.Track>
            </SliderPrimitive.Control>
          </SliderPrimitive.Root>
          <StepButton disabled={value >= max} label={`Increase ${noun}`} onClick={() => set(value + step)}>
            <PlusIcon aria-hidden="true" />
          </StepButton>
        </div>

        <div aria-hidden="true" className="-mt-3 flex justify-between px-14 text-muted-foreground text-xs">
          <span className="nums">
            {minAmount} {minUnit}
          </span>
          <span className="nums">
            {maxAmount} {maxUnit}
          </span>
        </div>

        {question.presets && question.presets.length > 0 && (
          // Equal tiles in one row (label over value), so two or three presets sit evenly at any width.
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${Math.min(question.presets.length, 3)}, minmax(0, 1fr))` }}
          >
            {question.presets.map((preset) => {
              const active = preset.value === value;
              return (
                <button
                  aria-pressed={active}
                  className={cn(
                    // Labels from the top, values on one line along the bottom, however the labels wrap.
                    "flex min-h-11 cursor-pointer flex-col items-center justify-between gap-0.5 rounded-xl border bg-background px-2 py-2 text-center outline-none transition-[background-color,border-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-tenant active:scale-[0.97] dark:bg-input/32",
                    active && "border-tenant bg-tenant/8 hover:bg-tenant/8 dark:bg-tenant/16 dark:hover:bg-tenant/16",
                  )}
                  key={preset.label}
                  onClick={() => set(preset.value)}
                  type="button"
                >
                  <span className="text-balance font-medium text-[13px] leading-4">{preset.label}</span>
                  <span className="nums text-muted-foreground text-xs leading-4">
                    {describeAnswer(question, preset.value)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 @md/step:flex-row @md/step:items-center @md/step:justify-between">
        <p className="text-muted-foreground text-sm">
          {priced ? (
            <>
              Adds <span className="nums font-semibold text-foreground">{money(priced.amount)}</span>
              {rate && <span className="nums"> · {rate.replace(/^\+/, "")}</span>}
            </>
          ) : rate ? (
            <span className="nums">{rate.replace(/^\+/, "")}</span>
          ) : (
            "A rough number is fine — we measure on site"
          )}
        </p>
        <Button className="w-full @md/step:w-auto" onClick={() => onContinue(value)} size="lg">
          Continue
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

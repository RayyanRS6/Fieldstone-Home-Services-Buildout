import type { ReactElement } from "react";
import { FormField } from "@/components/shared/form-field";
import { RadioGroupPrimitive, RadioPrimitive } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { NEXT_STEPS, type NextStepId, type VisitDraft } from "./flow-model";

/**
 * Step 4 — what should happen next, as four big cards, plus an optional note
 * for the office. The choice becomes the lead's next action in the office.
 */
export function NextStepStep({
  draft,
  onChange,
  error,
}: {
  draft: VisitDraft;
  onChange: (patch: Partial<VisitDraft>) => void;
  error: string | undefined;
}): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <RadioGroupPrimitive<NextStepId | null>
          aria-invalid={error ? true : undefined}
          aria-label="Recommended next step"
          className="flex flex-col gap-2.5"
          onValueChange={(next) => {
            if (next) onChange({ nextStep: next });
          }}
          value={draft.nextStep ?? null}
        >
          {NEXT_STEPS.map((choice) => {
            const Icon = choice.icon;
            return (
              <RadioPrimitive.Root
                className="group flex w-full cursor-pointer select-none items-center gap-3.5 rounded-2xl border bg-card p-4 text-left text-card-foreground shadow-xs/5 outline-none transition-[background-color,border-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] data-checked:border-foreground/40 data-checked:bg-accent/72 dark:data-checked:bg-accent"
                key={choice.id}
                value={choice.id}
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground transition-colors duration-150 group-data-checked:bg-foreground group-data-checked:text-background">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-pretty font-medium text-base leading-6">{choice.label}</span>
                  <span className="text-pretty text-[13px] text-muted-foreground leading-5">{choice.description}</span>
                </span>
                <span
                  aria-hidden="true"
                  className="flex size-5.5 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground/40 transition-colors duration-150 group-data-checked:border-foreground"
                >
                  <span className="size-2.5 scale-0 rounded-full bg-foreground transition-transform duration-150 ease-(--ease-out-quint) group-data-checked:scale-100" />
                </span>
              </RadioPrimitive.Root>
            );
          })}
        </RadioGroupPrimitive>
        {error && (
          <p className="px-1 text-destructive-foreground text-sm" role="alert">
            {error}
          </p>
        )}
      </div>

      <FormField label="Note for the office" optional>
        <Textarea
          className="text-base sm:text-base"
          onChange={(event) => onChange({ officeNote: event.target.value })}
          placeholder="e.g. Wants financing options; both owners home after 5 PM"
          value={draft.officeNote}
        />
      </FormField>
    </div>
  );
}

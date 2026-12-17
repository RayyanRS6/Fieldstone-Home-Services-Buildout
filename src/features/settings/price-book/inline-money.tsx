import { type ReactElement, useId } from "react";
import { MoneyInput } from "@/components/shared/inputs";
import { cn } from "@/lib/utils";
import { useFieldDraft } from "../shared/use-field-draft";

interface InlineMoneyProps {
  value: number;
  onCommit: (next: number) => void;
  /** Accessible name, e.g. "Price of Water heater flush". */
  label: string;
  className?: string;
}

/**
 * A money amount edited in place in a table row: typing stays a draft, blur or
 * Enter saves, Escape (or emptying the field) puts the saved amount back.
 */
export function InlineMoney({ value, onCommit, label, className }: InlineMoneyProps): ReactElement {
  const id = useId();
  const field = useFieldDraft<number | undefined>({
    value,
    onCommit: (next) => {
      if (next !== undefined) onCommit(next);
    },
    normalize: (next) => next ?? value,
  });

  return (
    <div className={cn("w-28", className)} data-row-click="ignore" {...field.containerProps}>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <MoneyInput id={id} onChange={field.onChange} value={field.value} />
    </div>
  );
}

import { CheckIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useId } from "react";
import { RadioGroupPrimitive, RadioPrimitive } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

/*
 * Each option names itself from its own text (`aria-labelledby`): inside a
 * `FormField`, Base UI would otherwise label every radio with the field's
 * label — "Stage", "Stage", "Stage" instead of "Before", "In progress", "After".
 */

export interface ChoiceOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Quiet value on the right of a `ChoiceList` row, e.g. a price range. */
  meta?: ReactNode;
}

export interface ChoiceChipsProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly ChoiceOption<T>[];
  "aria-label": string;
  className?: string;
}

/**
 * A short single choice as thumb-sized chips — quicker than a select on a
 * phone for two to five options.
 *
 * @example
 * <ChoiceChips aria-label="Photo type" value={kind} onChange={setKind} options={PHOTO_KINDS} />
 */
export function ChoiceChips<T extends string>({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
  className,
}: ChoiceChipsProps<T>): ReactElement {
  const id = useId();
  return (
    <RadioGroupPrimitive<T>
      aria-label={ariaLabel}
      className={cn("flex flex-wrap gap-2", className)}
      onValueChange={(next) => onChange(next)}
      value={value}
    >
      {options.map((option, index) => (
        <RadioPrimitive.Root
          aria-labelledby={`${id}${index}`}
          // A full 44px thumb target on touch screens, like the completion flow's chips.
          className="inline-flex min-h-10 cursor-pointer select-none items-center rounded-full border bg-background px-4 py-2 text-left font-medium text-[15px] leading-5 outline-none transition-[background-color,border-color,color,scale] duration-150 ease-(--ease-out-quint) pointer-coarse:min-h-11 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:scale-[0.96] data-checked:border-foreground data-checked:bg-foreground data-checked:text-background dark:bg-input/32 dark:data-checked:bg-foreground"
          key={option.value}
          value={option.value}
        >
          <span id={`${id}${index}`}>{option.label}</span>
        </RadioPrimitive.Root>
      ))}
    </RadioGroupPrimitive>
  );
}

/**
 * The same single choice as stacked rows, for options with long names or a
 * value worth showing (job types and their price ranges).
 *
 * @example
 * <ChoiceList aria-label="Job type" value={jobType} onChange={setJobType}
 *   options={jobTypes.map((t) => ({ value: t.name, label: t.name, meta: priceRange(t) }))} />
 */
export function ChoiceList<T extends string>({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
  className,
}: ChoiceChipsProps<T>): ReactElement {
  const id = useId();
  return (
    <RadioGroupPrimitive<T>
      aria-label={ariaLabel}
      className={cn("flex w-full flex-col gap-2", className)}
      onValueChange={(next) => onChange(next)}
      value={value}
    >
      {options.map((option, index) => (
        <RadioPrimitive.Root
          aria-describedby={option.meta ? `${id}${index}-meta` : undefined}
          aria-labelledby={`${id}${index}`}
          className="group flex min-h-12 w-full cursor-pointer select-none items-center gap-3 rounded-xl border bg-background px-3.5 py-2.5 text-left outline-none transition-[background-color,border-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] data-checked:border-foreground/32 data-checked:bg-accent dark:bg-input/32 dark:data-checked:bg-accent"
          key={option.value}
          value={option.value}
        >
          <span className="min-w-0 flex-1 text-pretty font-medium text-[15px] leading-5" id={`${id}${index}`}>
            {option.label}
          </span>
          {option.meta && (
            <span className="nums shrink-0 text-[13px] text-muted-foreground leading-5" id={`${id}${index}-meta`}>
              {option.meta}
            </span>
          )}
          <CheckIcon
            aria-hidden="true"
            className="size-4 shrink-0 opacity-0 transition-opacity duration-150 group-data-checked:opacity-100"
          />
        </RadioPrimitive.Root>
      ))}
    </RadioGroupPrimitive>
  );
}

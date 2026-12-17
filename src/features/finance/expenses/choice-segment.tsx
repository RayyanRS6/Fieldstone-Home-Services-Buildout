import type { ReactElement } from "react";
import { useFormField } from "@/components/shared/form-field";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";

export interface ChoiceSegmentProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  options: ReadonlyArray<{ value: V; label: string }>;
  className?: string;
}

/**
 * A short single choice inside a form, as a segmented control labelled by its
 * FormField — the pattern the customer form uses for "Household / Business".
 */
export function ChoiceSegment<V extends string>({
  value,
  onChange,
  options,
  className,
}: ChoiceSegmentProps<V>): ReactElement {
  const field = useFormField();
  return (
    <SegmentedControl aria-labelledby={field?.labelId} className={cn("w-full", className)} role="group">
      {options.map((option) => (
        <SegmentedControlItem
          aria-pressed={value === option.value}
          className="flex-1"
          data-pressed={value === option.value ? "" : undefined}
          key={option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

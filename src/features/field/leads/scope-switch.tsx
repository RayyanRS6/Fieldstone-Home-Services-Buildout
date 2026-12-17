import type { ReactElement } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { number } from "@/lib/format";
import type { LeadScope } from "./lead-model";

const OPTIONS: readonly { value: LeadScope; label: string }[] = [
  { value: "mine", label: "Mine" },
  { value: "team", label: "Team" },
];

export interface ScopeSwitchProps {
  value: LeadScope;
  onChange: (value: LeadScope) => void;
  counts: Record<LeadScope, number>;
}

/** Mine | Team — the technician's own leads, or every open lead in the company. */
export function ScopeSwitch({ value, onChange, counts }: ScopeSwitchProps): ReactElement {
  return (
    <SegmentedControl aria-label="Whose leads" className="w-full" role="group">
      {OPTIONS.map((option) => {
        const active = option.value === value;
        return (
          <SegmentedControlItem
            aria-pressed={active}
            className="h-10 flex-1 gap-1.5 text-[15px] sm:h-10 sm:text-[15px]"
            data-pressed={active ? "" : undefined}
            key={option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
            <span className="nums font-normal text-[13px] text-muted-foreground">{number(counts[option.value])}</span>
          </SegmentedControlItem>
        );
      })}
    </SegmentedControl>
  );
}

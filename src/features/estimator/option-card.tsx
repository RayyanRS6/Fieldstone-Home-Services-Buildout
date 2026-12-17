import { motion } from "motion/react";
import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { CalcOption } from "@/types";
import { EASE_OUT_QUINT, type PriceImpact } from "./estimator-lib";

/** A check that draws itself in when its card is picked. */
function CheckMark({ checked }: { checked: boolean }): ReactElement {
  return (
    <svg aria-hidden="true" className="size-3.5" fill="none" viewBox="0 0 16 16">
      <motion.path
        animate={{ opacity: checked ? 1 : 0, pathLength: checked ? 1 : 0 }}
        d="M3.5 8.5l3 3 6-7"
        initial={false}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2.25}
        transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
      />
    </svg>
  );
}

function Indicator({ kind, checked }: { kind: "radio" | "checkbox"; checked: boolean }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-5.5 shrink-0 place-items-center border-[1.5px] text-white transition-[background-color,border-color,scale] duration-200 ease-(--ease-out-quint)",
        kind === "radio" ? "rounded-full" : "rounded-md",
        checked ? "scale-105 border-tenant bg-tenant" : "border-input bg-background group-hover:border-foreground/30",
      )}
    >
      <CheckMark checked={checked} />
    </span>
  );
}

/** "• Most popular" */
export function OptionTag({ children }: { children: ReactNode }): ReactElement {
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full border bg-background px-2 font-medium text-[11px] text-muted-foreground leading-none dark:bg-input/32">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-tenant" />
      {children}
    </span>
  );
}

export interface OptionCardProps {
  option: CalcOption;
  impact?: PriceImpact;
  kind: "radio" | "checkbox";
  checked: boolean;
  /** Roving focus: only one card of a group is in the tab order. */
  focusable: boolean;
  onToggle: () => void;
}

/**
 * One answer as a large tappable card: icon, label, description, tag, and
 * what it does to the price. Behaves as a radio or a checkbox; the parent
 * group moves focus between cards with the arrow keys.
 */
export function OptionCard({ option, impact, kind, checked, focusable, onToggle }: OptionCardProps): ReactElement {
  const Icon = option.icon;
  const included = impact?.amount === 0;

  return (
    <button
      aria-checked={checked}
      className={cn(
        "group relative flex w-full cursor-pointer items-start gap-3.5 rounded-xl border bg-card p-4 text-left shadow-xs/5 outline-none transition-[border-color,background-color,box-shadow,scale] duration-200 ease-(--ease-out-quint)",
        "hover:border-foreground/20 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-tenant focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        checked && "border-tenant bg-tenant/5 shadow-none ring-1 ring-tenant hover:border-tenant dark:bg-tenant/10",
      )}
      data-checked={checked || undefined}
      data-option-card=""
      onClick={onToggle}
      role={kind}
      tabIndex={focusable ? 0 : -1}
      type="button"
    >
      {Icon && (
        <span
          aria-hidden="true"
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-lg transition-colors duration-200",
            checked ? "bg-tenant/12 text-tenant dark:bg-tenant/20" : "bg-muted text-foreground/75",
          )}
        >
          <Icon className="size-5" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {/* Price and control share the title line, so the description gets the card's full width. */}
        <span className="flex items-start gap-3">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-pretty font-medium text-[15px] leading-5.5">{option.label}</span>
            {option.badge && <OptionTag>{option.badge}</OptionTag>}
          </span>
          {impact && (
            <span
              className={cn(
                "nums shrink-0 whitespace-nowrap text-right text-sm leading-5.5",
                included ? "text-muted-foreground" : "font-semibold text-foreground",
              )}
            >
              {impact.label}
              {impact.hint && <span className="font-normal text-muted-foreground text-xs"> · {impact.hint}</span>}
            </span>
          )}
          <Indicator checked={checked} kind={kind} />
        </span>
        {option.description && (
          <span className="text-pretty text-muted-foreground text-sm leading-5">{option.description}</span>
        )}
      </span>
    </button>
  );
}

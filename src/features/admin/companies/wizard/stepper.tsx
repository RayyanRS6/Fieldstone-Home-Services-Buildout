import { CheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "@/lib/utils";
import { STEPS, type StepId } from "./draft";

/** The vertical list of steps (from md): done, current and the ones still ahead. */
export function Stepper({
  current,
  reached,
  hints,
  onSelect,
}: {
  current: number;
  /** Furthest step reached so far; steps up to it can be revisited. */
  reached: number;
  hints: Record<StepId, string>;
  onSelect: (index: number) => void;
}): ReactElement {
  return (
    <ol className="flex flex-col gap-1">
      {STEPS.map((step, index) => {
        const active = index === current;
        const done = index < reached && !active;
        const enabled = index <= reached;
        return (
          <li key={step.id}>
            <button
              aria-current={active ? "step" : undefined}
              className={cn(
                "group flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-start outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-background shadow-xs/5 ring-1 ring-border" : enabled && "hover:bg-accent/60",
                !enabled && "cursor-not-allowed opacity-56",
              )}
              disabled={!enabled}
              onClick={() => onSelect(index)}
              type="button"
            >
              <span
                className={cn(
                  "nums mt-px flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors duration-200",
                  done && "border-transparent bg-foreground text-background",
                  active && "border-brand text-brand",
                  !done && !active && "text-muted-foreground",
                )}
              >
                {done ? <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} /> : index + 1}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className={cn("font-medium text-sm leading-5", !active && !done && "text-muted-foreground")}>
                  {step.label}
                </span>
                <span className="truncate text-muted-foreground text-xs leading-4">{hints[step.id]}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Phones: "Step 2 of 5" with a segmented progress line. */
export function StepProgress({ current }: { current: number }): ReactElement {
  return (
    <div aria-hidden="true" className="flex gap-1">
      {STEPS.map((step, index) => (
        <span
          className={cn(
            "h-1 flex-1 rounded-full transition-colors duration-200",
            index < current ? "bg-foreground/72" : index === current ? "bg-brand" : "bg-muted",
          )}
          key={step.id}
        />
      ))}
    </div>
  );
}

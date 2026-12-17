import { CheckIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A section title with its step number, which turns into a check once the step's requirement is met. */
export function StepTitle({ step, done = false, children }: { step: number; done?: boolean; children: ReactNode }): ReactElement {
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className={cn(
          "nums flex size-5 shrink-0 items-center justify-center rounded-full font-semibold text-[11px] transition-colors duration-200 ease-(--ease-out-quint)",
          done ? "bg-success/12 text-success-foreground dark:bg-success/20" : "bg-muted text-muted-foreground",
        )}
      >
        {done ? <CheckIcon className="size-3" strokeWidth={3} /> : step}
      </span>
      <span className="min-w-0">{children}</span>
      {done && <span className="sr-only">(done)</span>}
    </span>
  );
}

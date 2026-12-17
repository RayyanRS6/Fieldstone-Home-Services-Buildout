import { type ReactElement, useEffect, useRef } from "react";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PipelineStage } from "@/types";

export interface StageChipsProps {
  stages: PipelineStage[];
  counts: Record<string, number>;
  /** Index of the column in view. */
  active: number;
  onSelect: (index: number) => void;
}

/**
 * Phones: one chip per stage with its count. The chip of the column in view
 * is filled; tapping a chip scrolls its column into view.
 */
export function StageChips({ stages, counts, active, onSelect }: StageChipsProps): ReactElement {
  const row = useRef<HTMLDivElement>(null);

  // Keep the chip of the column in view visible as the board is swiped.
  useEffect(() => {
    const chip = row.current?.children[active];
    if (!(chip instanceof HTMLElement) || !row.current) return;
    const { offsetLeft, offsetWidth } = chip;
    const { scrollLeft, clientWidth } = row.current;
    if (offsetLeft < scrollLeft + 16 || offsetLeft + offsetWidth > scrollLeft + clientWidth - 16) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      row.current.scrollTo({ left: offsetLeft - 16, behavior: reduce ? "auto" : "smooth" });
    }
  }, [active]);

  return (
    <nav aria-label="Stages" className="-mx-4 shrink-0">
      <div className="no-scrollbar relative flex gap-1.5 overflow-x-auto px-4 py-0.5" data-testid="stage-chips" ref={row}>
        {stages.map((stage, index) => {
          const current = index === active;
          return (
            <button
              aria-current={current ? "true" : undefined}
              className={cn(
                "relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 font-medium text-sm outline-none transition-[background-color,border-color,color] duration-200 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5",
                current
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground dark:bg-input/32",
              )}
              key={stage.id}
              onClick={() => onSelect(index)}
              type="button"
            >
              <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", stage.dot)} />
              {stage.name}
              <span className={cn("nums font-normal text-xs", current ? "opacity-72" : "")}>
                {number(counts[stage.id] ?? 0)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

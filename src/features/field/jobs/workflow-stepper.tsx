import { CheckIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type ReactElement, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { StagePlan } from "./job-model";

export interface WorkflowStepperProps {
  stages: readonly StagePlan[];
  /** The stage to keep centred — the one being worked. */
  focusId: string | undefined;
  /** A step was tapped: show that stage's tasks. */
  onSelect: (stageId: string) => void;
}

const LINE = "absolute top-1/2 h-0.5 -translate-y-1/2 transition-colors duration-200 ease-(--ease-out-quint)";

/**
 * The job's workflow as a compact horizontal stepper. It scrolls sideways and
 * keeps the current stage centred, easing along as stages are completed.
 */
export function WorkflowStepper({ stages, focusId, onSelect }: WorkflowStepperProps): ReactElement {
  const scrollerRef = useRef<HTMLOListElement>(null);
  const placed = useRef(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !focusId) return;
    const item = [...scroller.children].find(
      (child): child is HTMLElement => child instanceof HTMLElement && child.dataset.stageId === focusId,
    );
    if (!item) return;
    const left = item.offsetLeft - (scroller.clientWidth - item.offsetWidth) / 2;
    // Placed instantly on arrival; later moves glide (unless motion is reduced).
    scroller.scrollTo({ left: Math.max(0, left), behavior: placed.current && !reduceMotion ? "smooth" : "instant" });
    placed.current = true;
  }, [focusId, reduceMotion]);

  return (
    <ol
      aria-label="Workflow stages"
      className="no-scrollbar mask-fade-x relative -mx-4 flex overflow-x-auto overscroll-x-contain px-4"
      ref={scrollerRef}
    >
      {stages.map((plan, index) => {
        const reached = index > 0 && stages[index - 1]?.state === "done";
        const done = plan.state === "done";
        const current = plan.state === "current";
        return (
          <li className="flex w-[5.75rem] shrink-0" data-stage-id={plan.stage.id} key={plan.stage.id}>
            <button
              aria-current={current ? "step" : undefined}
              aria-label={`Stage ${plan.step}: ${plan.stage.name}${done ? ", done" : current ? ", current" : ""}`}
              className="group/step flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-xl px-1 pt-1 pb-1.5 outline-none transition-colors duration-150 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/60"
              onClick={() => onSelect(plan.stage.id)}
              type="button"
            >
              <span aria-hidden="true" className="relative flex h-7 w-full items-center justify-center">
                {index > 0 && <span className={cn(LINE, "-left-1 right-1/2", reached ? "bg-foreground/72" : "bg-border")} />}
                {index < stages.length - 1 && (
                  <span className={cn(LINE, "-right-1 left-1/2", done ? "bg-foreground/72" : "bg-border")} />
                )}
                <span
                  className={cn(
                    "nums relative flex size-7 items-center justify-center rounded-full font-semibold text-xs transition-[background-color,border-color,color,scale] duration-200 ease-(--ease-out-quint) group-active/step:scale-92",
                    done && "bg-foreground text-background",
                    current && "border-2 border-brand bg-background text-brand",
                    !done && !current && "border bg-background text-muted-foreground",
                  )}
                >
                  {done ? <CheckIcon className="size-3.5 animate-pop" strokeWidth={3} /> : plan.step}
                </span>
              </span>
              <span
                className={cn(
                  "line-clamp-2 text-balance text-center text-[11px] leading-[0.875rem]",
                  current ? "font-semibold text-foreground" : done ? "text-foreground/80" : "text-muted-foreground",
                )}
              >
                {plan.stage.name}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

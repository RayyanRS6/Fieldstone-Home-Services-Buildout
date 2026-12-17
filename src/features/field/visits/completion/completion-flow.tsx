import { ArrowLeftIcon, ArrowRightIcon, SendIcon, XIcon } from "lucide-react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { FieldActionBar, FieldIconButton, FieldScreen } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Appointment } from "@/types";
import { type DraftProblems, draftProblems, STEPS, type StepId, stepIndex, type VisitDraft } from "./flow-model";
import { ChecklistStep } from "./step-checklist";
import { FindingsStep } from "./step-findings";
import { NextStepStep } from "./step-next";
import { PhotosStep } from "./step-photos";
import { ReviewStep } from "./step-review";

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

/** Which step each problem is fixed on. */
const PROBLEM_STEP: Record<keyof DraftProblems, StepId> = { summary: "findings", nextStep: "next" };

/** One segment per step: done ones filled, the current one in the brand colour. (Announced as text by the flow.) */
function StepIndicator({ current }: { current: number }): ReactElement {
  return (
    <div aria-hidden="true" className="flex gap-1.5">
      {STEPS.map((step, index) => (
        <span
          className={cn(
            "h-1.5 min-w-0 flex-1 rounded-full transition-colors duration-200 ease-(--ease-out-quint)",
            index < current ? "bg-foreground/80" : index === current ? "bg-brand" : "bg-input",
          )}
          key={step.id}
        />
      ))}
    </div>
  );
}

export interface CompletionFlowProps {
  stop: Appointment;
  customerName: string;
  draft: VisitDraft;
  onDraftChange: (patch: Partial<VisitDraft>) => void;
  step: StepId;
  onStepChange: (step: StepId) => void;
  /** Leave the flow; the draft is kept. */
  onClose: () => void;
  onSubmit: () => void;
}

/**
 * "Complete visit" as five focused steps — checklist, findings, photos, next
 * step, review — with Back / Next pinned under the thumb. The draft lives
 * with the visit screen, so going back (or closing and coming back) keeps it.
 */
export function CompletionFlow({
  stop,
  customerName,
  draft,
  onDraftChange,
  step,
  onStepChange,
  onClose,
  onSubmit,
}: CompletionFlowProps): ReactElement {
  const reduceMotion = useReducedMotion();
  const contentRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    introRef.current?.focus({ preventScroll: true });
  }, [step]);
  // Which way the last move went, so the new step slides in from that side.
  const [direction, setDirection] = useState(0);
  // Problems are only pointed out once Next (or Submit) has been tried.
  const [checked, setChecked] = useState<ReadonlySet<StepId>>(new Set());
  const index = stepIndex(step);
  const current = STEPS[index] ?? STEPS[0];
  const problems = draftProblems(draft);
  const last = index === STEPS.length - 1;

  const goTo = (next: StepId): void => {
    setDirection(Math.sign(stepIndex(next) - index));
    onStepChange(next);
    contentRef.current?.closest("[data-scroll-root]")?.scrollTo({ top: 0 });
  };

  const blocking = (id: StepId): boolean =>
    (id === "findings" && problems.summary !== undefined) || (id === "next" && problems.nextStep !== undefined);

  const next = (): void => {
    if (blocking(step)) {
      setChecked((seen) => new Set(seen).add(step));
      return;
    }
    if (!last) {
      const following = STEPS[index + 1];
      if (following) goTo(following.id);
      return;
    }
    const firstProblem = (Object.keys(problems) as (keyof DraftProblems)[]).find((key) => problems[key]);
    if (firstProblem) {
      const target = PROBLEM_STEP[firstProblem];
      setChecked((seen) => new Set(seen).add(target));
      goTo(target);
      return;
    }
    onSubmit();
  };

  const back = (): void => {
    const previous = STEPS[index - 1];
    if (previous) goTo(previous.id);
  };

  const error = (id: StepId, message: string | undefined): string | undefined =>
    checked.has(id) ? message : undefined;

  return (
    <FieldScreen
      action={<FieldIconButton icon={<XIcon />} label="Close — your draft is kept" onClick={onClose} />}
      footer={
        <FieldActionBar>
          {index > 0 && (
            <Button onClick={back} variant="outline">
              <ArrowLeftIcon aria-hidden="true" />
              Back
            </Button>
          )}
          <Button onClick={next}>
            {last ? (
              <>
                <SendIcon aria-hidden="true" />
                Submit visit
              </>
            ) : (
              <>
                {step === "photos" && draft.photos.length === 0 ? "Skip photos" : "Next"}
                <ArrowRightIcon aria-hidden="true" />
              </>
            )}
          </Button>
        </FieldActionBar>
      }
      subtitle={`Step ${index + 1} of ${STEPS.length} · ${customerName}`}
      title={current.title}
    >
      <div className="flex flex-col gap-5" ref={contentRef}>
        {/* Focus lands here on every step, so a screen reader hears where it is and what the step is for. */}
        <div className="flex flex-col gap-3 px-1 outline-none" ref={introRef} tabIndex={-1}>
          <p className="sr-only">
            Step {index + 1} of {STEPS.length}: {current.title}.
          </p>
          <StepIndicator current={index} />
          <p className="text-pretty text-[15px] text-muted-foreground leading-6">{current.intro}</p>
        </div>
        <MotionConfig reducedMotion="user">
          <motion.div
            animate={{ opacity: 1, x: 0 }}
            initial={reduceMotion || direction === 0 ? false : { opacity: 0, x: direction * 24 }}
            key={step}
            transition={{ duration: 0.2, ease: EASE_OUT_QUINT }}
          >
            {step === "checklist" && <ChecklistStep stop={stop} />}
            {step === "findings" && (
              <FindingsStep
                draft={draft}
                error={error("findings", problems.summary)}
                onChange={onDraftChange}
                stop={stop}
              />
            )}
            {step === "photos" && <PhotosStep draft={draft} onChange={onDraftChange} stop={stop} />}
            {step === "next" && (
              <NextStepStep draft={draft} error={error("next", problems.nextStep)} onChange={onDraftChange} />
            )}
            {step === "review" && (
              <ReviewStep customerName={customerName} draft={draft} onEdit={goTo} problems={problems} stop={stop} />
            )}
          </motion.div>
        </MotionConfig>
      </div>
    </FieldScreen>
  );
}

import { InfoIcon } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { type ReactElement, useId } from "react";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { questionLabel } from "@/lib/calculator";
import { cn } from "@/lib/utils";
import type { CalcQuestion, CalcResult, CalcService } from "@/types";
import { scrollMarginClass, useEstimatorContext } from "./estimator-context";
import { MultiQuestion } from "./multi-question";
import { NumberQuestion } from "./number-question";
import { SingleQuestion } from "./single-question";
import { useFocusHeading, useRevealOnMove } from "./focus";
import { BackButton, STEP_HEADING, StepSlide } from "./step-chrome";
import type { EstimatorFlowModel } from "./use-estimator-flow";

/** The answers so far as small chips; tap one to go back and change it. */
function AnswerTrail({
  answered,
  currentId,
  onJump,
}: {
  answered: EstimatorFlowModel["answered"];
  currentId: string;
  onJump: (questionId: string) => void;
}): ReactElement | null {
  if (answered.length === 0) return null;
  return (
    <nav aria-label="Your answers so far" className="-mx-4 @xl/step:mx-0">
      <ol className="no-scrollbar mask-fade-x flex gap-1.5 overflow-x-auto px-4 py-0.5 @xl/step:flex-wrap @xl/step:overflow-visible @xl/step:px-0 @xl/step:[mask-image:none]">
        {answered.map(({ question, answer }) => {
          const current = question.id === currentId;
          return (
            <li className="shrink-0" key={question.id}>
              <button
                aria-current={current ? "step" : undefined}
                className={cn(
                  "relative inline-flex h-7 max-w-56 cursor-pointer items-center rounded-full border px-2.5 text-xs outline-none transition-[background-color,border-color,color] duration-150 pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0 focus-visible:ring-2 focus-visible:ring-tenant",
                  current
                    ? "border-tenant/40 bg-tenant/8 text-foreground dark:bg-tenant/16"
                    : "border-transparent bg-muted text-foreground/75 hover:bg-accent hover:text-foreground",
                )}
                onClick={() => onJump(question.id)}
                title={`${questionLabel(question)}: ${answer}`}
                type="button"
              >
                <span className="sr-only">Change {questionLabel(question)}: </span>
                <span className="truncate">{answer}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The quiet "why we ask" line under a question. */
function WhyWeAsk({ help }: { help: string }): ReactElement {
  return (
    <p className="flex gap-2 text-pretty text-[13px] text-muted-foreground leading-5">
      <InfoIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span>
        <span className="font-medium text-foreground/80">Why we ask: </span>
        {help}
      </span>
    </p>
  );
}

interface QuestionBodyProps {
  flow: EstimatorFlowModel;
  service: CalcService;
  question: CalcQuestion;
  live: CalcResult;
}

/** Heading, answer controls and help of one question — the part that slides. */
function QuestionBody({ flow, service, question, live }: QuestionBodyProps): ReactElement {
  const headingRef = useFocusHeading(flow.nav);
  const headingId = useId();

  let controls: ReactElement;
  switch (question.type) {
    case "single":
      controls = (
        <SingleQuestion
          answers={flow.answers}
          labelledBy={headingId}
          onAdvance={() => flow.advance(question)}
          onPick={(optionId) => flow.commit(question, optionId)}
          question={question}
          service={service}
        />
      );
      break;
    case "multi":
      controls = (
        <MultiQuestion
          answers={flow.answers}
          labelledBy={headingId}
          onChange={(selection) => flow.setDraft(question, selection)}
          onContinue={(selection) => flow.answer(question, selection)}
          question={question}
          selection={Array.isArray(flow.draft) ? flow.draft : []}
          service={service}
        />
      );
      break;
    case "number":
      controls = (
        <NumberQuestion
          labelledBy={headingId}
          live={live}
          onChange={(value) => flow.setDraft(question, value)}
          onContinue={(value) => flow.answer(question, value)}
          question={question}
          service={service}
          value={typeof flow.draft === "number" ? flow.draft : question.defaultValue}
        />
      );
      break;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className={STEP_HEADING} id={headingId} ref={headingRef} tabIndex={-1}>
          {question.title}
        </h2>
        {question.subtitle && (
          <p className="text-pretty text-[15px] text-muted-foreground leading-6">{question.subtitle}</p>
        )}
      </div>
      {controls}
      {question.help && <WhyWeAsk help={question.help} />}
    </div>
  );
}

/** One question per screen: progress and Back on top, the answer trail, then the question sliding in. */
export function QuestionStep({ flow }: { flow: EstimatorFlowModel }): ReactElement | null {
  const { embedded } = useEstimatorContext();
  const rootRef = useRevealOnMove(flow.nav);
  const { service, question, result, live, position } = flow;
  if (!service || !question || !result || !live) return null;

  return (
    <div className={cn("flex flex-col gap-5", scrollMarginClass(embedded))} ref={rootRef}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <BackButton onClick={flow.back} />
          <span className="nums text-muted-foreground text-sm">
            Question {position.index + 1} of {position.total}
          </span>
        </div>
        <Progress aria-label="Progress through the questions" value={Math.round(result.progress * 100)}>
          <ProgressTrack className="h-1 bg-muted dark:bg-input">
            <ProgressIndicator className="bg-tenant duration-300 ease-(--ease-out-quint)" />
          </ProgressTrack>
        </Progress>
      </div>

      <AnswerTrail answered={flow.answered} currentId={question.id} onJump={(id) => flow.goTo(id)} />

      <div className="relative">
        <AnimatePresence custom={flow.direction} initial={false} mode="popLayout">
          <StepSlide direction={flow.direction} key={question.id}>
            <QuestionBody flow={flow} live={live} question={question} service={service} />
          </StepSlide>
        </AnimatePresence>
      </div>
    </div>
  );
}

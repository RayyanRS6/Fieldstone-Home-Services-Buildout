import { ArrowRightIcon } from "lucide-react";
import { type ReactElement, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CalcAnswers, CalcService, CalcSingleQuestion } from "@/types";
import { optionImpacts } from "./estimator-lib";
import { handleOptionKeys } from "./focus";
import { OptionCard } from "./option-card";

/** The beat between a pick and the next question: long enough to see the check land. */
const ADVANCE_DELAY_MS = 380;

export interface SingleQuestionProps {
  service: CalcService;
  question: CalcSingleQuestion;
  answers: CalcAnswers;
  labelledBy: string;
  onPick: (optionId: string) => void;
  onAdvance: () => void;
}

/** One choice: big option cards with their price impact. Picking one moves on by itself. */
export function SingleQuestion({
  service,
  question,
  answers,
  labelledBy,
  onPick,
  onAdvance,
}: SingleQuestionProps): ReactElement {
  const answer = answers[question.id];
  const selected = typeof answer === "string" && question.options.some((o) => o.id === answer) ? answer : undefined;
  // Coming back to an answered question: offer Continue, so keeping the answer is one tap.
  const [answeredOnOpen] = useState(selected !== undefined);
  const impacts = useMemo(() => optionImpacts(service, answers, question), [service, answers, question]);

  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const pick = (optionId: string): void => {
    onPick(optionId);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(onAdvance, ADVANCE_DELAY_MS);
  };

  const focusTarget = selected ?? question.options[0]?.id;

  return (
    <div className="flex flex-col gap-5">
      <div
        aria-labelledby={labelledBy}
        className={cn("grid gap-3", question.options.length >= 5 && "@2xl/step:grid-cols-2")}
        onKeyDown={handleOptionKeys}
        role="radiogroup"
      >
        {question.options.map((option) => (
          <OptionCard
            checked={option.id === selected}
            focusable={option.id === focusTarget}
            impact={impacts.get(option.id)}
            key={option.id}
            kind="radio"
            onToggle={() => pick(option.id)}
            option={option}
          />
        ))}
      </div>
      {answeredOnOpen && selected && (
        <div className="flex justify-end">
          <Button
            className="w-full @md/step:w-auto"
            onClick={() => {
              window.clearTimeout(timer.current);
              onAdvance();
            }}
            size="lg"
          >
            Continue
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}

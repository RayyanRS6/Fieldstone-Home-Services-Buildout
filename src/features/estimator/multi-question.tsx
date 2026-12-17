import { ArrowRightIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CalcAnswers, CalcMultiQuestion, CalcService } from "@/types";
import { optionImpacts, selectionImpact, signedMoney } from "./estimator-lib";
import { handleOptionKeys } from "./focus";
import { OptionCard } from "./option-card";

export interface MultiQuestionProps {
  service: CalcService;
  question: CalcMultiQuestion;
  answers: CalcAnswers;
  selection: string[];
  labelledBy: string;
  onChange: (selection: string[]) => void;
  onContinue: (selection: string[]) => void;
}

/** Pick any (or at least `min`): checkbox cards, the running add-on total, Continue or skip. */
export function MultiQuestion({
  service,
  question,
  answers,
  selection,
  labelledBy,
  onChange,
  onContinue,
}: MultiQuestionProps): ReactElement {
  const min = question.min ?? 0;
  const picked = new Set(selection);
  const impacts = useMemo(() => optionImpacts(service, answers, question), [service, answers, question]);
  const added = useMemo(
    () => selectionImpact(service, answers, question, selection),
    [service, answers, question, selection],
  );
  const short = Math.max(0, min - selection.length);

  const toggle = (optionId: string): void => {
    // Keep the question's own order, whatever order things were ticked in.
    const next = picked.has(optionId) ? selection.filter((id) => id !== optionId) : [...selection, optionId];
    onChange(question.options.filter((o) => next.includes(o.id)).map((o) => o.id));
  };

  return (
    <div className="flex flex-col gap-5">
      <div
        aria-labelledby={labelledBy}
        className={cn("grid gap-3", question.options.length >= 5 && "@2xl/step:grid-cols-2")}
        onKeyDown={handleOptionKeys}
        role="group"
      >
        {question.options.map((option, index) => (
          <OptionCard
            checked={picked.has(option.id)}
            focusable={index === 0}
            impact={impacts.get(option.id)}
            key={option.id}
            kind="checkbox"
            onToggle={() => toggle(option.id)}
            option={option}
          />
        ))}
      </div>

      <div className="flex flex-col gap-3 @md/step:flex-row @md/step:items-center @md/step:justify-between">
        <p aria-live="polite" className="text-muted-foreground text-sm">
          {selection.length > 0 ? (
            <>
              {min > 0 ? "Your picks: " : "Add-ons: "}
              <span className="nums font-semibold text-foreground">
                {added === 0 ? "included" : signedMoney(added)}
              </span>
            </>
          ) : short > 0 ? (
            `Pick at least ${short === 1 ? "one" : short} to continue`
          ) : (
            "Nothing added yet"
          )}
        </p>
        {min === 0 && selection.length === 0 ? (
          <Button className="w-full @md/step:w-auto" onClick={() => onContinue([])} size="lg" variant="outline">
            Skip — none of these
          </Button>
        ) : (
          <Button
            className="w-full @md/step:w-auto"
            disabled={short > 0}
            onClick={() => onContinue(selection)}
            size="lg"
          >
            Continue
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

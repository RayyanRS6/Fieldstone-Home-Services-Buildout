import { ChevronDownIcon, CopyIcon, Trash2Icon } from "lucide-react";
import { type ReactElement, useId, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField } from "@/components/shared/form-field";
import { QuantityInput } from "@/components/shared/inputs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { describeEffect, questionLabel } from "@/lib/calculator";
import { number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalcNumberQuestion, CalcQuestion, CalcService } from "@/types";
import { AddQuestionMenu } from "./add-question-menu";
import { ChoiceSelect } from "./choice-select";
import { useServiceEditor } from "./editor-context";
import { CommitInput, optionalText } from "./fields";
import { questionExample } from "./lib/examples";
import { questionSummary, stepName } from "./lib/flow";
import {
  blankQuestion,
  changeQuestionType,
  duplicateQuestion,
  insertQuestionAfter,
  isChoice,
  type QuestionType,
  removalImpact,
  removeQuestion,
  typeChangeLosesWork,
} from "./lib/ops";
import { NumberFields } from "./number-fields";
import { OptionList } from "./option-list";
import { IconAction, LineExample, QUESTION_TYPE_ORDER, QUESTION_TYPES, StepBadge } from "./parts";

/** "Next question" value for the end of the flow. */
const END = "end";

/** "800–3,200 sq ft · +$1.25 per sq ft" */
function numberSummary(question: CalcNumberQuestion, service: CalcService): string {
  const unit = question.unit.trim() || "units";
  const range = `${number(question.min)}–${number(question.max)} ${unit}`;
  if (!question.pricePerUnit) return range;
  return `${range} · ${describeEffect({ type: "per_unit", amount: question.pricePerUnit, unitQuestionId: question.id }, service)}`;
}

export interface QuestionCardProps {
  question: CalcQuestion;
  step: string | undefined;
}

/** One question of the flow: a summary when closed; wording, answers and routing when open. */
export function QuestionCard({ question, step }: QuestionCardProps): ReactElement {
  const { service, layout, editQuestion, editService, isOpen, setOpen, reveal, highlightId } = useServiceEditor();
  const id = useId();
  const open = isOpen(question.id);
  const [typePrompt, setTypePrompt] = useState<{ type: QuestionType; open: boolean } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const meta = QUESTION_TYPES[question.type];
  const TypeIcon = meta.icon;
  const label = questionLabel(question).trim() || "this question";
  const example = questionExample(service, question);

  const applyType = (type: QuestionType): void => editQuestion(question.id, (current) => changeQuestionType(current, type));
  const requestType = (type: QuestionType): void => {
    if (typeChangeLosesWork(question, type)) setTypePrompt({ type, open: true });
    else applyType(type);
  };

  const addBelow = (type: QuestionType): void => {
    const created = blankQuestion(type);
    editService((current) => insertQuestionAfter(current, question.id, created));
    reveal(created.id);
  };

  const duplicate = (): void => {
    let copyId: string | undefined;
    editService((current) => {
      const result = duplicateQuestion(current, question.id);
      copyId = result.copyId;
      return result.service;
    });
    if (copyId) reveal(copyId);
  };

  const impact = removalImpact(service, question.id);
  const continuation = question.next ? service.questions.find((candidate) => candidate.id === question.next) : undefined;
  const deleteDescription = [
    continuation
      ? `Whatever led here will go straight to ${stepName(continuation, layout.steps)}.`
      : "Whatever led here will end the flow instead.",
    impact.branches === 1
      ? "The answer that branches here will follow it too."
      : impact.branches > 1
        ? `The ${impact.branches} answers that branch here will follow it too.`
        : "",
    impact.prices > 0 ? `${plural(impact.prices, "per-unit price")} counting this answer will be removed.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const nextItems = [
    { items: [{ value: END, label: "End of flow" }] },
    {
      label: "Questions",
      items: service.questions
        .filter((candidate) => candidate.id !== question.id)
        .map((candidate) => ({ value: candidate.id, label: stepName(candidate, layout.steps) })),
    },
  ];

  return (
    <Card
      className={cn(
        "scroll-mt-28 transition-shadow duration-300 ease-(--ease-out-quint)",
        highlightId === question.id && "ring-2 ring-brand/48",
      )}
      data-question-id={question.id}
      render={<article aria-label={`Question ${step ?? ""} ${label}`.replace(/\s+/g, " ")} />}
    >
      <Collapsible onOpenChange={(next) => setOpen(question.id, next)} open={open}>
        <div className="flex min-w-0 items-start gap-2.5 p-3 sm:px-4">
          <StepBadge className="mt-1" step={step} />
          <div className="min-w-0 flex-1">
            <CommitInput
              aria-label="Question wording"
              className="-mx-1.5 rounded-md px-0 transition-colors duration-150 hover:bg-accent/60 focus-within:bg-background [&_input]:px-1.5 [&_input]:font-semibold [&_input]:text-sm"
              onCommit={(title) => editQuestion(question.id, (current) => ({ ...current, title }))}
              placeholder="Ask a question, e.g. “What kind of shower would you like?”"
              unstyled
              value={question.title}
            />
            {open ? (
              // Open, the type becomes a control of its own (the answers below say the rest); closed, it leads the summary.
              <div className="mt-1 flex min-w-0">
                <ChoiceSelect<QuestionType>
                  aria-label="Question type"
                  className="w-auto min-w-0"
                  id={`${id}type`}
                  items={QUESTION_TYPE_ORDER.map((type) => ({
                    value: type,
                    label: QUESTION_TYPES[type].label,
                    icon: QUESTION_TYPES[type].icon,
                  }))}
                  onChange={requestType}
                  size="sm"
                  value={question.type}
                />
              </div>
            ) : (
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
                <TypeIcon aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="truncate">
                  {meta.label} · {questionSummary(question, service, (numeric) => numberSummary(numeric, service))}
                </span>
              </p>
            )}
          </div>
          <Tooltip>
            <TooltipTrigger
              render={
                <CollapsibleTrigger
                  render={
                    <Button
                      aria-label={open ? "Collapse question" : "Edit question"}
                      className="-me-1 mt-0.5"
                      size="icon-sm"
                      variant="ghost"
                    />
                  }
                />
              }
            >
              <ChevronDownIcon
                aria-hidden="true"
                className={cn("transition-transform duration-200 ease-(--ease-out-quint)", open && "rotate-180")}
              />
            </TooltipTrigger>
            <TooltipPopup>{open ? "Collapse" : "Edit question"}</TooltipPopup>
          </Tooltip>
        </div>

        <CollapsiblePanel>
          <div className="flex flex-col gap-4 border-t px-3 py-4 sm:px-4">
            <div className="flex min-w-0 flex-col gap-2">
              <FormField
                hint="How the answer is listed rather than asked: on the estimate, the review step and lead notes."
                label="Short label"
              >
                <CommitInput
                  onCommit={(text) => editQuestion(question.id, (current) => ({ ...current, summary: optionalText(text) }))}
                  placeholder={question.title || "e.g. Shower type"}
                  value={question.summary ?? ""}
                />
              </FormField>
              <LineExample line={example} />
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <FormField label="Subtitle" optional>
                <CommitInput
                  onCommit={(text) => editQuestion(question.id, (current) => ({ ...current, subtitle: optionalText(text) }))}
                  placeholder="e.g. Pick the system you have today."
                  value={question.subtitle ?? ""}
                />
              </FormField>
              <FormField hint="Shown as “Why we ask”." label="Help text" optional>
                <CommitInput
                  onCommit={(text) => editQuestion(question.id, (current) => ({ ...current, help: optionalText(text) }))}
                  placeholder="Why the answer changes the price"
                  value={question.help ?? ""}
                />
              </FormField>
            </div>

            {isChoice(question) ? (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <h4 className="font-medium text-[13px]">{question.type === "multi" ? "Add-ons" : "Options"}</h4>
                  {question.type === "single" && (
                    <span className="text-muted-foreground text-xs">Open an option to price it or branch</span>
                  )}
                </div>
                <OptionList question={question} />
                {question.type === "multi" && (
                  <FormField
                    className="max-w-56"
                    hint={(question.min ?? 0) === 0 ? "0 = optional, customers can skip it." : undefined}
                    label="Customers pick at least"
                  >
                    <QuantityInput
                      max={question.options.length}
                      min={0}
                      onChange={(min) =>
                        editQuestion(question.id, (current) => (current.type === "multi" ? { ...current, min } : current))
                      }
                      value={question.min ?? 0}
                    />
                  </FormField>
                )}
              </div>
            ) : (
              <NumberFields question={question} />
            )}
          </div>

          <div className="border-t px-3 py-3 sm:px-4">
            <div className="flex min-w-0 flex-wrap items-end gap-2">
              <FormField className="min-w-48 flex-1" htmlFor={`${id}next`} label="Next question">
                <ChoiceSelect
                  id={`${id}next`}
                  items={nextItems}
                  missingLabel="A question that no longer exists"
                  onChange={(next) => editQuestion(question.id, (current) => ({ ...current, next: next === END ? null : next }))}
                  value={question.next ? question.next : END}
                />
              </FormField>
              <div className="flex items-center gap-1">
                <IconAction icon={CopyIcon} label="Duplicate question" onClick={duplicate} />
                <IconAction
                  className="text-destructive-foreground"
                  icon={Trash2Icon}
                  label="Delete question"
                  onClick={() => setConfirmingDelete(true)}
                />
                <AddQuestionMenu label="Add below" onAdd={addBelow} />
              </div>
            </div>
          </div>
        </CollapsiblePanel>
      </Collapsible>

      <ConfirmDialog
        confirmLabel="Switch type"
        description={
          typePrompt?.type === "number"
            ? "Its options, their prices and any branches are removed. A number question asks for a quantity instead."
            : "Its unit, range and presets are removed. You start with two options to edit."
        }
        onConfirm={() => typePrompt && applyType(typePrompt.type)}
        // The type stays put while the dialog animates out, so its title never flickers.
        onOpenChange={(next) => !next && setTypePrompt((current) => current && { ...current, open: false })}
        open={typePrompt?.open ?? false}
        title={`Make ‘${label}’ a ${typePrompt ? QUESTION_TYPES[typePrompt.type].label.toLowerCase() : ""} question?`}
      />
      <ConfirmDialog
        confirmLabel="Delete question"
        description={deleteDescription}
        destructive
        onConfirm={() => editService((current) => removeQuestion(current, question.id))}
        onOpenChange={setConfirmingDelete}
        open={confirmingDelete}
        title={`Delete ‘${label}’?`}
      />
    </Card>
  );
}

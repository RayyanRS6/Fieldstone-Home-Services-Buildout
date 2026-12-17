import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDownIcon, CornerDownRightIcon, GripVerticalIcon, Trash2Icon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type ReactElement, useId } from "react";
import { FormField } from "@/components/shared/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsiblePanel } from "@/components/ui/collapsible";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { describeEffect } from "@/lib/calculator";
import { cn } from "@/lib/utils";
import type { CalcOption } from "@/types";
import { ChoiceSelect, type ChoiceGroup } from "./choice-select";
import { useServiceEditor } from "./editor-context";
import { CommitInput, optionalText } from "./fields";
import { defaultOptionLine, optionExample } from "./lib/examples";
import { stepName } from "./lib/flow";
import { type ChoiceQuestion, FLOW_END } from "./lib/ops";
import { LineExample } from "./parts";
import { PriceEffectEditor } from "./price-effect-editor";

const EASE_OUT_QUINT = "cubic-bezier(0.22, 1, 0.36, 1)";
/** "Then go to" value for "follow the question's next". */
const DEFAULT_ROUTE = "default";

export interface OptionRowProps {
  question: ChoiceQuestion;
  option: CalcOption;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (recipe: (option: CalcOption) => CalcOption) => void;
  onRemove: () => void;
  canRemove: boolean;
}

/** One answer: label, price and branch at a glance; description, tag, estimate wording and routing when opened. */
export function OptionRow({ question, option, open, onOpenChange, onEdit, onRemove, canRemove }: OptionRowProps): ReactElement {
  const { service, layout } = useServiceEditor();
  const reduceMotion = useReducedMotion();
  const id = useId();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: option.id,
    transition: reduceMotion ? null : { duration: 200, easing: EASE_OUT_QUINT },
  });
  const name = option.label.trim() || "this option";
  const priceText = option.price ? describeEffect(option.price, service) : "No change";
  const branchTarget = question.type === "single" && option.next ? option.next : undefined;
  const branchStep = branchTarget === FLOW_END ? "End" : branchTarget ? (layout.steps.get(branchTarget) ?? "?") : undefined;
  const nameOf = (questionId: string): string => {
    const target = service.questions.find((candidate) => candidate.id === questionId);
    return target ? stepName(target, layout.steps) : "a missing question";
  };

  const routeGroups: ChoiceGroup<string>[] = [
    {
      items: [
        {
          value: DEFAULT_ROUTE,
          label: `Default — ${question.next ? nameOf(question.next) : "end of flow"}`,
        },
      ],
    },
    {
      label: "Jump to",
      items: service.questions
        .filter((candidate) => candidate.id !== question.id)
        .map((candidate) => ({ value: candidate.id, label: stepName(candidate, layout.steps) })),
    },
    { items: [{ value: FLOW_END, label: "End of flow" }] },
  ];

  return (
    <li
      className={cn(
        "relative -mx-2 rounded-xl bg-card px-2",
        isDragging && "z-10 shadow-lg/10 ring-1 ring-border",
      )}
      data-option-id={option.id}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <Collapsible onOpenChange={onOpenChange} open={open}>
        <div className="flex min-w-0 items-center gap-1.5 py-1.5">
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  aria-label={`Reorder ${name}`}
                  className="relative flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
                  ref={setActivatorNodeRef}
                  type="button"
                  {...attributes}
                  {...listeners}
                />
              }
            >
              <GripVerticalIcon aria-hidden="true" className="size-4" />
            </TooltipTrigger>
            <TooltipPopup>Drag to reorder</TooltipPopup>
          </Tooltip>

          <CommitInput
            aria-label="Option label"
            className="min-w-0 flex-1"
            onCommit={(label) => onEdit((current) => ({ ...current, label }))}
            placeholder="Option label"
            value={option.label}
          />

          <button
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Edit"} price and details of ${name} (${priceText}${branchStep ? `, then ${branchTarget === FLOW_END ? "end of flow" : `question ${branchStep}`}` : ""})`}
            className="relative flex shrink-0 items-center gap-1 rounded-md px-1 py-1 outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0"
            onClick={() => onOpenChange(!open)}
            type="button"
          >
            <Badge className={cn("nums", !option.price && "text-muted-foreground")} variant="outline">
              {priceText}
            </Badge>
            {branchStep && (
              <Badge className="nums gap-0.5" variant="secondary">
                <CornerDownRightIcon aria-hidden="true" />
                {branchStep}
              </Badge>
            )}
            <ChevronDownIcon
              aria-hidden="true"
              className={cn(
                "size-4 text-muted-foreground transition-transform duration-200 ease-(--ease-out-quint)",
                open && "rotate-180",
              )}
            />
          </button>
        </div>

        <CollapsiblePanel>
          {/* The details sit under the label, indented past the grip. */}
          <div className="@container/option flex flex-col gap-3 pb-3 ps-7.5">
            <FormField label="Description" optional>
              <CommitInput
                onCommit={(text) => onEdit((current) => ({ ...current, description: optionalText(text) }))}
                placeholder="One line that helps customers choose"
                value={option.description ?? ""}
              />
            </FormField>
            <div className="grid min-w-0 grid-cols-1 gap-3 @[24rem]/option:grid-cols-2">
              <FormField label="Badge" optional>
                <CommitInput
                  onCommit={(text) => onEdit((current) => ({ ...current, badge: optionalText(text) }))}
                  placeholder="e.g. Most popular"
                  value={option.badge ?? ""}
                />
              </FormField>
              <FormField hint="Replaces the default wording on the estimate." label="Estimate line label" optional>
                <CommitInput
                  onCommit={(text) => onEdit((current) => ({ ...current, lineLabel: optionalText(text) }))}
                  placeholder={defaultOptionLine(question, option)}
                  value={option.lineLabel ?? ""}
                />
              </FormField>
            </div>

            <PriceEffectEditor
              onChange={(price) => onEdit((current) => ({ ...current, price }))}
              service={service}
              value={option.price}
            />

            {question.type === "single" && (
              <FormField
                hint={option.next ? "Answering this skips the question’s default next." : undefined}
                htmlFor={`${id}route`}
                label="Then go to"
              >
                <ChoiceSelect
                  id={`${id}route`}
                  items={routeGroups}
                  missingLabel="A question that no longer exists"
                  onChange={(next) => onEdit((current) => ({ ...current, next: next === DEFAULT_ROUTE ? undefined : next }))}
                  value={option.next ?? DEFAULT_ROUTE}
                />
              </FormField>
            )}

            <LineExample line={optionExample(service, question, option)} />

            <div className="flex justify-end">
              <Button
                className="-me-2 text-destructive-foreground"
                disabled={!canRemove}
                onClick={onRemove}
                size="sm"
                variant="ghost"
              >
                <Trash2Icon aria-hidden="true" />
                Remove option
              </Button>
            </div>
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </li>
  );
}

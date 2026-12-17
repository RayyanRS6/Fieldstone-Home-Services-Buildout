import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  type Modifier,
  PointerSensor,
  type ScreenReaderInstructions,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { PlusIcon } from "lucide-react";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { CalcOption } from "@/types";
import { useServiceEditor } from "./editor-context";
import { addOption, type ChoiceQuestion, mapOption, moveOption, removeOption } from "./lib/ops";
import { OptionRow } from "./option-row";

/** Rows only ever move up and down. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

const INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "To reorder an option, press Space or Enter to pick it up, use the up and down arrow keys to move it, then press Space or Enter to drop it, or Escape to cancel.",
};

/** The answers of a choice question: sortable rows, one opened at a time, and "Add option". */
export function OptionList({ question }: { question: ChoiceQuestion }): ReactElement {
  const { editQuestion } = useServiceEditor();
  const [openId, setOpenId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = useMemo(() => question.options.map((option) => option.id), [question.options]);

  const announcements = useMemo((): Announcements => {
    const name = (id: UniqueIdentifier): string =>
      question.options.find((option) => option.id === id)?.label.trim() || "Option";
    const position = (id: UniqueIdentifier | undefined): string =>
      id === undefined ? "" : `position ${ids.indexOf(String(id)) + 1} of ${ids.length}`;
    return {
      onDragStart: ({ active }) => `Picked up ${name(active.id)}, ${position(active.id)}.`,
      onDragOver: ({ active, over }) => (over ? `${name(active.id)} moved to ${position(over.id)}.` : undefined),
      onDragEnd: ({ active, over }) => (over ? `${name(active.id)} dropped at ${position(over.id)}.` : `${name(active.id)} dropped.`),
      onDragCancel: ({ active }) => `Reordering cancelled. ${name(active.id)} is back where it was.`,
    };
  }, [question.options, ids]);

  // A new option opens with its label selected, ready to be renamed.
  useEffect(() => {
    if (!focusId) return;
    const input = document.querySelector<HTMLInputElement>(`[data-option-id="${focusId}"] input`);
    input?.focus();
    input?.select();
    setFocusId(null);
  }, [focusId]);

  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    if (over && active.id !== over.id) {
      editQuestion(question.id, (current) => moveOption(current, String(active.id), String(over.id)));
    }
  };

  const edit = (optionId: string) => (recipe: (option: CalcOption) => CalcOption) =>
    editQuestion(question.id, (current) => mapOption(current, optionId, recipe));

  return (
    <div className="flex flex-col gap-1">
      <DndContext
        accessibility={{ announcements, screenReaderInstructions: INSTRUCTIONS }}
        collisionDetection={closestCenter}
        modifiers={[verticalOnly]}
        onDragEnd={onDragEnd}
        sensors={sensors}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul aria-label="Options" className="flex flex-col">
            {question.options.map((option) => (
              <OptionRow
                canRemove={question.options.length > 1}
                key={option.id}
                onEdit={edit(option.id)}
                onOpenChange={(open) => setOpenId(open ? option.id : null)}
                onRemove={() => editQuestion(question.id, (current) => removeOption(current, option.id))}
                open={openId === option.id}
                option={option}
                question={question}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <Button
        className="w-fit text-muted-foreground hover:text-foreground"
        onClick={() => {
          let created: string | undefined;
          editQuestion(question.id, (current) => {
            const result = addOption(current);
            created = result.optionId;
            return result.question;
          });
          if (created) {
            setOpenId(created);
            setFocusId(created);
          }
        }}
        size="sm"
        variant="ghost"
      >
        <PlusIcon aria-hidden="true" />
        Add {question.type === "multi" ? "add-on" : "option"}
      </Button>
    </div>
  );
}

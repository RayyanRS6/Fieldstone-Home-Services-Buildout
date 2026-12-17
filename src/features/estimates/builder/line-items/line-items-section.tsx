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
import { BookOpenIcon, ListPlusIcon, PlusIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { LINE_ITEM_KIND } from "@/data/labels";
import { money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { EstimateLineItem, LineItemKind } from "@/types";
import { customLine, groupByKind, type KindGroup, KIND_ORDER, lineFromPriceBook } from "../../lib/lines";
import type { EstimateDraft } from "../draft";
import { StepTitle } from "../step-title";
import type { LineOps } from "../use-estimate-draft";
import { LineRow } from "./line-row";
import { PriceBookSheet } from "./price-book-sheet";

/** Rows only ever move up and down. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

const INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "To reorder a line, press Space or Enter to pick it up, use the up and down arrow keys to move it within its group, then press Space or Enter to drop it, or Escape to cancel.",
};

function SortableGroup({
  group,
  ops,
  invalid,
  focusId,
}: {
  group: KindGroup;
  ops: LineOps;
  invalid: ReadonlySet<string>;
  focusId: string | undefined;
}): ReactElement {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = useMemo(() => group.lines.map((line) => line.id), [group.lines]);

  const announcements = useMemo((): Announcements => {
    const name = (id: UniqueIdentifier): string => group.lines.find((line) => line.id === id)?.name.trim() || "Line";
    const position = (id: UniqueIdentifier | undefined): string =>
      id === undefined ? "" : `position ${ids.indexOf(String(id)) + 1} of ${ids.length}`;
    return {
      onDragStart: ({ active }) => `Picked up ${name(active.id)}, ${position(active.id)} in ${group.label}.`,
      onDragOver: ({ active, over }) => (over ? `${name(active.id)} moved to ${position(over.id)}.` : undefined),
      onDragEnd: ({ active, over }) => (over ? `${name(active.id)} dropped at ${position(over.id)}.` : `${name(active.id)} dropped.`),
      onDragCancel: ({ active }) => `Reordering cancelled. ${name(active.id)} is back where it was.`,
    };
  }, [group.lines, group.label, ids]);

  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    if (over && active.id !== over.id) ops.move(String(active.id), String(over.id));
  };

  return (
    <section aria-label={group.label} className="flex flex-col">
      <div className="flex items-baseline justify-between gap-3 border-b pb-2">
        <h3 className="font-medium text-[13px]">
          {group.label}
          <span className="ms-1.5 font-normal text-muted-foreground">{group.lines.length}</span>
        </h3>
        <span className="nums text-muted-foreground text-xs">{money(group.subtotal, { cents: !Number.isInteger(group.subtotal) })}</span>
      </div>
      <DndContext
        accessibility={{ announcements, screenReaderInstructions: INSTRUCTIONS }}
        collisionDetection={closestCenter}
        modifiers={[verticalOnly]}
        onDragEnd={onDragEnd}
        sensors={sensors}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col divide-y divide-border/70">
            {group.lines.map((line) => (
              <LineRow
                autoFocus={line.id === focusId}
                invalid={invalid.has(line.id)}
                key={line.id}
                line={line}
                onEdit={(changes) => ops.edit(line.id, changes)}
                onRemove={() => ops.remove(line.id)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}

export interface LineItemsSectionProps {
  draft: EstimateDraft;
  ops: LineOps;
  /** After a save attempt: the section's message and the lines missing a name. */
  error?: string;
  invalid: ReadonlySet<string>;
}

export function LineItemsSection({ draft, ops, error, invalid }: LineItemsSectionProps): ReactElement {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [focusId, setFocusId] = useState<string>();
  const groups = useMemo(() => groupByKind(draft.lineItems), [draft.lineItems]);
  const usedNames = useMemo(() => new Set(draft.lineItems.map((line) => line.name)), [draft.lineItems]);
  const count = draft.lineItems.length;

  const addCustom = (kind: LineItemKind): void => {
    const line: EstimateLineItem = customLine(kind);
    ops.add([line]);
    setFocusId(line.id);
  };

  return (
    <SectionCard
      contentClassName="@container flex flex-col gap-6"
      description={
        count > 0
          ? `${plural(count, "line")} · drag the handle to reorder within a group`
          : "Labor, materials, equipment and fees — from your price book or written by hand."
      }
      title={
        <StepTitle done={draft.lineItems.some((line) => !line.optional) && invalid.size === 0} step={3}>
          Line items
        </StepTitle>
      }
    >
      {error && groups.length > 0 && (
        <p
          className="-mt-2 rounded-lg bg-destructive/8 px-3 py-2 text-destructive-foreground text-sm dark:bg-destructive/16"
          role="alert"
        >
          {error}
        </p>
      )}
      {groups.length > 0 ? (
        groups.map((group) => (
          <SortableGroup focusId={focusId} group={group} invalid={invalid} key={group.kind} ops={ops} />
        ))
      ) : (
        <EmptyState
          className={cn("rounded-xl border border-dashed", error && "border-destructive/40")}
          compact
          description={
            draft.moduleId
              ? "Apply a template above, add items from your price book, or write a custom line."
              : "Choose a trade above to open its price book."
          }
          icon={ListPlusIcon}
          title="No line items yet"
        />
      )}
      {error && groups.length === 0 && (
        <p className="-mt-3 text-destructive-foreground text-sm" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button data-add-lines="" disabled={!draft.moduleId} onClick={() => setSheetOpen(true)} variant="outline">
          <BookOpenIcon aria-hidden="true" />
          Add from price book
        </Button>
        <Menu>
          <MenuTrigger
            render={
              <Button variant="outline">
                <PlusIcon aria-hidden="true" />
                Custom line
              </Button>
            }
          />
          <MenuPopup align="start" className={cn("w-48", MENU_POPUP)}>
            <MenuGroup>
              <MenuGroupLabel>Add a line for</MenuGroupLabel>
              {KIND_ORDER.map((kind) => (
                <MenuItem key={kind} onClick={() => addCustom(kind)}>
                  {LINE_ITEM_KIND[kind]}
                </MenuItem>
              ))}
            </MenuGroup>
          </MenuPopup>
        </Menu>
      </div>
      <PriceBookSheet
        moduleId={draft.moduleId}
        onAdd={(items) => ops.add(items.map(lineFromPriceBook))}
        onOpenChange={setSheetOpen}
        open={sheetOpen}
        usedNames={usedNames}
      />
    </SectionCard>
  );
}

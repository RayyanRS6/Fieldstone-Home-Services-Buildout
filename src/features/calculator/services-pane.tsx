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
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon, PlusIcon, StarIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type ReactElement, useMemo } from "react";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalcService } from "@/types";
import type { FlowIssue } from "./lib/health";

const EASE_OUT_QUINT = "cubic-bezier(0.22, 1, 0.36, 1)";
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });
const INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "To reorder a service, press Space or Enter to pick it up, use the up and down arrow keys to move it, then press Space or Enter to drop it, or Escape to cancel.",
};

interface ServiceRowProps {
  service: CalcService;
  selected: boolean;
  issues: number;
  onSelect: () => void;
  onTogglePopular: () => void;
}

function ServiceRow({ service, selected, issues, onSelect, onTogglePopular }: ServiceRowProps): ReactElement {
  const reduceMotion = useReducedMotion();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: service.id,
    transition: reduceMotion ? null : { duration: 200, easing: EASE_OUT_QUINT },
  });
  const Icon = service.icon;
  const name = service.name.trim() || "Untitled service";

  return (
    <li
      className={cn(
        "relative flex min-w-0 items-center gap-1 rounded-xl bg-card px-1 transition-colors duration-150",
        selected ? "bg-accent" : "hover:bg-accent/50",
        isDragging && "z-10 shadow-lg/10 ring-1 ring-border",
        // The selected row carries the brand accent as a thin bar.
        selected && "before:absolute before:inset-y-2.5 before:-start-px before:w-0.5 before:rounded-full before:bg-brand",
      )}
      data-service-id={service.id}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              aria-label={`Reorder ${name}`}
              className="relative flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground/72 outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
              ref={setActivatorNodeRef}
              type="button"
              {...attributes}
              {...listeners}
            />
          }
        >
          <GripVerticalIcon aria-hidden="true" className="size-3.5" />
        </TooltipTrigger>
        <TooltipPopup>Drag to reorder</TooltipPopup>
      </Tooltip>

      <button
        aria-current={selected ? "true" : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onSelect}
        type="button"
      >
        <span
          aria-hidden="true"
          className={cn(
            "relative flex size-7 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors",
            selected && "text-foreground",
          )}
        >
          <Icon className="size-3.5" />
          {/* Something in its flow needs a look: the flow check of that service says what. */}
          {issues > 0 && <span className="absolute -end-1 -top-1 size-2.5 rounded-full bg-warning ring-2 ring-card" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-medium text-[13px] leading-[1.125rem]">{name}</span>
          <span className="nums block truncate text-muted-foreground text-xs leading-4">
            {money(service.basePrice)} · {plural(service.questions.length, "question")}
            {issues > 0 && <span className="sr-only">, {plural(issues, "thing")} to check in its flow</span>}
          </span>
        </span>
      </button>

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label={service.popular ? `${name} is marked most popular` : `Mark ${name} as most popular`}
              aria-pressed={service.popular ?? false}
              className="shrink-0"
              onClick={onTogglePopular}
              size="icon-sm"
              variant="ghost"
            />
          }
        >
          <StarIcon
            aria-hidden="true"
            className={cn(
              "transition-colors duration-150",
              service.popular ? "fill-brand text-brand opacity-100" : "text-muted-foreground/72",
            )}
          />
        </TooltipTrigger>
        <TooltipPopup>{service.popular ? "Most popular — click to remove" : "Mark as most popular"}</TooltipPopup>
      </Tooltip>
    </li>
  );
}

export interface ServicesPaneProps {
  services: readonly CalcService[];
  selectedId: string | undefined;
  issues: ReadonlyMap<string, readonly FlowIssue[]>;
  onSelect: (serviceId: string) => void;
  onAdd: () => void;
  onReorder: (activeId: string, overId: string) => void;
  onTogglePopular: (serviceId: string) => void;
  className?: string;
}

/** The industry's services: pick one to edit, star the popular ones, drag to set the order customers see. */
export function ServicesPane({
  services,
  selectedId,
  issues,
  onSelect,
  onAdd,
  onReorder,
  onTogglePopular,
  className,
}: ServicesPaneProps): ReactElement {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = useMemo(() => services.map((service) => service.id), [services]);
  const announcements = useMemo((): Announcements => {
    const name = (id: UniqueIdentifier): string => services.find((service) => service.id === id)?.name.trim() || "Service";
    const position = (id: UniqueIdentifier | undefined): string =>
      id === undefined ? "" : `position ${ids.indexOf(String(id)) + 1} of ${ids.length}`;
    return {
      onDragStart: ({ active }) => `Picked up ${name(active.id)}, ${position(active.id)}.`,
      onDragOver: ({ active, over }) => (over ? `${name(active.id)} moved to ${position(over.id)}.` : undefined),
      onDragEnd: ({ active, over }) => (over ? `${name(active.id)} dropped at ${position(over.id)}.` : `${name(active.id)} dropped.`),
      onDragCancel: ({ active }) => `Reordering cancelled. ${name(active.id)} is back where it was.`,
    };
  }, [services, ids]);

  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    if (over && active.id !== over.id) onReorder(String(active.id), String(over.id));
  };

  return (
    <SectionCard
      action={
        <Button aria-label="Add service" className="-me-2" onClick={onAdd} size="sm" variant="ghost">
          <PlusIcon aria-hidden="true" />
          Add
        </Button>
      }
      className={className}
      contentClassName="p-2 sm:p-2"
      description="Drag to set the order"
      title="Services"
    >
      <DndContext
        accessibility={{ announcements, screenReaderInstructions: INSTRUCTIONS }}
        collisionDetection={closestCenter}
        modifiers={[verticalOnly]}
        onDragEnd={onDragEnd}
        sensors={sensors}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul aria-label="Services" className="flex flex-col gap-0.5">
            {services.map((service) => (
              <ServiceRow
                issues={issues.get(service.id)?.length ?? 0}
                key={service.id}
                onSelect={() => onSelect(service.id)}
                onTogglePopular={() => onTogglePopular(service.id)}
                selected={service.id === selectedId}
                service={service}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </SectionCard>
  );
}

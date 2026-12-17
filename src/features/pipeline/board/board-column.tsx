import { ChevronsLeftIcon, ChevronsRightIcon, PlusIcon } from "lucide-react";
import { type CSSProperties, memo, type ReactElement, useCallback, useId, useMemo, useSyncExternalStore } from "react";
import { BOARD_COLUMN, BOARD_HIGHLIGHT, BOARD_SLOT } from "@/components/shared/board-styles";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { moneyCompact, number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Lead, LeadStageId, PipelineStage, TeamMember } from "@/types";
import type { BoardDragEngine } from "./drag-engine";
import { DraggableLeadCard } from "./lead-card";

/** What every card in a column needs besides its lead. One object, memoised by the board. */
export interface CardContext {
  customerName: (customerId: string) => string;
  member: (memberId: string | undefined) => TeamMember | undefined;
  showModule: boolean;
  now: number;
}

const EMPTY_COPY: Record<LeadStageId, string> = {
  new: "No new leads waiting",
  contacted: "Nobody waiting on a call",
  visit_scheduled: "No site visits booked",
  estimate_sent: "No estimates out",
  negotiation: "Nothing in negotiation",
  won: "No wins yet",
  lost: "Nothing lost",
};

/** The dashed slot; the drag engine sizes, places and shows it. Under the cards, which glide over it. */
const GHOST = cn("pointer-events-none absolute inset-x-2 top-0 opacity-0", BOARD_SLOT);

export interface BoardColumnProps {
  stage: PipelineStage;
  /** The column's leads in board order (the same array while they are unchanged). */
  leads: readonly Lead[];
  cards: CardContext;
  /** The drag engine: the column reads from it whether a card is in the air, and over it. */
  engine: BoardDragEngine;
  /** Search or filters hide some leads. */
  filtered: boolean;
  /** Width of the column (and of its content while a collapsible column animates). */
  widthClassName: string;
  /** "+" in the header and in the empty state. */
  onAdd?: () => void;
  /** Lost on desktop: a slim strip that opens while a card hovers it, or when clicked. */
  collapse?: { expanded: boolean; onToggle: () => void };
  className?: string;
  style?: CSSProperties;
}

const NEVER = (): boolean => false;

/** Whether the dragged card is over this column — only what calls it re-renders when that changes. */
function useIsOver(engine: BoardDragEngine, stageId: LeadStageId, enabled = true): boolean {
  const isOver = useCallback(() => engine.overStage() === stageId, [engine, stageId]);
  return useSyncExternalStore(engine.subscribe, enabled ? isOver : NEVER);
}

/** Whether a card is in the air (the engine has a column under it from pick-up to drop). */
function useDragging(engine: BoardDragEngine): boolean {
  const dragging = useCallback(() => engine.overStage() !== null, [engine]);
  return useSyncExternalStore(engine.subscribe, dragging);
}

/** The column's highlight while a card is over it; it re-renders alone, the column and its cards do not. */
function ColumnHighlight({ engine, stageId }: { engine: BoardDragEngine; stageId: LeadStageId }): ReactElement {
  const on = useIsOver(engine, stageId) && engine.sourceStage() !== stageId;
  return <span aria-hidden="true" className={BOARD_HIGHLIGHT} data-on={on || undefined} data-testid="column-highlight" />;
}

/** An empty column: what belongs here, or — while a card is in the air — where it can go. */
function ColumnHint({
  stage,
  engine,
  filtered,
  onAdd,
}: Pick<BoardColumnProps, "stage" | "engine" | "filtered" | "onAdd">): ReactElement {
  const dragging = useDragging(engine);
  const isOver = useIsOver(engine, stage.id, dragging);
  const title = dragging
    ? isOver
      ? "Release to move here"
      : "Drop a lead here"
    : filtered
      ? "No matching leads"
      : EMPTY_COPY[stage.id];
  return (
    <div
      className={cn(
        "flex min-h-32 flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center transition-[border-color,background-color,color] duration-200 ease-(--ease-out-quint)",
        isOver && dragging ? "border-brand/50 bg-card/60 text-brand-text" : "text-muted-foreground",
      )}
      data-testid="column-hint"
    >
      <p className="font-medium text-xs">{title}</p>
      {!dragging && !filtered && <p className="text-pretty text-xs opacity-80">{stage.description}</p>}
      {onAdd && !dragging && !filtered && (
        <Button className="mt-2" onClick={onAdd} size="xs" variant="outline">
          <PlusIcon aria-hidden="true" />
          Add lead
        </Button>
      )}
    </div>
  );
}

function ColumnHeader({
  stage,
  headingId,
  count,
  value,
  onAdd,
  collapse,
}: {
  stage: PipelineStage;
  headingId: string;
  count: number;
  value: number;
  onAdd?: () => void;
  collapse?: BoardColumnProps["collapse"];
}): ReactElement {
  return (
    <header className="flex h-11 shrink-0 items-center gap-2 ps-3.5 pe-2">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", stage.dot)} />
      <h2 className="min-w-0 truncate font-semibold text-[13px]" id={headingId}>
        {stage.name}
      </h2>
      <span
        aria-label={plural(count, "lead")}
        className="nums shrink-0 text-xs text-muted-foreground"
      >
        {number(count)}
      </span>
      <span className="nums ms-auto shrink-0 text-muted-foreground text-xs" title="Total value">
        {moneyCompact(value)}
      </span>
      {onAdd && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label={`Add a lead to ${stage.name}`}
                className="-me-0.5 text-muted-foreground hover:text-foreground"
                data-testid="column-add"
                onClick={onAdd}
                size="icon-xs"
                variant="ghost"
              />
            }
          >
            <PlusIcon />
          </TooltipTrigger>
          <TooltipPopup>New lead</TooltipPopup>
        </Tooltip>
      )}
      {collapse && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-expanded
                aria-label={`Fold ${stage.name}`}
                className="-me-0.5 text-muted-foreground hover:text-foreground"
                onClick={collapse.onToggle}
                size="icon-xs"
                variant="ghost"
              />
            }
          >
            <ChevronsRightIcon />
          </TooltipTrigger>
          <TooltipPopup>Fold {stage.name.toLowerCase()}</TooltipPopup>
        </Tooltip>
      )}
    </header>
  );
}

/** The folded Lost strip: dot, a vertical label and the count. Click to open it. */
function CollapsedStrip({
  stage,
  count,
  onToggle,
}: {
  stage: PipelineStage;
  count: number;
  onToggle: () => void;
}): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            aria-expanded={false}
            aria-label={`Show ${stage.name.toLowerCase()} leads (${count})`}
            className="flex h-full w-full cursor-pointer flex-col items-center gap-3 rounded-2xl py-3.5 text-muted-foreground outline-none transition-colors duration-150 hover:bg-accent/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            data-testid="lost-strip"
            onClick={onToggle}
            type="button"
          />
        }
      >
        <ChevronsLeftIcon aria-hidden="true" className="size-4 opacity-72" />
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", stage.dot)} />
        <span className="font-semibold text-foreground text-sm [writing-mode:vertical-rl]">{stage.name}</span>
        <span className="nums font-medium text-xs">{number(count)}</span>
      </TooltipTrigger>
      <TooltipPopup side="left">Show {stage.name.toLowerCase()} leads</TooltipPopup>
    </Tooltip>
  );
}

/**
 * One stage of the board: a vertically scrolling list of cards (soft fade at
 * the clipped edges), the dashed slot a dragged card is headed for, and a
 * designed empty / drop hint. It reads nothing from dnd-kit: a drag re-renders
 * it only when a card lands in it or leaves it (its highlight and empty hint
 * follow the drag engine on their own).
 */
export const BoardColumn = memo(function BoardColumn({
  stage,
  leads,
  cards,
  engine,
  filtered,
  widthClassName,
  onAdd,
  collapse,
  className,
  style,
}: BoardColumnProps): ReactElement {
  const headingId = useId();
  // Only a folded column (Lost) re-renders when a card comes over it: it unfolds.
  const isOver = useIsOver(engine, stage.id, collapse !== undefined);
  const value = useMemo(() => leads.reduce((sum, lead) => sum + lead.value, 0), [leads]);
  const collapsed = collapse !== undefined && !collapse.expanded && !isOver;
  const { customerName, member, showModule, now } = cards;

  return (
    <section
      aria-labelledby={collapsed ? undefined : headingId}
      aria-label={collapsed ? stage.name : undefined}
      className={cn(
        // A quieter surface than the cards in both themes, so cards always read as lifted.
        BOARD_COLUMN,
        "h-full min-h-0",
        collapse && "overflow-hidden transition-[width] duration-200 ease-(--ease-out-quint) motion-reduce:transition-none",
        collapsed ? "w-12" : widthClassName,
        className,
      )}
      data-board-column={stage.id}
      data-stage={stage.id}
      data-testid="board-column"
      // Lost unfolds at the board's right edge: once it has grown, bring all of it into view (also mid-drag).
      onTransitionEnd={(event) => {
        if (event.propertyName !== "width" || event.target !== event.currentTarget || collapsed) return;
        event.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
        if (engine.overStage() !== null) engine.remeasure(stage.id);
      }}
      style={style}
    >
      <ColumnHighlight engine={engine} stageId={stage.id} />
      {collapsed ? (
        <CollapsedStrip count={leads.length} onToggle={collapse.onToggle} stage={stage} />
      ) : (
        // A fixed inner width keeps the cards still while a folding column animates its own width.
        <div className={cn("flex h-full min-h-0 flex-col", collapse ? widthClassName : "w-full")}>
          <ColumnHeader
            collapse={collapse}
            count={leads.length}
            headingId={headingId}
            onAdd={onAdd}
            stage={stage}
            value={value}
          />
          <ScrollArea className="min-h-0 flex-1" scrollFade>
            <div className="relative flex flex-col gap-2 px-2 pt-0.5 pb-2" data-board-list role="list">
              <div aria-hidden="true" className={GHOST} data-board-ghost />
              {leads.map((lead) => (
                <DraggableLeadCard
                  customerName={customerName(lead.customerId)}
                  key={lead.id}
                  lead={lead}
                  now={now}
                  owner={member(lead.ownerId)}
                  showModule={showModule}
                />
              ))}
              {leads.length === 0 && (
                <ColumnHint engine={engine} filtered={filtered} onAdd={onAdd} stage={stage} />
              )}
            </div>
          </ScrollArea>
        </div>
      )}
    </section>
  );
});

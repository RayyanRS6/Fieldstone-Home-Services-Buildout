import { DndContext, DragOverlay } from "@dnd-kit/core";
import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useNow } from "@/components/shell/sync-clock";
import { OPEN_STAGE_IDS, PIPELINE_STAGES } from "@/data/pipeline";
import { useIsMobile, useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import type { Lead, LeadStageId } from "@/types";
import type { StageColumns } from "../lib/selectors";
import type { PipelineData } from "../lib/use-pipeline-data";
import { usePipelineCommands } from "../pipeline-commands";
import { BoardColumn, type CardContext } from "./board-column";
import { CardGrabContext } from "./card-grab";
import { LeadCardOverlay } from "./lead-card";
import { StageChips } from "./stage-chips";
import { DragProxy, useBoardDnd } from "./use-board-dnd";

const OPEN_STAGES = PIPELINE_STAGES.filter((stage) => OPEN_STAGE_IDS.includes(stage.id));

const DESKTOP_COLUMN = "w-[15.75rem]";
const PHONE_COLUMN = "w-[84vw] max-w-[20rem]";

/** Entrance stagger per column (stable objects, so memoised columns stay memoised). */
const STAGGER = PIPELINE_STAGES.map((_, index) => ({ "--i": index }) as CSSProperties);

type StageLeads = Record<LeadStageId, readonly Lead[]>;

/** Two copies of a lead that differ at most in `order` — the board shows position by place, not by that number. */
function sameButOrder(a: Lead, b: Lead): boolean {
  if (a === b) return true;
  for (const key in b) {
    if (key !== "order" && a[key as keyof Lead] !== b[key as keyof Lead]) return false;
  }
  return Object.keys(a).length === Object.keys(b).length;
}

/**
 * The leads of each column, in board order. A lead keeps its previous object when only its `order` was
 * renumbered (a drop renumbers every card below it), and a column keeps its array while its leads are the
 * same objects in the same order — so a committed move re-renders the moved card and the two columns.
 */
function useStageLeads(columns: StageColumns, leadById: ReadonlyMap<string, Lead>): StageLeads {
  const previous = useRef<{ stages: StageLeads; byId: Map<string, Lead> } | null>(null);
  return useMemo(() => {
    const stages = {} as StageLeads;
    const byId = new Map<string, Lead>();
    for (const stage of PIPELINE_STAGES) {
      const leads: Lead[] = [];
      for (const id of columns[stage.id]) {
        const lead = leadById.get(id);
        if (!lead) continue;
        const before = previous.current?.byId.get(id);
        const shown = before && sameButOrder(before, lead) ? before : lead;
        byId.set(id, shown);
        leads.push(shown);
      }
      const before = previous.current?.stages[stage.id];
      stages[stage.id] =
        before && before.length === leads.length && before.every((lead, i) => lead === leads[i]) ? before : leads;
    }
    previous.current = { stages, byId };
    return stages;
  }, [columns, leadById]);
}

/**
 * The board's scroller. It is not a dnd-kit drop target (the drag engine works out the column and the slot)
 * and it sits outside <DndContext>: dnd-kit's context changes at pick-up and at the drop, and React walks
 * every component under a changed provider looking for readers — with the board underneath, that walk went
 * through every card, twice per drag.
 */
function BoardSurface({
  scroller,
  dragging,
  className,
  children,
}: {
  scroller: RefObject<HTMLDivElement | null>;
  dragging: boolean;
  className: string;
  children: ReactNode;
}): ReactElement {
  return (
    <div className={className} data-dragging={dragging || undefined} data-testid="pipeline-board" ref={scroller}>
      {children}
    </div>
  );
}

export interface PipelineBoardProps {
  data: PipelineData;
  hideClosed: boolean;
  filtered: boolean;
  showModule: boolean;
  onAddLead: (stage: LeadStageId) => void;
}

/**
 * The kanban: one column per stage, Lost folded into a slim strip at the far
 * right. Desktop scrolls sideways; phones snap one column at a time under a
 * row of stage chips.
 */
export function PipelineBoard({ data, hideClosed, filtered, showModule, onAddLead }: PipelineBoardProps): ReactElement {
  const commands = usePipelineCommands();
  const isMobile = useIsMobile();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const now = useNow(60_000);
  const [lostOpen, setLostOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const [activeColumn, setActiveColumn] = useState(0);

  const { leadById, customerName, member } = data;
  const describe = useCallback(
    (leadId: string) => {
      const lead = leadById.get(leadId);
      return lead ? `${customerName(lead.customerId)}’s lead` : "the lead";
    },
    [leadById, customerName],
  );

  const dnd = useBoardDnd({
    board: scroller,
    columns: data.columns,
    fullColumns: data.fullColumns,
    onMove: commands.moveLead,
    onDropOnLost: (leadId, index, settle) => commands.markLost({ leadId, index, onSettled: settle }),
    describe,
    // The overlay eases into the card's slot while its tilt and shadow settle; under reduced motion it just lands.
    animateDrop: !reducedMotion,
  });

  const stages = hideClosed ? OPEN_STAGES : PIPELINE_STAGES;
  const stageLeads = useStageLeads(dnd.columns, leadById);
  const cards = useMemo<CardContext>(
    () => ({ customerName, member, showModule, now }),
    [customerName, member, showModule, now],
  );

  const counts = useMemo(
    () => Object.fromEntries(stages.map((stage) => [stage.id, stageLeads[stage.id].length])),
    [stages, stageLeads],
  );

  // Phones: follow which column is in view, for the stage chips.
  useEffect(() => {
    const node = scroller.current;
    if (!node || !isMobile) return;
    let frame = 0;
    const onScroll = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const first = node.querySelector<HTMLElement>("[data-testid=board-column]");
        if (!first) return;
        const step = first.offsetWidth + 12;
        setActiveColumn(Math.max(0, Math.min(stages.length - 1, Math.round(node.scrollLeft / step))));
      });
    };
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      node.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [isMobile, stages.length]);

  const scrollToColumn = (index: number): void => {
    const column = scroller.current?.querySelectorAll<HTMLElement>("[data-testid=board-column]")[index];
    column?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest", inline: "start" });
  };

  const activeLead = dnd.activeId ? leadById.get(dnd.activeId) : undefined;
  // Lost also unfolds by itself while a card hovers it (the column reads that from the drag engine).
  const lostExpanded = lostOpen || dnd.holdingLost;
  const toggleLost = useCallback(() => setLostOpen((open) => !open), []);
  const lostCollapse = useMemo(() => ({ expanded: lostExpanded, onToggle: toggleLost }), [lostExpanded, toggleLost]);
  const addToNew = useCallback(() => onAddLead("new"), [onAddLead]);

  return (
    <>
      {/* dnd-kit's own world: the stand-in draggable and the lifted overlay — nothing of the board. */}
      <DndContext {...dnd.contextProps}>
        <DragProxy proxy={dnd.proxy} />
        {createPortal(
          // Only the overlay is promoted to its own layer, and only while it exists (a card in the air). It
          // carries the grabbing hand (always under the pointer, which it follows in the same event).
          <DragOverlay className="cursor-grabbing will-change-transform" dropAnimation={dnd.dropAnimation} zIndex={60}>
            {activeLead ? (
              <LeadCardOverlay
                customerName={customerName(activeLead.customerId)}
                lead={activeLead}
                now={now}
                owner={member(activeLead.ownerId)}
                showModule={showModule}
              />
            ) : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      {isMobile && (
        <StageChips active={activeColumn} counts={counts} onSelect={scrollToColumn} stages={stages} />
      )}
      <CardGrabContext value={dnd.cardGrab}>
        <BoardSurface
          className={cn(
            // Bleeds to the panel's edges so columns scroll under the gutters, not inside them. Positioned, so
            // nothing absolutely placed inside can escape the sideways scroll and widen the page.
            "relative -mx-4 flex min-h-0 flex-1 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8",
            isMobile && "scroll-px-4 snap-x snap-mandatory",
            dnd.dragging && "snap-none",
          )}
          dragging={dnd.dragging}
          scroller={scroller}
        >
          {stages.map((stage, index) => {
            const foldable = stage.id === "lost" && !isMobile;
            return (
              <BoardColumn
                cards={cards}
                className={cn("animate-enter", isMobile && "snap-start")}
                collapse={foldable ? lostCollapse : undefined}
                engine={dnd.engine}
                filtered={filtered}
                key={stage.id}
                leads={stageLeads[stage.id]}
                onAdd={stage.id === "new" ? addToNew : undefined}
                stage={stage}
                style={STAGGER[index]}
                widthClassName={isMobile ? PHONE_COLUMN : DESKTOP_COLUMN}
              />
            );
          })}
          {/* Keeps the last column clear of the right edge when the board scrolls. */}
          <span aria-hidden="true" className="w-px shrink-0" />
        </BoardSurface>
      </CardGrabContext>
    </>
  );
}

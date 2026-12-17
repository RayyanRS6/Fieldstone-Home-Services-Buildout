import { type DraggableSyntheticListeners, useDraggable, useDroppable } from "@dnd-kit/core";
import { ChevronRightIcon } from "lucide-react";
import { memo, type ReactElement, useId, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ToneDot } from "@/components/shared/status-badge";
import { BOARD_COLUMN, BOARD_HIGHLIGHT, BOARD_SLOT } from "@/components/shared/board-styles";
import { Button } from "@/components/ui/button";
import { JOB_STATUS } from "@/data/labels";
import { moneyCompact, number } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JobStatus } from "@/types";
import type { JobRow } from "../lib/rows";
import { JOB_CARD_SURFACE, JobCardContent } from "./job-card";

export const columnId = (status: JobStatus): string => `column:${status}`;

/** Data carried by a dragged card and by a column, read back in the board's drag handlers. */
export interface CardDragData {
  type: "job";
  status: JobStatus;
  number: string;
}
export interface ColumnDropData {
  type: "column";
  status: JobStatus;
}

const CARD_FEEDBACK =
  "cursor-grab transition-[background-color,box-shadow,opacity,scale] duration-150 ease-(--ease-out-quint) hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_2.5%)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:scale-[0.99] motion-reduce:transition-none";

/*
 * Built once: a card re-renders when a drag starts, ends or changes column, so its render stays cheap.
 * No long-press link preview on touch: a long press picks the card up.
 */
const CARD = cn(JOB_CARD_SURFACE, CARD_FEEDBACK, "touch-manipulation select-none [-webkit-touch-callout:none]");

/** The card stays in the list while it is dragged, as the dashed slot it will land in. */
const CARD_SLOT = cn(CARD, BOARD_SLOT, "shadow-none hover:bg-transparent *:opacity-30");

interface CardLinkProps {
  row: JobRow;
  showModule: boolean;
  slot: boolean;
  describedBy: string | undefined;
  disabled: boolean | undefined;
  tabIndex: number;
  listeners: DraggableSyntheticListeners;
  setNodeRef: (element: HTMLElement | null) => void;
  shouldIgnoreClick: () => boolean;
}

/**
 * The card itself. Every card's draggable re-renders when a drag starts and ends (it reads dnd-kit's
 * context); with stable props this part — the link and the card's face — sits those renders out.
 */
const CardLink = memo(function CardLink({
  row,
  showModule,
  slot,
  describedBy,
  disabled,
  tabIndex,
  listeners,
  setNodeRef,
  shouldIgnoreClick,
}: CardLinkProps): ReactElement {
  return (
    <Link
      aria-describedby={describedBy}
      aria-disabled={disabled}
      aria-roledescription="Draggable job"
      className={slot ? CARD_SLOT : CARD}
      data-testid="job-card"
      onClick={(event) => {
        if (shouldIgnoreClick()) event.preventDefault();
      }}
      ref={setNodeRef}
      tabIndex={tabIndex}
      to={paths.app.job(row.job.id)}
      {...listeners}
    >
      <JobCardContent row={row} showModule={showModule} />
    </Link>
  );
});

/** A thin wrapper around the card's face: only this re-renders when the drag state changes. */
const DraggableJobCard = memo(function DraggableJobCard({
  row,
  showModule,
  shouldIgnoreClick,
  landing,
}: {
  row: JobRow;
  showModule: boolean;
  shouldIgnoreClick: () => boolean;
  /** Dropped and still flying in: it keeps its slot's look (unseen) until it has landed. */
  landing: boolean;
}): ReactElement {
  const { job } = row;
  const data = useMemo<CardDragData>(
    () => ({ type: "job", status: job.status, number: job.number }),
    [job.status, job.number],
  );
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: job.id, data });

  return (
    <CardLink
      describedBy={attributes["aria-describedby"]}
      disabled={attributes["aria-disabled"]}
      listeners={listeners}
      row={row}
      setNodeRef={setNodeRef}
      shouldIgnoreClick={shouldIgnoreClick}
      showModule={showModule}
      slot={isDragging || landing}
      tabIndex={attributes.tabIndex}
    />
  );
});

export interface BoardColumnProps {
  status: JobStatus;
  /** Cards to show, already sorted and capped. */
  rows: JobRow[];
  /** Every job in the column, including the ones past the cap. */
  total: number;
  /** Contract value of every job in the column. */
  value: number;
  showModule: boolean;
  /** The column a dragged card will land in. */
  highlighted: boolean;
  dragging: boolean;
  /** A dropped card of this column still flying in (see DraggableJobCard's `landing`). */
  landingId: string | null;
  shouldIgnoreClick: () => boolean;
  /** Shown when the column holds more than it shows. */
  onViewAll?: (status: JobStatus) => void;
  className?: string;
}

const EMPTY_COPY: Record<JobStatus, string> = {
  scheduled: "Nothing waiting to start",
  in_progress: "No crews on site",
  on_hold: "Nothing on hold",
  completed: "Nothing finished lately",
  invoiced: "Nothing invoiced lately",
  cancelled: "No cancelled jobs",
};

/** One status column; memoised, so a drag re-renders only the columns whose cards or highlight changed. */
export const BoardColumn = memo(function BoardColumn({
  status,
  rows,
  total,
  value,
  showModule,
  highlighted,
  dragging,
  landingId,
  shouldIgnoreClick,
  onViewAll,
  className,
}: BoardColumnProps): ReactElement {
  const headingId = useId();
  const data = useMemo<ColumnDropData>(() => ({ type: "column", status }), [status]);
  const { setNodeRef } = useDroppable({ id: columnId(status), data });
  const meta = JOB_STATUS[status];
  const hidden = total - rows.length;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(BOARD_COLUMN, "snap-start", className)}
      data-status={status}
      data-testid="board-column"
      ref={setNodeRef}
    >
      {/* The target column's highlight fades in as a layer (opacity runs on the compositor; no repaint). */}
      <span aria-hidden="true" className={BOARD_HIGHLIGHT} data-on={highlighted || undefined} />
      <header className="flex min-w-0 items-center gap-2 px-3.5 pt-3 pb-2.5">
        <ToneDot tone={meta.tone} />
        <h3 className="truncate font-semibold text-sm leading-5" id={headingId}>
          {meta.label}
        </h3>
        <span className="nums text-muted-foreground text-xs">{number(total)}</span>
        {value > 0 && (
          <span className="nums ms-auto shrink-0 text-muted-foreground text-xs" title="Contract value">
            {moneyCompact(value)}
          </span>
        )}
      </header>

      <ol className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-2">
        {rows.map((row) => (
          // The board glides cards to their new places itself (FLIP), keyed by this attribute.
          <li data-job-card={row.job.id} key={row.job.id}>
            <DraggableJobCard
              landing={row.job.id === landingId}
              row={row}
              shouldIgnoreClick={shouldIgnoreClick}
              showModule={showModule}
            />
          </li>
        ))}
        {rows.length === 0 && (
          <li
            className={cn(
              "flex flex-1 items-center justify-center rounded-xl border border-dashed px-3 py-6 text-center text-muted-foreground text-xs transition-colors",
              dragging && "border-foreground/16",
            )}
          >
            {dragging ? `Drop to mark ${meta.label.toLowerCase()}` : EMPTY_COPY[status]}
          </li>
        )}
      </ol>

      {hidden > 0 && onViewAll && (
        <div className="px-2 pb-2">
          <Button
            className="w-full justify-center text-muted-foreground hover:text-foreground"
            onClick={() => onViewAll(status)}
            size="sm"
            variant="ghost"
          >
            View all {number(total)}
            <ChevronRightIcon aria-hidden="true" className="-me-1 opacity-60" />
          </Button>
        </div>
      )}
    </section>
  );
});

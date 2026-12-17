import { CheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ToneBadge } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";
import type { Appointment } from "@/types";
import { checklistProgress } from "./visit-model";

type ChecklistItem = Appointment["checklist"][number];

/** "3 of 5 done" over a thin bar — the same language as the day's progress on Today. */
export function ChecklistProgressBar({ items }: { items: readonly ChecklistItem[] }): ReactElement {
  const { done, total } = checklistProgress(items);
  const ratio = total > 0 ? done / total : 0;
  return (
    <div className="flex flex-col gap-2 px-1">
      <p className="nums text-[15px] leading-6">
        <span className="font-semibold">
          {done} of {total}
        </span>{" "}
        <span className="text-muted-foreground">done</span>
      </p>
      <div
        aria-label={`${done} of ${total} checklist items done`}
        aria-valuemax={total}
        aria-valuemin={0}
        aria-valuenow={done}
        className="h-1.5 overflow-hidden rounded-full bg-input"
        role="progressbar"
      >
        <div
          className="h-full rounded-full bg-foreground/80 transition-[width] duration-200 ease-(--ease-out-quint)"
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}

function Box({ done }: { done: boolean }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-[background-color,border-color] duration-150 ease-(--ease-out-quint)",
        done ? "border-foreground bg-foreground text-background" : "border-muted-foreground/40 bg-background",
      )}
    >
      <CheckIcon
        className={cn(
          "size-4 transition-[opacity,scale] duration-150 ease-(--ease-out-quint)",
          done ? "scale-100 opacity-100" : "scale-50 opacity-0",
        )}
        strokeWidth={3}
      />
    </span>
  );
}

export interface ChecklistCardProps {
  items: readonly ChecklistItem[];
  /** Ticks or unticks an item; leave it out for a read-only list. */
  onToggle?: (itemId: string) => void;
  /** Mark unticked items "Not done" (the completion flow's confirmation step). */
  flagUnticked?: boolean;
}

/**
 * The visit's checklist as thumb-sized rows. Each row is one big checkbox,
 * so a tap anywhere on it ticks the item.
 */
export function ChecklistCard({ items, onToggle, flagUnticked = false }: ChecklistCardProps): ReactElement {
  if (items.length === 0) {
    return (
      <p className="rounded-2xl border bg-card px-4 py-3.5 text-[15px] text-muted-foreground shadow-xs/5">
        No checklist on this visit.
      </p>
    );
  }
  return (
    <ul className="min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
      {items.map((item) => {
        const flagged = flagUnticked && !item.done;
        const content = (
          <>
            <Box done={item.done} />
            <span
              className={cn(
                "min-w-0 flex-1 text-pretty text-[15px] leading-5 transition-colors duration-150",
                item.done && "text-muted-foreground",
              )}
            >
              {item.label}
            </span>
            {flagged && (
              <ToneBadge className="shrink-0" tone="warning">
                Not done
              </ToneBadge>
            )}
          </>
        );
        return (
          <li className="border-t first:border-t-0" key={item.id}>
            {onToggle ? (
              <button
                aria-checked={item.done}
                className="flex min-h-14 w-full cursor-pointer items-center gap-3.5 px-4 py-3 text-left outline-none transition-colors duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/60"
                onClick={() => onToggle(item.id)}
                role="checkbox"
                type="button"
              >
                {content}
              </button>
            ) : (
              <div className="flex min-h-14 items-center gap-3.5 px-4 py-3">
                {content}
                <span className="sr-only">{item.done ? "Done" : "Not done"}</span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

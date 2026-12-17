/** Small lead glyphs shared by the board card, the list and the lead sheet. */
import { CalculatorIcon, CalendarClockIcon, ChevronsUpIcon, CircleCheckIcon, CircleSlashIcon } from "lucide-react";
import type { ReactElement } from "react";
import { shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Lead } from "@/types";
import type { NextActionView } from "./lib/selectors";

/** "Call back · Today" — overdue in the destructive tone. */
export function NextActionChip({ view, className }: { view: NextActionView; className?: string }): ReactElement {
  return (
    <span
      className={cn(
        "flex min-w-0 max-w-full items-center gap-1.5 self-start rounded-md px-1.5 py-1 text-xs leading-4",
        view.tone === "overdue"
          ? "bg-destructive/8 text-destructive-foreground dark:bg-destructive/16"
          : "bg-muted text-muted-foreground",
        className,
      )}
      data-tone={view.tone}
    >
      <CalendarClockIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-80" />
      <span className="truncate">{view.label}</span>
      <span className={cn("shrink-0 whitespace-nowrap", view.tone === "today" && "font-medium text-foreground")}>
        · {view.due}
      </span>
    </span>
  );
}

/** What a closed lead shows where an open one shows its next step. */
export function ClosedLine({ lead }: { lead: Pick<Lead, "stage" | "stageEnteredAt" | "lostReason"> }): ReactElement | null {
  if (lead.stage === "won") {
    return (
      <span className="flex items-center gap-1.5 text-muted-foreground text-xs leading-4">
        <CircleCheckIcon aria-hidden="true" className="size-3.5 shrink-0 text-success" />
        Won {shortDate(lead.stageEnteredAt)}
      </span>
    );
  }
  if (lead.stage === "lost") {
    return (
      <span className="flex min-w-0 items-start gap-1.5 text-muted-foreground text-xs leading-4">
        <CircleSlashIcon aria-hidden="true" className="mt-px size-3.5 shrink-0 opacity-72" />
        <span className="line-clamp-2">{lead.lostReason ?? `Lost ${shortDate(lead.stageEnteredAt)}`}</span>
      </span>
    );
  }
  return null;
}

const MARKER = "inline-flex size-5 shrink-0 items-center justify-center rounded-md";

export function HighPriorityMarker(): ReactElement {
  return (
    <span className={cn(MARKER, "bg-warning/10 text-warning-foreground dark:bg-warning/16")} title="High priority">
      <ChevronsUpIcon aria-hidden="true" className="size-3.5" />
      <span className="sr-only">High priority</span>
    </span>
  );
}

export function CalculatorMarker(): ReactElement {
  return (
    <span className={cn(MARKER, "bg-muted text-muted-foreground")} title="Built in the price calculator">
      <CalculatorIcon aria-hidden="true" className="size-3.5" />
      <span className="sr-only">From the price calculator</span>
    </span>
  );
}

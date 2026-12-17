import { memo, type ReactElement, type ReactNode, useRef } from "react";
import { money, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PipelineSummary } from "./lib/selectors";

interface Item {
  label: string;
  value: ReactNode;
  hint: ReactNode;
}

const VALUE = "nums font-semibold text-base tracking-tight";

/**
 * A changed figure rises into place (translate + opacity: the compositor plays it, the page is not re-laid out).
 * 320 ms, like the other fades a saved move starts (sync pill, column highlight): they end in the same frame.
 */
const CHANGED = "inline-block animate-[enter_320ms_var(--ease-out-quint)_both] motion-reduce:animate-none";

function wholeMoney(value: number): string {
  return money(Math.round(value));
}

function days(value: number): string {
  return value.toFixed(1);
}

function Empty(): ReactElement {
  return <span className={cn(VALUE, "text-muted-foreground")}>—</span>;
}

/**
 * A figure of the strip. When it changes (a card changed stage), the new value rises into place. It does
 * not roll digit by digit: a rolling ticker re-lays out the strip on every frame for half a second, right
 * after a drop — the busiest moment of a drag.
 */
function Figure({ value, format }: { value: number; format: (n: number) => string }): ReactElement {
  const text = format(value);
  // The figure the page opened with stays still; every later one (a new element, keyed by its text) rises in.
  const first = useRef(text);
  return (
    <span className={cn(VALUE, text !== first.current && CHANGED)} key={text}>
      {text}
    </span>
  );
}

/**
 * One slim row above the board: what is open, what it is likely worth, what
 * closed, and how fast leads move. A figure rises into place when a card
 * changes stage. Below `lg` it scrolls sideways from edge to edge, like the board.
 */
export const SummaryStrip = memo(function SummaryStrip({
  summary,
  className,
}: {
  summary: PipelineSummary;
  className?: string;
}): ReactElement {
  const items: Item[] = [
    {
      label: "Open value",
      value: <Figure format={wholeMoney} value={summary.openValue} />,
      hint: plural(summary.openCount, "lead"),
    },
    {
      label: "Weighted value",
      value: <Figure format={wholeMoney} value={summary.weightedValue} />,
      hint: "by stage odds",
    },
    {
      label: "Won · 30 days",
      value: <Figure format={wholeMoney} value={summary.wonRecently.value} />,
      hint: plural(summary.wonRecently.count, "lead"),
    },
    {
      label: "Win rate · 90 days",
      value: summary.winRate === undefined ? <Empty /> : <Figure format={(n) => percent(n)} value={summary.winRate} />,
      hint: summary.decided > 0 ? `${summary.decided} decided` : "none decided",
    },
    {
      label: "Avg. days in stage",
      value: summary.avgDaysInStage === undefined ? <Empty /> : <Figure format={days} value={summary.avgDaysInStage} />,
      hint:
        summary.staleCount > 0 ? (
          <span className="text-warning-foreground">{summary.staleCount} going stale</span>
        ) : (
          "open leads"
        ),
    },
  ];

  return (
    // `relative`: anything positioned inside stays inside the sideways scroll (unanchored, it would widen
    // the whole page on phones).
    <div
      className={cn(
        "no-scrollbar relative -mx-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:overflow-visible lg:px-0",
        className,
      )}
      data-testid="pipeline-summary"
    >
      <dl className="flex w-max min-w-full gap-3 lg:w-full">
        {items.map((item) => (
          // From lg the cells share the row by content, so a longer hint ("by stage odds") is never cut on a laptop.
          <div className="flex min-w-44 flex-1 flex-col gap-0.5 rounded-xl border bg-card px-3 py-2.5 shadow-xs/5 xl:px-4 lg:min-w-0 lg:flex-auto" key={item.label}>
            <dt className="truncate text-muted-foreground text-xs">{item.label}</dt>
            <dd className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
              {item.value}
              <span className="truncate text-muted-foreground text-xs">{item.hint}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
});

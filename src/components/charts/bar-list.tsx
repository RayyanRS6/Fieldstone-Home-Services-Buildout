import { Link, useInRouterContext } from "react-router";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface BarListItem {
  label: React.ReactNode;
  value: number;
  /** Any CSS colour for this row's bar. Defaults to the brand chart colour. */
  color?: string;
  /** Short muted note next to the value, e.g. "31% won". */
  hint?: React.ReactNode;
  /** In-app path (from `paths`). Makes the whole row a link. */
  href?: string;
}

export interface BarListProps {
  items: readonly BarListItem[];
  format?: (value: number) => string;
  /** Value that fills the full width. Defaults to the largest value in the list. */
  max?: number;
  /** Rank rows by value, largest first (default). Pass `false` to keep the given order. */
  sort?: boolean;
  className?: string;
}

const ROW = "flex items-center gap-3 rounded-md";
// Only rows that go somewhere respond to hover and focus.
const ROW_LINK = "group/row outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Ranked horizontal bars: a tinted bar behind each label, the value
 * right-aligned in tabular figures. Pure CSS — bars grow in on mount.
 *
 * @example
 * <BarList
 *   format={number}
 *   items={[
 *     { label: "Google Ads", value: 142, hint: "31% won" },
 *     { label: "Referral", value: 86, hint: "48% won", href: paths.app.pipeline },
 *   ]}
 * />
 */
export function BarList({ items, format = number, max, sort = true, className }: BarListProps): React.ReactElement {
  // Rows link with the router when there is one; previews outside it fall back to plain anchors.
  const inRouter = useInRouterContext();

  if (items.length === 0) {
    return (
      <p className={cn("py-6 text-center text-muted-foreground text-sm", className)} data-slot="bar-list">
        No data yet
      </p>
    );
  }

  const rows = sort ? [...items].sort((a, b) => b.value - a.value) : items;
  const ceiling = max ?? Math.max(0, ...rows.map((row) => row.value));

  return (
    // A shrinkable column, so a long label truncates instead of pushing the hint and value out of a narrow card.
    <ul className={cn("grid grid-cols-[minmax(0,1fr)] gap-1.5", className)} data-slot="bar-list">
      {rows.map((item, index) => {
        const ratio = ceiling > 0 ? Math.min(1, Math.max(0, item.value / ceiling)) : 0;
        const style = {
          "--bar-color": item.color ?? "var(--chart-1)",
          // A hair of bar for small non-zero values, so they do not read as empty.
          "--bar-width": `${item.value > 0 ? Math.max(1.5, ratio * 100) : 0}%`,
        } as React.CSSProperties;

        const content = (
          <>
            <span className="relative flex h-8 min-w-0 flex-1 items-center">
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 w-(--bar-width) rounded-md bg-(--bar-color)/14 transition-[width] duration-700 ease-(--ease-out-quint) group-hover/row:bg-(--bar-color)/22 motion-reduce:transition-none dark:bg-(--bar-color)/20 dark:group-hover/row:bg-(--bar-color)/30 starting:w-0"
                style={{ transitionDelay: `${Math.min(index, 8) * 40}ms` }}
              />
              <span className="relative truncate px-2.5 text-sm">{item.label}</span>
            </span>
            {item.hint != null && <span className="shrink-0 text-muted-foreground text-xs">{item.hint}</span>}
            <span className="nums min-w-8 shrink-0 text-right font-medium text-sm">{format(item.value)}</span>
          </>
        );

        return (
          <li key={typeof item.label === "string" ? item.label : index} style={style}>
            {item.href === undefined ? (
              <div className={ROW}>{content}</div>
            ) : inRouter ? (
              <Link className={cn(ROW, ROW_LINK)} to={item.href}>
                {content}
              </Link>
            ) : (
              <a className={cn(ROW, ROW_LINK)} href={item.href}>
                {content}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

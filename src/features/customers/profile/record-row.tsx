import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

/** A divided list of record rows that runs edge to edge in a flush `SectionCard`. */
export function RecordList({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return <ul className={cn("@container flex min-w-0 flex-col divide-y", className)}>{children}</ul>;
}

export interface RecordRowProps {
  /** The record's page. Build it with `paths`. */
  to: string;
  /** Left of the text: a date block, an icon tile. */
  leading?: ReactNode;
  title: ReactNode;
  /** One muted line under the title. */
  meta?: ReactNode;
  /** Status and amount: stacked at the right edge in a narrow card, side by side in a wide one. */
  trailing?: ReactNode;
  /** For the trailing block, e.g. "hidden @lg:flex" when a narrow card shows its contents elsewhere. */
  trailingClassName?: string;
  className?: string;
}

/**
 * One lead, estimate, job or visit in a profile tab — the whole row opens it.
 * Same rhythm as the dashboard's lists: 56px rows, the card's gutters, a quiet hover.
 */
export function RecordRow({
  to,
  leading,
  title,
  meta,
  trailing,
  trailingClassName,
  className,
}: RecordRowProps): ReactElement {
  return (
    <li>
      <Link
        className={cn(
          "group flex min-h-14 min-w-0 items-center gap-3 px-4 py-2.5 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5",
          className,
        )}
        to={to}
      >
        {leading}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {/* Two lines in a narrow card rather than a title cut off after a few words; one line once there is room. */}
          <span className="line-clamp-2 text-pretty font-medium text-sm leading-5 @lg:line-clamp-1">{title}</span>
          {meta && <span className="truncate text-muted-foreground text-xs leading-4">{meta}</span>}
        </span>
        {trailing && (
          <span
            className={cn(
              "flex shrink-0 flex-col items-end gap-1 @lg:flex-row-reverse @lg:items-center @lg:gap-4",
              trailingClassName,
            )}
          >
            {trailing}
          </span>
        )}
      </Link>
    </li>
  );
}

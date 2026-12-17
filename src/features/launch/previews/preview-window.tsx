import type { CSSProperties, ReactElement, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Hover motion shared by every mini-preview: the window rises a few pixels out
 * of its card, on top of the card's own lift.
 */
export const PREVIEW_RISE =
  "transition-transform duration-300 ease-(--ease-out-quint) group-hover/spotlight:-translate-y-1 motion-reduce:transition-none";

export interface PreviewWindowProps {
  /** Left side of the title bar, e.g. "Companies". */
  title: ReactNode;
  /** Right side of the title bar, e.g. "9 accounts". */
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/**
 * A small app window that runs off the bottom of its experience card, so the
 * card reads as a view into the product. Purely visual: the card is the link.
 */
export function PreviewWindow({ title, meta, children, className, style }: PreviewWindowProps): ReactElement {
  return (
    <div
      className={cn(
        "@container absolute inset-x-4 top-4 -bottom-px flex flex-col overflow-hidden rounded-t-xl border border-b-0 bg-background text-foreground shadow-xs/5 sm:inset-x-6 sm:top-5",
        PREVIEW_RISE,
        className,
      )}
      style={style}
    >
      <div className="flex h-8 shrink-0 items-center gap-2 border-b px-3">
        <span className="flex shrink-0 gap-1">
          <span className="size-1.5 rounded-full bg-muted-foreground/20" />
          <span className="size-1.5 rounded-full bg-muted-foreground/20" />
          <span className="size-1.5 rounded-full bg-muted-foreground/20" />
        </span>
        <span className="ms-1 min-w-0 truncate font-medium text-[0.6875rem]">{title}</span>
        {/* The meta gives way first when the window is narrow. */}
        {meta && (
          <span className="ms-auto min-w-0 shrink-[4] truncate text-[0.6875rem] text-muted-foreground nums">{meta}</span>
        )}
      </div>
      <div className="relative min-h-0 flex-1">{children}</div>
    </div>
  );
}

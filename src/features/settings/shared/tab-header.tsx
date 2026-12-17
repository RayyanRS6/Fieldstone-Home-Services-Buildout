import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface TabHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Right-aligned on wider screens, under the text on phones. One primary action at most. */
  actions?: ReactNode;
  className?: string;
}

/** The heading of one settings tab: an h2 under the page's "Settings" h1. */
export function TabHeader({ title, description, actions, className }: TabHeaderProps): ReactElement {
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6", className)}
    >
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold text-base leading-8 tracking-tight">{title}</h2>
        {description && <p className="max-w-[68ch] text-pretty text-muted-foreground text-sm">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** The column every tab is laid out in: its header, then cards with the page rhythm. */
export function TabBody({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return <div className={cn("flex min-w-0 flex-col gap-6", className)}>{children}</div>;
}

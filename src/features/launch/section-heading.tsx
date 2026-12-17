import type { ReactElement, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The launcher's content column: one width for every section so their edges line up. */
export const LAUNCH_CONTAINER = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 2xl:max-w-384";

export interface SectionHeadingProps {
  id: string;
  /** Two-digit section number, e.g. "02". */
  index: string;
  eyebrow: string;
  title: string;
  description?: ReactNode;
  /** Sits at the end of the heading row from `sm` up, under it on phones. */
  action?: ReactNode;
  className?: string;
}

/** Numbered section heading: "02 · How it flows", a title and one or two lines of context. */
export function SectionHeading({
  id,
  index,
  eyebrow,
  title,
  description,
  action,
  className,
}: SectionHeadingProps): ReactElement {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-8", className)}>
      <div className="max-w-2xl">
        <p className="flex items-center gap-2 font-medium text-muted-foreground text-xs">
          <span aria-hidden="true" className="font-mono text-brand nums">
            {index}
          </span>
          <span aria-hidden="true" className="h-px w-4 bg-border" />
          {eyebrow}
        </p>
        <h2 className="mt-3 font-semibold text-2xl tracking-tight sm:text-3xl" id={id}>
          {title}
        </h2>
        {description && (
          <p className="mt-2.5 text-balance text-muted-foreground text-sm leading-relaxed sm:text-base">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

import type { ReactElement, ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface SectionCardProps {
  title?: ReactNode;
  description?: ReactNode;
  /**
   * Right side of the header: a small button, menu, segmented control or badge.
   * Give a ghost button `-me-2` so its label lines up with the card's content edge.
   */
  action?: ReactNode;
  /** Muted strip under the body: totals, a "View all" link, sync hints. */
  footer?: ReactNode;
  children: ReactNode;
  /** No body padding: tables, lists and charts run edge to edge under a hairline. */
  flush?: boolean;
  className?: string;
  /** Classes for the body, e.g. "flex flex-col gap-4". */
  contentClassName?: string;
}

const HEADER_CONTROLS = "[&_[data-slot=button]]:text-sm [&_[data-slot=segmented-control-item]]:text-sm";

/**
 * The standard panel. Every boxed block of content on a page is one of these.
 *
 * @example
 * <SectionCard title="Revenue" description="Last 12 months" action={<Button size="sm" variant="outline">Export</Button>}>
 *   <AreaChart … />
 * </SectionCard>
 *
 * <SectionCard title="Open jobs" flush footer={<SyncedHint at={lastSyncAt} />}>
 *   <DataTable … />
 * </SectionCard>
 */
export function SectionCard({
  title,
  description,
  action,
  footer,
  children,
  flush = false,
  className,
  contentClassName,
}: SectionCardProps): ReactElement {
  const hasHeader = Boolean(title || description || action);
  const hasFooter = Boolean(footer);

  return (
    <Card className={cn("min-w-0", className)}>
      {hasHeader && (
        <div
          className={cn(
            // 18px on top, not 20: the title's line box supplies the rest, so the text sits optically level with the side gutters.
            "flex min-w-0 items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-4.5",
            flush && "border-b pb-3.5 sm:pb-4",
          )}
          data-slot="section-card-header"
        >
          <div className="min-w-0 flex-1">
            {title && <h2 className="font-semibold text-sm leading-5">{title}</h2>}
            {description && <p className="mt-0.5 text-[13px] text-muted-foreground leading-5">{description}</p>}
          </div>
          {/*
           * As tall as the title line and centred on it, so a button or a chip never grows the header.
           * Controls keep text-sm on phones too (coss steps them up to 16px there), so a quiet
           * "Open schedule" never outsizes the title it sits beside.
           */}
          {action && <div className={cn("flex h-5 shrink-0 items-center gap-2", HEADER_CONTROLS)}>{action}</div>}
        </div>
      )}
      <div
        className={cn(
          "min-w-0 flex-1",
          flush
            ? [
                // Clip row hovers to the card's inner radius without creating a scroll container.
                "overflow-clip",
                !hasHeader && "rounded-t-[calc(var(--radius-2xl)-1px)]",
                !hasFooter && "rounded-b-[calc(var(--radius-2xl)-1px)]",
              ]
            : ["p-4 sm:p-5", hasHeader && "pt-3.5 sm:pt-4"],
          contentClassName,
        )}
        data-slot="section-card-content"
      >
        {children}
      </div>
      {hasFooter && (
        <div
          className="rounded-b-[calc(var(--radius-2xl)-1px)] border-t bg-muted/72 px-4 py-3 text-[13px] text-muted-foreground sm:px-5"
          data-slot="section-card-footer"
        >
          {footer}
        </div>
      )}
    </Card>
  );
}

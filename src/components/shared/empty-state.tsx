import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  /** Usually one button: the way out of the empty state. */
  action?: ReactNode;
  className?: string;
  /** Tighter spacing for cards, table bodies and sheets. */
  compact?: boolean;
}

/**
 * Designed empty / zero-result state.
 *
 * @example
 * <EmptyState
 *   icon={InboxIcon}
 *   title="No leads in this stage"
 *   description="New leads from the price calculator land here automatically."
 *   action={<Button size="sm">Add a lead</Button>}
 * />
 * <EmptyState compact title="No results" description="Try a different search." />
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps): ReactElement {
  return (
    <Empty className={cn(compact ? "gap-4 px-4 py-8 md:py-10" : "gap-5 py-12 md:py-16", className)}>
      {/* EmptyMedia forwards its className to the inner tiles too, so its spacing is set from here. */}
      <EmptyHeader className={compact ? "*:data-[slot=empty-media]:mb-4" : "*:data-[slot=empty-media]:mb-5"}>
        {Icon && (
          <EmptyMedia variant="icon">
            <Icon />
          </EmptyMedia>
        )}
        <EmptyTitle className={cn("font-semibold tracking-tight", compact ? "text-sm" : "text-base")}>
          {title}
        </EmptyTitle>
        {description && (
          <EmptyDescription className={cn("text-pretty", compact && "text-[13px]")}>{description}</EmptyDescription>
        )}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

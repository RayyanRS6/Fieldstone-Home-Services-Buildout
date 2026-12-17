import { ArrowDownLeftIcon, ArrowLeftRightIcon, ArrowUpRightIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface GhlChipProps {
  /** Replaces the default "GHL" label, e.g. a workflow or pipeline name. */
  children?: ReactNode;
  className?: string;
}

/**
 * Marks something that lives in, or mirrors, GoHighLevel. A neutral chip with
 * a two-way arrow — our stand-in for the GoHighLevel logo, which we never draw.
 *
 * @example
 * <GhlChip />
 * <GhlChip>Estimate follow-up</GhlChip>
 */
export function GhlChip({ children, className }: GhlChipProps): ReactElement {
  return (
    <Badge className={cn("align-middle", className)} title="GoHighLevel" variant="outline">
      <ArrowLeftRightIcon aria-hidden="true" />
      {children ?? "GHL"}
    </Badge>
  );
}

export interface SyncedHintProps {
  /** ISO timestamp of the last successful sync. Omit when the record has never synced. */
  at?: string;
  className?: string;
}

/**
 * One-line sync reassurance for detail views and footers.
 *
 * @example
 * <SyncedHint at={company.ghl.lastSyncAt} />   // ● Synced to GHL · 2m ago
 * <SyncedHint />                                // ● Not synced yet
 */
export function SyncedHint({ at, className }: SyncedHintProps): ReactElement {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-muted-foreground text-xs", className)}
      data-slot="synced-hint"
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", at ? "bg-success" : "bg-muted-foreground/40")}
      />
      {at ? (
        <>
          Synced to GHL
          <span aria-hidden="true">·</span>
          <time className="nums" dateTime={at}>
            {relativeTime(at)}
          </time>
        </>
      ) : (
        "Not synced yet"
      )}
    </span>
  );
}

export interface SyncDirectionIconProps {
  /** push = this app → GoHighLevel, pull = GoHighLevel → this app. */
  direction: "push" | "pull";
  className?: string;
}

const DIRECTION = {
  push: { Icon: ArrowUpRightIcon, title: "Pushed to GoHighLevel" },
  pull: { Icon: ArrowDownLeftIcon, title: "Pulled from GoHighLevel" },
} as const;

/**
 * Direction glyph for sync log rows: up-right = sent to GoHighLevel,
 * down-left = received from GoHighLevel.
 *
 * @example
 * <SyncDirectionIcon direction={event.direction} />
 */
export function SyncDirectionIcon({ direction, className }: SyncDirectionIconProps): ReactElement {
  const { Icon, title } = DIRECTION[direction];
  return (
    <Icon
      aria-label={title}
      className={cn("size-4 shrink-0 text-muted-foreground", className)}
      data-slot="sync-direction-icon"
      role="img"
    >
      <title>{title}</title>
    </Icon>
  );
}

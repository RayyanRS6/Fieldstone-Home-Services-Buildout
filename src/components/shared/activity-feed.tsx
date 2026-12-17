import {
  CalendarCheckIcon,
  FileTextIcon,
  HammerIcon,
  type LucideIcon,
  MessageSquareIcon,
  ReceiptIcon,
  RefreshCwIcon,
  UserPlusIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { ACTIVITY_KIND } from "@/data/labels";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityKind } from "@/types";

const KIND_ICON: Record<ActivityKind, LucideIcon> = {
  lead: UserPlusIcon,
  appointment: CalendarCheckIcon,
  estimate: FileTextIcon,
  job: HammerIcon,
  expense: ReceiptIcon,
  message: MessageSquareIcon,
  automation: ZapIcon,
  team: UsersIcon,
  sync: RefreshCwIcon,
};

export interface ActivityFeedItem {
  id: string;
  /** ISO timestamp. */
  at: string;
  kind: ActivityKind;
  /** Sentence fragment after the actor ("moved Dana Whitfield to Estimate sent"), or a full sentence for system events. */
  text: string;
  /** Who did it — a `TeamMember` fits. Leave out for system and customer events. */
  actor?: { name: string; initials?: string; hue?: number };
  /** In-app path; makes the row a link. */
  href?: string;
}

export interface ActivityFeedProps {
  items: ActivityFeedItem[];
  /** Show only the first N items. */
  limit?: number;
  /** Tighter rows for side panels and sheets. */
  dense?: boolean;
  className?: string;
}

const sentenceCase = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A reference number: EST-1050, JOB-2040, INV-1095 (the capture keeps it in `split`'s output). */
const REFERENCE = /(\b[A-Z]{2,4}-\d{3,}\b)/;

/**
 * The text as written, with each reference number kept on one line — a line may break before "EST-1050",
 * never at its hyphen. Copy and search see the text unchanged.
 */
function FeedText({ text }: { text: string }): ReactNode {
  const parts = text.split(REFERENCE);
  if (parts.length === 1) return text;
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      // The parts of one fixed string, never reordered: the position is a stable key.
      <span className="whitespace-nowrap" key={index}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/**
 * Vertical timeline of what happened, newest first.
 *
 * @example
 * const lookups = useLookups();
 * <ActivityFeed
 *   limit={8}
 *   items={workspace.activity.map((a) => ({ ...a, actor: lookups.member(a.actorId) }))}
 * />
 */
export function ActivityFeed({ items, limit, dense = false, className }: ActivityFeedProps): ReactElement {
  const visible = limit === undefined ? items : items.slice(0, limit);

  return (
    <ol className={cn("flex min-w-0 flex-col", className)} data-slot="activity-feed">
      {visible.map((item, index) => {
        const Icon = KIND_ICON[item.kind];
        const isLast = index === visible.length - 1;
        const row = (
          <>
            <span
              className={cn(
                "flex shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground",
                dense ? "size-6 [&_svg]:size-3" : "size-7 [&_svg]:size-3.5",
              )}
            >
              <Icon aria-label={ACTIVITY_KIND[item.kind]} role="img" />
            </span>
            <p
              className={cn(
                "min-w-0 flex-1 text-pretty text-muted-foreground",
                dense ? "pt-0.5 text-[13px] leading-5" : "pt-1 text-sm leading-5",
              )}
            >
              {item.actor ? (
                <>
                  <span className="font-medium text-foreground">{item.actor.name}</span> <FeedText text={item.text} />
                </>
              ) : (
                <FeedText text={sentenceCase(item.text)} />
              )}
            </p>
            <time
              className={cn(
                "nums shrink-0 whitespace-nowrap text-muted-foreground text-xs leading-5",
                dense ? "pt-0.5" : "pt-1",
              )}
              dateTime={item.at}
            >
              {relativeTime(item.at)}
            </time>
          </>
        );

        return (
          <li className={cn("relative", !isLast && (dense ? "pb-2.5" : "pb-4"))} key={item.id}>
            {/* Rail segment from under this icon to the next one. */}
            {!isLast && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute bottom-0 w-px -translate-x-1/2 bg-border",
                  dense ? "top-6 left-3" : "top-7 left-3.5",
                )}
              />
            )}
            {item.href ? (
              <Link
                // The hover / focus surface is a pseudo-element a little larger than the row, so the content never shifts.
                className="relative flex min-w-0 items-start gap-3 outline-none before:absolute before:-inset-x-2 before:-inset-y-1 before:rounded-lg before:transition-colors hover:before:bg-accent focus-visible:before:bg-accent focus-visible:before:ring-2 focus-visible:before:ring-ring *:relative"
                to={item.href}
              >
                {row}
              </Link>
            ) : (
              <div className="flex min-w-0 items-start gap-3">{row}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Body of the notification popover: news from outside the office (a calculator
 * lead, a finished site visit, an accepted estimate), unread first.
 */
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRightIcon,
  BellIcon,
  CalendarCheckIcon,
  CheckCheckIcon,
  FileCheckIcon,
  MessageSquareTextIcon,
  ReceiptIcon,
  Settings2Icon,
  UserPlusIcon,
  UsersIcon,
  WorkflowIcon,
  WrenchIcon,
} from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { ReactElement } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActivityKind, AppNotification } from "@/types";

const KIND_ICON: Record<ActivityKind, LucideIcon> = {
  lead: UserPlusIcon,
  appointment: CalendarCheckIcon,
  estimate: FileCheckIcon,
  job: WrenchIcon,
  expense: ReceiptIcon,
  message: MessageSquareTextIcon,
  automation: WorkflowIcon,
  team: UsersIcon,
  sync: ArrowLeftRightIcon,
};

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

export interface NotificationsPanelProps {
  notifications: AppNotification[];
  /** A notification was picked: mark it read and follow its link. */
  onOpen: (notification: AppNotification) => void;
  onMarkAllRead: () => void;
  /** Shows a settings button that calls this (omit it where there is nowhere to go). */
  onOpenSettings?: () => void;
}

export function NotificationsPanel({
  notifications,
  onOpen,
  onMarkAllRead,
  onOpenSettings,
}: NotificationsPanelProps): ReactElement {
  const unread = notifications.filter((n) => !n.read);
  const earlier = notifications.filter((n) => n.read);

  return (
    <div className="flex flex-col" data-slot="notifications-panel">
      <header className="flex min-h-8 items-center gap-3 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-sm">Notifications</h2>
          {notifications.length > 0 && (
            <p className="text-muted-foreground text-xs nums">
              {unread.length > 0 ? `${unread.length} unread` : "You’re all caught up"}
            </p>
          )}
        </div>
        <div className="-me-1.5 flex items-center gap-0.5">
          {unread.length > 0 && (
            <Button className="text-muted-foreground" onClick={onMarkAllRead} size="xs" variant="ghost">
              <CheckCheckIcon />
              Mark all read
            </Button>
          )}
          {onOpenSettings && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Notification settings"
                    className="text-muted-foreground"
                    onClick={onOpenSettings}
                    size="icon-xs"
                    variant="ghost"
                  />
                }
              >
                <Settings2Icon />
              </TooltipTrigger>
              <TooltipPopup>Notification settings</TooltipPopup>
            </Tooltip>
          )}
        </div>
      </header>

      {notifications.length === 0 ? (
        <div className="-mx-4 -mb-4 border-t">
          <EmptyState
            compact
            description="Calculator leads, finished site visits and accepted estimates land here as they happen."
            icon={BellIcon}
            title="No notifications yet"
          />
        </div>
      ) : (
        <div className="-mx-4 -mb-4 max-h-[min(28rem,calc(100dvh-10rem))] overflow-y-auto overscroll-contain border-t px-2 pt-1 pb-2">
          {unread.length > 0 && <NotificationGroup items={unread} label="New" onOpen={onOpen} />}
          {earlier.length > 0 && <NotificationGroup items={earlier} label="Earlier" onOpen={onOpen} />}
        </div>
      )}
    </div>
  );
}

function NotificationGroup({
  label,
  items,
  onOpen,
}: {
  label: string;
  items: AppNotification[];
  onOpen: (notification: AppNotification) => void;
}): ReactElement {
  return (
    <section aria-label={label}>
      <h3 className="px-2 pt-2.5 pb-1 font-medium text-muted-foreground text-xs">{label}</h3>
      <ul className="flex flex-col">
        <MotionConfig reducedMotion="user">
          <AnimatePresence initial={false}>
            {items.map((notification) => (
              <motion.li
                animate={{ opacity: 1, height: "auto" }}
                className="overflow-hidden"
                exit={{ opacity: 0, height: 0 }}
                initial={{ opacity: 0, height: 0 }}
                key={notification.id}
                transition={{ duration: 0.24, ease: EASE_OUT_QUINT }}
              >
                <NotificationRow notification={notification} onOpen={onOpen} />
              </motion.li>
            ))}
          </AnimatePresence>
        </MotionConfig>
      </ul>
    </section>
  );
}

function NotificationRow({
  notification,
  onOpen,
}: {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
}): ReactElement {
  const Icon = KIND_ICON[notification.kind];
  const unread = !notification.read;
  return (
    <button
      className="flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-start outline-none transition-colors duration-150 hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent"
      onClick={() => onOpen(notification)}
      type="button"
    >
      <span className="relative flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
        {unread && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-brand ring-2 ring-popover"
          />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className={cn("truncate text-sm", unread ? "font-medium text-foreground" : "text-foreground/80")}>
            {notification.title}
            {unread && <span className="sr-only"> (unread)</span>}
          </span>
          <time className="shrink-0 text-muted-foreground text-xs nums" dateTime={notification.at}>
            {relativeTime(notification.at)}
          </time>
        </span>
        <span className="line-clamp-2 text-muted-foreground text-xs leading-relaxed">{notification.body}</span>
      </span>
    </button>
  );
}

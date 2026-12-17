/**
 * The notification bell in the workspace top bar.
 *
 *   <NotificationsPopover className? />  A bell icon button with an unread count that opens the
 *                                         list of useWorkspace().notifications. Workspace only.
 */
import { BellIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { Button } from "@/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { AppNotification } from "@/types";
import { NotificationsPanel } from "./notifications-panel";
import { useNow } from "./sync-clock";

export function NotificationsPopover({ className }: { className?: string }): ReactElement {
  const notifications = useWorkspaceSlice("notifications");
  const actions = useWorkspaceActions();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  useNow(30_000);
  const unread = notifications.reduce((count, n) => count + (n.read ? 0 : 1), 0);
  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  function openNotification(notification: AppNotification): void {
    if (!notification.read) actions.markNotificationRead(notification.id);
    if (!notification.href) return;
    setOpen(false);
    navigate(notification.href);
  }

  function openSettings(): void {
    setOpen(false);
    navigate(paths.app.settingsTab("notifications"));
  }

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <Tooltip disabled={open}>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={<Button aria-label={label} className={cn("relative", className)} size="icon" variant="ghost" />}
            />
          }
        >
          <BellIcon />
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 flex h-4 min-w-4 animate-pop items-center justify-center rounded-full bg-brand px-1 font-semibold text-[10px] text-brand-foreground leading-none ring-2 ring-background nums"
              key={unread}
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </TooltipTrigger>
        <TooltipPopup>Notifications</TooltipPopup>
      </Tooltip>
      <PopoverPopup
        align="end"
        aria-label="Notifications"
        className="w-[min(24rem,calc(100vw-1rem))]"
        sideOffset={6}
      >
        <NotificationsPanel
          notifications={notifications}
          onMarkAllRead={() => actions.markAllNotificationsRead()}
          onOpen={openNotification}
          onOpenSettings={openSettings}
        />
      </PopoverPopup>
    </Popover>
  );
}

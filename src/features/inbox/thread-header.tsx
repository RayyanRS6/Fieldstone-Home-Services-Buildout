import { ArrowLeftIcon, PanelRightCloseIcon, PanelRightOpenIcon, UserRoundIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { GhlChip } from "@/components/shared/ghl";
import { PersonAvatar } from "@/components/shared/person";
import type { Conversation, Customer } from "@/types";
import { ChannelSwitch, type OutboundChannel } from "./channel-switch";
import { IconButton } from "./icon-button";
import { StarButton } from "./star-button";

export interface ThreadHeaderProps {
  conversation: Conversation;
  customer: Customer | undefined;
  channel: OutboundChannel;
  onChannelChange: (channel: OutboundChannel) => void;
  /** Phones: the thread is the whole screen, with a way back to the list. */
  single: boolean;
  /** The customer panel: a column beside the thread, or a sheet over it. */
  contextOpen: boolean;
  contextMode: "pane" | "sheet";
  onToggleContext: () => void;
  onToggleStar: () => void;
}

export function ThreadHeader({
  conversation,
  customer,
  channel,
  onChannelChange,
  single,
  contextOpen,
  contextMode,
  onToggleContext,
  onToggleStar,
}: ThreadHeaderProps): ReactElement {
  const name = customer?.name ?? "Unknown contact";
  const contextLabel =
    contextMode === "pane" ? (contextOpen ? "Hide customer details" : "Show customer details") : "Customer details";

  return (
    <header className="@container/header flex h-16 shrink-0 items-center gap-2 border-b px-2 sm:gap-3 sm:px-4">
      {single && (
        <IconButton
          className="-me-1"
          icon={ArrowLeftIcon}
          label="Back to inbox"
          render={<Link to={paths.app.inbox} />}
          size="icon"
        />
      )}
      <PersonAvatar hue={customer?.hue} initials={customer?.initials} name={name} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate font-semibold text-sm leading-5" data-testid="inbox-thread-name">
            {name}
          </h2>
          <GhlChip className="hidden shrink-0 @min-[24rem]/header:inline-flex" />
        </div>
        {customer && (
          <p className="truncate text-muted-foreground text-xs leading-4">
            <span className="nums">{customer.phone}</span>
            <span className="hidden @2xl/header:inline">
              <span aria-hidden="true"> · </span>
              {customer.email}
            </span>
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {!single && <ChannelSwitch className="me-1" display="auto" onChange={onChannelChange} value={channel} />}
        <StarButton name={name} onToggle={onToggleStar} starred={conversation.starred} />
        {customer && !single && (
          <IconButton icon={UserRoundIcon} label={`Open ${name}'s profile`} render={<Link to={paths.app.customer(customer.id)} />} tooltip="Open profile" />
        )}
        <IconButton
          aria-pressed={contextMode === "pane" ? contextOpen : undefined}
          data-testid="inbox-context-toggle"
          icon={contextMode === "pane" && contextOpen ? PanelRightCloseIcon : PanelRightOpenIcon}
          label={contextLabel}
          onClick={onToggleContext}
        />
      </div>
    </header>
  );
}

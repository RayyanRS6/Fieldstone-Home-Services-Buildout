import { ArrowUpIcon, PaperclipIcon, TextQuoteIcon } from "lucide-react";
import { type ReactElement, useRef } from "react";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import {
  Composer,
  ComposerActionGroup,
  ComposerActions,
  ComposerInput,
  type ComposerValue,
  ComposerSubmit,
  getComposerText,
} from "@/components/ui/composer";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { ChannelSwitch, type OutboundChannel } from "./channel-switch";
import { IconButton } from "./icon-button";
import type { QuickReply } from "./quick-replies";

export interface ThreadComposerProps {
  draft: string;
  onDraftChange: (draft: string) => void;
  onSend: (text: string) => void;
  channel: OutboundChannel;
  onChannelChange: (channel: OutboundChannel) => void;
  /** Phones: the SMS / Email switch moves down here from the header. */
  showChannel: boolean;
  customerFirstName: string;
  replies: QuickReply[];
  className?: string;
}

function toValue(text: string): ComposerValue {
  return text ? [{ type: "text", text }] : [];
}

export function ThreadComposer({
  draft,
  onDraftChange,
  onSend,
  channel,
  onChannelChange,
  showChannel,
  customerFirstName,
  replies,
  className,
}: ThreadComposerProps): ReactElement {
  const formRef = useRef<HTMLFormElement>(null);

  /** Drops a saved reply in (after anything already typed) and puts the caret at its end. */
  const insert = (text: string): void => {
    onDraftChange(draft.trim() ? `${draft.trimEnd()} ${text}` : text);
    requestAnimationFrame(() => {
      const input = formRef.current?.querySelector<HTMLElement>('[data-slot="composer-input"]');
      if (!input) return;
      input.focus();
      const selection = window.getSelection();
      if (!selection) return;
      selection.selectAllChildren(input);
      selection.collapseToEnd();
    });
  };

  return (
    <Composer
      aria-label={`Reply to ${customerFirstName}`}
      className={cn("w-full", className)}
      layout="adaptive"
      onSubmit={(value) => {
        const text = getComposerText(value).trim();
        if (!text) return;
        onSend(text);
        onDraftChange("");
      }}
      onValueChange={(value) => onDraftChange(getComposerText(value))}
      ref={formRef}
      submitOnEnter="desktop"
      value={toValue(draft)}
    >
      <ComposerInput
        aria-label={channel === "email" ? `Email to ${customerFirstName}` : `Text to ${customerFirstName}`}
        data-testid="inbox-composer-input"
        placeholder={channel === "email" ? `Write an email to ${customerFirstName}…` : `Text ${customerFirstName}…`}
      />
      <ComposerActions>
        <ComposerActionGroup>
          <IconButton
            className="rounded-full before:rounded-full"
            icon={PaperclipIcon}
            label="Attach a file"
            onClick={() => notify.info("Attachments are coming soon", "Photos and PDFs will send through GoHighLevel.")}
            type="button"
          />
          <Menu>
            <Tooltip>
              <TooltipTrigger
                render={
                  <MenuTrigger
                    render={
                      <Button
                        aria-label="Quick replies"
                        className="rounded-full before:rounded-full"
                        data-testid="inbox-quick-replies"
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                      />
                    }
                  />
                }
              >
                <TextQuoteIcon aria-hidden="true" />
              </TooltipTrigger>
              <TooltipPopup>Quick replies</TooltipPopup>
            </Tooltip>
            <MenuPopup align="start" className={cn(MENU_POPUP, "w-80 max-w-[calc(100vw-2rem)]")} side="top" sideOffset={8}>
              <MenuGroup>
                <MenuGroupLabel>Quick replies</MenuGroupLabel>
                {replies.map((reply) => (
                  <MenuItem
                    className="flex-col items-start gap-0.5 py-2"
                    data-testid="inbox-quick-reply"
                    key={reply.id}
                    onClick={() => insert(reply.text)}
                  >
                    <span className="font-medium text-sm">{reply.label}</span>
                    <span className="line-clamp-2 text-muted-foreground text-xs leading-4">{reply.text}</span>
                  </MenuItem>
                ))}
              </MenuGroup>
            </MenuPopup>
          </Menu>
          {showChannel && <ChannelSwitch display="icons" onChange={onChannelChange} value={channel} />}
        </ComposerActionGroup>
        <ComposerActionGroup align="end">
          <Tooltip>
            <TooltipTrigger
              render={
                <ComposerSubmit
                  render={
                    <Button
                      aria-label={channel === "email" ? "Send email" : "Send text"}
                      className="rounded-full before:rounded-full"
                      data-testid="inbox-send"
                      size="icon-sm"
                    />
                  }
                />
              }
            >
              <ArrowUpIcon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipPopup>{channel === "email" ? "Send email" : "Send text"} · Enter</TooltipPopup>
          </Tooltip>
        </ComposerActionGroup>
      </ComposerActions>
    </Composer>
  );
}

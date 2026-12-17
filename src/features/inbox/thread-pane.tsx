import { type ReactElement, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ChatStatusBar } from "@/components/chat/chat-states";
import { useChatScroll } from "@/components/chat/hooks/use-chat-scroll";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { firstName } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useCurrentCompany,
  useCurrentUser,
  useLookups,
  useSyncStatus,
  useWorkspaceActions,
} from "@/store";
import type { Conversation, Message } from "@/types";
import type { OutboundChannel } from "./channel-switch";
import { quickReplies } from "./quick-replies";
import { firstUnreadId, replyChannel } from "./selectors";
import { ThreadComposer } from "./thread-composer";
import { ThreadHeader } from "./thread-header";
import { ThreadMessages } from "./thread-messages";
import { useCustomerContext } from "./use-customer-context";
import { useReplySimulation } from "./use-reply-simulation";

export interface ThreadPaneProps {
  conversation: Conversation;
  draft: string;
  onDraftChange: (draft: string) => void;
  single: boolean;
  contextOpen: boolean;
  contextMode: "pane" | "sheet";
  onToggleContext: () => void;
  className?: string;
}

/**
 * One conversation: header, the coss chat thread and the composer. Mount it
 * keyed by conversation — its transient state (unread divider, channel,
 * pending reply) belongs to the thread it opened with.
 */
export function ThreadPane({
  conversation,
  draft,
  onDraftChange,
  single,
  contextOpen,
  contextMode,
  onToggleContext,
  className,
}: ThreadPaneProps): ReactElement {
  const actions = useWorkspaceActions();
  const lookups = useLookups();
  const company = useCurrentCompany();
  const user = useCurrentUser();
  const sync = useSyncStatus();
  const offline = sync.state === "disconnected" || sync.state === "pending";
  // A billing suspension pauses texting too (its state reads "disconnected"): the story is the pause, not a lost connection.
  const paused = sync.paused;
  const customer = lookups.customer(conversation.customerId);
  const name = customer?.name ?? "Unknown contact";

  const [channel, setChannel] = useState<OutboundChannel>(() => replyChannel(conversation));
  // Snapshots from the moment the thread opened (it is marked read right after).
  const [unreadCount] = useState(conversation.unreadCount);
  const [unreadFrom, setUnreadFrom] = useState(() => firstUnreadId(conversation.messages, conversation.unreadCount));
  const [initialIds] = useState<ReadonlySet<string>>(() => new Set(conversation.messages.map((m) => m.id)));

  const conversationId = conversation.id;
  useEffect(() => {
    if (conversation.unreadCount > 0) actions.markConversationRead(conversationId);
  }, [actions, conversationId, conversation.unreadCount]);

  const reply = useReplySimulation(conversationId, !offline, (body) =>
    actions.receiveMessage(conversationId, body, { read: true }),
  );
  const scroll = useChatScroll({
    itemCount: conversation.messages.length + (reply.typing ? 1 : 0),
    layoutKey: conversationId,
  });

  const now = useNow(60_000);
  const { nextAppointment, latestEstimate, lastJob } = useCustomerContext(customer?.id, now);
  const replies = useMemo(
    () =>
      quickReplies({
        customerName: name,
        companyName: company.name,
        senderName: user.name,
        techName: lookups.member(nextAppointment?.assigneeIds[0])?.name,
        appointment: nextAppointment,
        estimate: latestEstimate,
        lastJob,
      }),
    [name, company.name, user.name, lookups, nextAppointment, latestEstimate, lastJob],
  );

  const send = (text: string): void => {
    // Your own message always comes into view, even from further up the thread.
    scroll.atBottomRef.current = true;
    actions.sendMessage(conversationId, text, channel);
    setUnreadFrom(undefined);
    reply.afterSend(conversation.messages.length + 1, text);
  };

  const retry = (message: Message): void => {
    actions.sendMessage(conversationId, message.body, message.channel === "email" ? "email" : "sms");
  };

  return (
    <div className={cn("flex min-h-0 min-w-0 flex-col bg-card", className)} data-testid="inbox-thread">
      <ThreadHeader
        channel={channel}
        contextMode={contextMode}
        contextOpen={contextOpen}
        conversation={conversation}
        customer={customer}
        onChannelChange={setChannel}
        onToggleContext={onToggleContext}
        onToggleStar={() => actions.toggleConversationStar(conversationId)}
        single={single}
      />
      <ThreadMessages
        conversation={conversation}
        customerName={name}
        initialIds={initialIds}
        scroll={scroll}
        offline={offline}
        onRetry={retry}
        paused={paused}
        typing={reply.typing}
        unreadCount={unreadCount}
        unreadFrom={unreadFrom}
      />
      {paused ? (
        // Reactivating is the admin's call (the workspace banner links to it), so there is nothing to press here.
        <ChatStatusBar
          description="Replies are saved and go out once it's reactivated."
          title="Texts are paused while the workspace is suspended"
        />
      ) : (
        offline && (
          <ChatStatusBar
            action={
              <Button render={<Link to={paths.app.settingsTab("integrations")} />} size="xs" variant="outline">
                Reconnect
              </Button>
            }
            description="Replies are saved and go out once it reconnects."
            title="GoHighLevel is disconnected"
          />
        )
      )}
      <div className="shrink-0 px-3 pt-1 pb-3 sm:px-4 sm:pb-4">
        <div className="mx-auto w-full max-w-3xl">
          <ThreadComposer
            channel={channel}
            customerFirstName={firstName(name)}
            draft={draft}
            onChannelChange={setChannel}
            onDraftChange={onDraftChange}
            onSend={send}
            replies={replies}
            showChannel={single}
          />
        </div>
      </div>
    </div>
  );
}

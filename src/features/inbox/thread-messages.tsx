import { MessageSquareDashedIcon } from "lucide-react";
import { Fragment, type ReactElement, useMemo } from "react";
import { ChatConversation } from "@/components/chat/chat-conversation";
import { ChatDatePill } from "@/components/chat/chat-date-pill";
import { ChatEmptyState } from "@/components/chat/chat-states";
import { ChatTypingIndicator } from "@/components/chat/chat-typing-indicator";
import { ChatUnreadDivider } from "@/components/chat/chat-unread-divider";
import type { ChatScrollController } from "@/components/chat/hooks/use-chat-scroll";
import { firstName, plural } from "@/lib/format";
import { useCurrentUser, useLookups } from "@/store";
import type { Conversation, Message } from "@/types";
import { MessageItem } from "./message-item";
import { threadDays } from "./selectors";

export interface ThreadMessagesProps {
  conversation: Conversation;
  customerName: string;
  /** From `useChatScroll` — owned by the thread so a send can bring the latest message into view. */
  scroll: ChatScrollController;
  /** The first message under the "new messages" divider. */
  unreadFrom?: string;
  unreadCount: number;
  /** Messages already there when the thread opened: they don't play the entrance. */
  initialIds: ReadonlySet<string>;
  typing: boolean;
  offline: boolean;
  /** The workspace is suspended: queued texts wait for reactivation, not for a reconnect. */
  paused: boolean;
  onRetry: (message: Message) => void;
}

export function ThreadMessages({
  conversation,
  customerName,
  scroll,
  unreadFrom,
  unreadCount,
  initialIds,
  typing,
  offline,
  paused,
  onRetry,
}: ThreadMessagesProps): ReactElement {
  const lookups = useLookups();
  const userId = useCurrentUser().id;
  const { messages } = conversation;
  const days = useMemo(() => threadDays(messages, unreadFrom), [messages, unreadFrom]);
  const lastOutboundId = useMemo(() => messages.findLast((m) => m.direction === "outbound")?.id, [messages]);

  return (
    <ChatConversation
      className="bg-card"
      // A short thread sits on the composer, the way a conversation grows, rather than under the header.
      contentClassName="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-end px-4 pb-5 sm:px-6"
      jumpLabel="Jump to latest"
      label={`Conversation with ${customerName}`}
      scroll={scroll}
    >
      {messages.length === 0 ? (
        <div className="my-auto">
          <ChatEmptyState
            description={`Say hello. ${firstName(customerName)} gets it as a text from your GoHighLevel number.`}
            icon={<MessageSquareDashedIcon aria-hidden="true" />}
            title="No messages yet"
          />
        </div>
      ) : (
        days.map((day) => (
          <section aria-label={day.label} className="relative flex flex-col pt-4" key={day.key}>
            <ChatDatePill className="nums">{day.label}</ChatDatePill>
            {day.items.map((item) => {
              const { message } = item;
              const teammate = message.authorId && message.authorId !== userId ? lookups.member(message.authorId) : undefined;
              return (
                <Fragment key={message.id}>
                  {message.id === unreadFrom && (
                    <ChatUnreadDivider className="mt-5 mb-0">
                      {plural(unreadCount, "new message")}
                    </ChatUnreadDivider>
                  )}
                  <MessageItem
                    animate={!initialIds.has(message.id)}
                    author={teammate?.name}
                    item={item}
                    offline={offline}
                    onRetry={onRetry}
                    paused={paused}
                    showStatusText={message.id === lastOutboundId}
                  />
                </Fragment>
              );
            })}
          </section>
        ))
      )}
      <ChatTypingIndicator
        className="pt-4"
        label={`${firstName(customerName)} is typing…`}
        visible={typing}
      />
    </ChatConversation>
  );
}

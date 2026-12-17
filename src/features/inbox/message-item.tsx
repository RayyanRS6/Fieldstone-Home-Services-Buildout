import {
  ClockIcon,
  MailIcon,
  PhoneIncomingIcon,
  PhoneMissedIcon,
  PhoneOutgoingIcon,
  RotateCwIcon,
  ZapIcon,
} from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ChatCollapsibleMessage } from "@/components/chat/chat-collapsible-message";
import { ChatDeliveryIndicator } from "@/components/chat/chat-delivery-indicator";
import {
  ChatMessageContent,
  ChatMessageFooter,
  ChatMessageHeader,
  ChatMessageLayout,
} from "@/components/chat/chat-message-layout";
import { ChatMessageBubble } from "@/components/chat/chat-message-bubble";
import { Button } from "@/components/ui/button";
import { time } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Message } from "@/types";
import { callParts, emailParts, type ThreadItem } from "./selectors";

type DeliveryStatus = NonNullable<Message["status"]>;

const STATUS_LABEL: Record<DeliveryStatus, string> = {
  sending: "Sending…",
  sent: "Sent",
  delivered: "Delivered",
  read: "Read",
  failed: "Not delivered",
};

/** Texts longer than this fold behind "Show more" (emails mostly). */
const PREVIEW_LENGTH = 360;

export interface MessageItemProps {
  item: ThreadItem;
  /** A teammate's name over their own messages — omitted for the signed-in user. */
  author?: string;
  /** Plays the coss bubble entrance: only for messages that arrive while the thread is open. */
  animate: boolean;
  /** The newest outbound message spells its delivery state out ("Delivered", "Read"). */
  showStatusText: boolean;
  /** GoHighLevel is down: a failed message is queued rather than lost. */
  offline: boolean;
  /** The workspace is suspended: a queued message waits for reactivation, not for a reconnect. */
  paused: boolean;
  onRetry: (message: Message) => void;
}

export function MessageItem({
  item,
  author,
  animate,
  showStatusText,
  offline,
  paused,
  onRetry,
}: MessageItemProps): ReactElement {
  const { message, grouped, lastInGroup } = item;
  const outgoing = message.direction === "outbound";
  const side = outgoing ? "outgoing" : "incoming";
  const header = grouped ? null : message.automated ? (
    <AutomationLabel workflowName={message.workflowName} />
  ) : outgoing && author ? (
    author
  ) : null;

  return (
    <ChatMessageLayout
      align={outgoing ? "end" : "start"}
      className={grouped ? "mt-1" : "mt-4"}
      data-message-id={message.id}
      data-testid="inbox-message"
    >
      {header && <ChatMessageHeader>{header}</ChatMessageHeader>}
      <ChatMessageContent>
        <div className={cn("flex w-full min-w-0 items-center gap-2", outgoing && "flex-row-reverse")}>
          <div className="relative min-w-0 max-w-[83%] shrink">
            <ChatMessageBubble
              animateEntrance={animate}
              className={cn(
                message.automated && "border border-foreground/16 border-dashed bg-transparent dark:border-foreground/22",
              )}
              data-automated={message.automated || undefined}
              firstInGroup={!grouped}
              side={side}
            >
              <MessageBody message={message} side={side} />
            </ChatMessageBubble>
          </div>
        </div>
        {(lastInGroup || message.status === "failed" || message.status === "sending") && (
          <MessageFooter
            message={message}
            offline={offline}
            onRetry={onRetry}
            paused={paused}
            showStatusText={showStatusText}
          />
        )}
      </ChatMessageContent>
    </ChatMessageLayout>
  );
}

/** "⚡ Automation · Instant lead response" — a GoHighLevel workflow wrote this, linked to the automations. */
function AutomationLabel({ workflowName }: { workflowName?: string }): ReactElement {
  return (
    <Link
      className="inline-flex items-center gap-1 rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      title="Sent by a GoHighLevel workflow"
      to={paths.app.automations}
    >
      <ZapIcon aria-hidden="true" className="size-3" />
      <span>Automation</span>
      {workflowName && (
        <>
          <span aria-hidden="true">·</span>
          <span className="truncate">{workflowName}</span>
        </>
      )}
    </Link>
  );
}

function MessageBody({ message, side }: { message: Message; side: "incoming" | "outgoing" }): ReactElement {
  if (message.channel === "call") return <CallBody message={message} />;
  if (message.channel === "email") {
    const { subject, body } = emailParts(message.body);
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        {subject && <p className="m-0 font-semibold text-sm leading-5">{subject}</p>}
        <MessageText side={side} text={body} />
      </div>
    );
  }
  return <MessageText side={side} text={message.body} />;
}

function MessageText({ text, side }: { text: string; side: "incoming" | "outgoing" }): ReactElement {
  return (
    <ChatCollapsibleMessage
      maxPreviewLength={PREVIEW_LENGTH}
      showLessLabel="Show less"
      showMoreLabel="Show more"
      side={side}
      text={text}
    />
  );
}

function CallBody({ message }: { message: Message }): ReactElement {
  const { title, transcript } = callParts(message.body);
  const missed = /missed/i.test(title);
  const Icon = missed ? PhoneMissedIcon : message.direction === "outbound" ? PhoneOutgoingIcon : PhoneIncomingIcon;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="m-0 flex items-center gap-1.5 font-medium text-sm leading-5">
        <Icon aria-hidden="true" className={cn("size-4 shrink-0", missed ? "text-destructive" : "text-muted-foreground")} />
        {title}
      </p>
      {transcript && <p className="m-0 whitespace-pre-wrap break-words text-sm leading-[1.55]">“{transcript}”</p>}
    </div>
  );
}

function MessageFooter({
  message,
  showStatusText,
  offline,
  paused,
  onRetry,
}: {
  message: Message;
  showStatusText: boolean;
  offline: boolean;
  paused: boolean;
  onRetry: (message: Message) => void;
}): ReactElement {
  const status = message.direction === "outbound" ? message.status : undefined;
  // While GoHighLevel is down a failed send is waiting, not lost: "Queued", never an error.
  const queued = status === "failed" && offline;
  const failed = status === "failed" && !offline;
  return (
    <ChatMessageFooter className={cn("gap-1", failed && "text-destructive-foreground")}>
      <time className="nums" dateTime={message.at}>
        {time(message.at)}
      </time>
      {message.channel === "email" && (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <MailIcon aria-hidden="true" className="size-3" />
            Email
          </span>
        </>
      )}
      {queued && (
        <span className="ms-0.5 inline-flex items-center gap-1">
          <ClockIcon aria-hidden="true" className="size-3 text-warning" />
          {paused ? "Queued · sends once the workspace is reactivated" : "Queued · sends when GoHighLevel reconnects"}
        </span>
      )}
      {failed && (
        <span className="ms-0.5 inline-flex items-center gap-1">
          <ChatDeliveryIndicator label={STATUS_LABEL.failed} status="failed" />
          {STATUS_LABEL.failed}
          <Button
            className="h-auto px-1 py-0 font-medium text-[.625rem] text-destructive-foreground"
            onClick={() => onRetry(message)}
            size="xs"
            variant="ghost"
          >
            <RotateCwIcon aria-hidden="true" className="size-3" />
            Retry
          </Button>
        </span>
      )}
      {status && status !== "failed" && (
        <span className="ms-0.5 inline-flex items-center gap-1">
          <ChatDeliveryIndicator label={STATUS_LABEL[status]} status={status} />
          {showStatusText && <span>{STATUS_LABEL[status]}</span>}
        </span>
      )}
    </ChatMessageFooter>
  );
}

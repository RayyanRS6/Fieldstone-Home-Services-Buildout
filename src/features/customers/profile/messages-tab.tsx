import { MessageSquarePlusIcon, MessagesSquareIcon } from "lucide-react";
import { Fragment, type ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ChatBubble } from "@/components/chat/chat-bubble";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { CHANNEL } from "@/data/labels";
import { CardLink } from "@/features/dashboard/card-parts";
import { dayLabel, plural, relativeTime, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { Conversation, Customer, Message } from "@/types";
import { callName } from "../selectors";

/** The tail of the thread shown here; the inbox has the rest. */
const RECENT = 8;

function sameDay(a: string, b: string): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

/** "Yesterday" reads "yesterday" mid-sentence; "2h ago" and "Nov 12" stay as they are. */
function inSentence(relative: string): string {
  return relative === "Yesterday" || relative === "Tomorrow" ? relative.toLowerCase() : relative;
}

function MessageMeta({ message, customer }: { message: Message; customer: Customer }): ReactElement {
  const lookups = useLookups();
  const who =
    message.direction === "inbound"
      ? callName(customer)
      : message.automated
        ? `Workflow · ${message.workflowName ?? "GoHighLevel"}`
        : (lookups.member(message.authorId)?.name ?? "The office");
  return (
    <span className="px-1 text-[11px] text-muted-foreground leading-4">
      <span className="nums">{time(message.at)}</span> · {CHANNEL[message.channel]} · {who}
      {message.status === "failed" && <span className="text-destructive-foreground"> · Not delivered</span>}
    </span>
  );
}

export interface MessagesTabProps {
  customer: Customer;
  conversation: Conversation | undefined;
  now: number;
}

/** The latest of the customer's thread as compact bubbles, with the way into the inbox. */
export function MessagesTab({ customer, conversation, now }: MessagesTabProps): ReactElement {
  const inbox = paths.app.inboxFor(customer.id);
  const messages = conversation?.messages.filter((message) => Date.parse(message.at) <= now) ?? [];

  if (!conversation || messages.length === 0) {
    return (
      <SectionCard title="Messages">
        <EmptyState
          action={
            <Button render={<Link to={inbox} />} size="sm" variant="outline">
              <MessageSquarePlusIcon aria-hidden="true" />
              Send a message
            </Button>
          }
          compact
          description={`Texts, emails and calls with ${callName(customer)} — from the office or GoHighLevel workflows — show up here.`}
          icon={MessagesSquareIcon}
          title="No messages yet"
        />
      </SectionCard>
    );
  }

  const recent = messages.slice(-RECENT);
  const earlier = messages.length - recent.length;

  return (
    <SectionCard
      action={<CardLink to={inbox}>Open in inbox</CardLink>}
      contentClassName="flex flex-col gap-4"
      description={`${CHANNEL[conversation.channel]} · ${plural(messages.length, "message")} · last one ${inSentence(relativeTime(conversation.lastMessageAt))}`}
      title="Conversation"
    >
      {earlier > 0 && (
        <Link
          className="self-center rounded-full border px-3 py-1 text-muted-foreground text-xs outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          to={inbox}
        >
          {plural(earlier, "earlier message")} in the inbox
        </Link>
      )}
      <ol aria-label={`Latest messages with ${customer.name}`} className="flex flex-col gap-3">
        {recent.map((message, index) => {
          const outbound = message.direction === "outbound";
          const newDay = index === 0 || !sameDay(recent[index - 1].at, message.at);
          return (
            <Fragment key={message.id}>
              {newDay && (
                <li className="flex justify-center pt-1">
                  <span className="text-[11px] text-muted-foreground">{dayLabel(message.at)}</span>
                </li>
              )}
              <li className={cn("flex flex-col gap-1", outbound ? "items-end" : "items-start")}>
                <ChatBubble
                  align={outbound ? "end" : "start"}
                  className="max-w-[min(85%,32rem)] whitespace-pre-line text-pretty text-sm leading-5"
                  variant={outbound ? "default" : "muted"}
                >
                  {message.body}
                </ChatBubble>
                <MessageMeta customer={customer} message={message} />
              </li>
            </Fragment>
          );
        })}
      </ol>
    </SectionCard>
  );
}

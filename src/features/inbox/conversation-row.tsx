import { BotIcon, MailIcon, MessageSquareIcon, PhoneIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { memo, type ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { PersonAvatar } from "@/components/shared/person";
import { CHANNEL } from "@/data/labels";
import { firstName, number, relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups } from "@/store";
import type { Channel, Message } from "@/types";
import { previewText, snippetAround } from "./selectors";
import { StarButton } from "./star-button";
import type { InboxRow } from "./use-inbox-list";

const CHANNEL_ICON: Record<Channel, typeof MailIcon> = {
  sms: MessageSquareIcon,
  email: MailIcon,
  call: PhoneIcon,
};

/** Re-sorting rows glide to their new place (ease-out-quint, 250 ms). */
const LAYOUT_TRANSITION = { duration: 0.25, ease: [0.22, 1, 0.36, 1] } as const;

export interface ConversationRowProps {
  row: InboxRow;
  selected: boolean;
  userId: string;
  /** The search text, marked in a matching message's preview. */
  highlight: string;
  /** The list's clock: a new tick re-renders the row so "12m ago" stays true. */
  now: number;
  onToggleStar: (conversationId: string) => void;
}

/** Memoised: typing in the composer re-renders the page, not twenty rows. */
export const ConversationRow = memo(function ConversationRow({
  row,
  selected,
  userId,
  highlight,
  onToggleStar,
}: ConversationRowProps): ReactElement {
  const reduceMotion = useReducedMotion();
  const { conversation, customer } = row;
  const name = customer?.name ?? "Unknown contact";
  const shown = row.match ?? row.last;
  const unread = conversation.unreadCount > 0;
  const ChannelIcon = CHANNEL_ICON[shown?.channel ?? conversation.channel];

  return (
    <motion.li
      className="group/item relative"
      data-testid="inbox-row"
      layout={reduceMotion ? false : "position"}
      transition={LAYOUT_TRANSITION}
    >
      <Link
        aria-current={selected ? "page" : undefined}
        className={cn(
          "flex min-h-[4.25rem] items-center gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          selected ? "bg-accent" : "hover:bg-accent/60",
        )}
        data-unread={unread || undefined}
        to={paths.app.conversation(conversation.id)}
      >
        <PersonAvatar hue={customer?.hue} initials={customer?.initials} name={name} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className={cn("truncate text-sm leading-5", unread ? "font-semibold" : "font-medium")}>{name}</span>
            <span className="ms-auto flex shrink-0 items-center gap-1 text-muted-foreground text-xs leading-4">
              <ChannelIcon aria-hidden="true" className="size-3" />
              <span className="sr-only">{CHANNEL[shown?.channel ?? conversation.channel]},</span>
              <time className="nums" dateTime={conversation.lastMessageAt}>
                {relativeTime(conversation.lastMessageAt)}
              </time>
            </span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 pe-7">
            {shown ? (
              <Preview
                highlight={row.match ? highlight : ""}
                message={shown}
                unread={unread}
                userId={userId}
              />
            ) : (
              <span className="truncate text-muted-foreground text-xs leading-5">No messages yet</span>
            )}
            {unread && (
              <span className="nums ms-auto inline-flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full bg-foreground px-1.5 font-semibold text-[0.6875rem] text-background leading-none">
                {number(conversation.unreadCount)}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </span>
        </span>
      </Link>
      <StarButton
        className={cn(
          "absolute end-2.5 bottom-2 transition-opacity",
          !conversation.starred &&
            "opacity-0 focus-visible:opacity-100 group-focus-within/item:opacity-100 group-hover/item:opacity-100 pointer-coarse:hidden",
        )}
        name={name}
        onToggle={() => onToggleStar(conversation.id)}
        size="icon-xs"
        starred={conversation.starred}
      />
    </motion.li>
  );
});

/** "You: …" for your own messages, a teammate's first name for theirs, a bot for workflows. */
function Preview({
  message,
  unread,
  userId,
  highlight,
}: {
  message: Message;
  unread: boolean;
  userId: string;
  highlight: string;
}): ReactElement {
  const lookups = useLookups();
  const snippet = highlight ? snippetAround(message.body, highlight) : undefined;
  const outbound = message.direction === "outbound";
  const prefix =
    outbound && !message.automated
      ? message.authorId === userId || !message.authorId
        ? "You"
        : firstName(lookups.member(message.authorId)?.name ?? "Team")
      : undefined;
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1 text-xs leading-5",
        unread ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {message.automated && (
        <>
          <BotIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="sr-only">Automation:</span>
        </>
      )}
      <span className="truncate">
        {prefix && <span className="text-muted-foreground">{prefix}: </span>}
        {snippet ? (
          <>
            {snippet.before}
            <mark className="rounded-[3px] bg-warning/24 px-px text-foreground">{snippet.match}</mark>
            {snippet.after}
          </>
        ) : (
          previewText(message)
        )}
      </span>
    </span>
  );
}

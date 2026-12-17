/**
 * Pure helpers for the inbox: ordering and filtering conversations, reading
 * email / call messages, and shaping a thread into days and sender groups.
 */
import { format, parseISO } from "date-fns";
import { dayLabel } from "@/lib/format";
import type { Channel, Conversation, Message } from "@/types";

export type InboxSegment = "all" | "unread" | "starred" | "mine";

/** Newest activity first. */
export function sortByActivity(conversations: readonly Conversation[]): Conversation[] {
  return [...conversations].sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
}

export function inSegment(conversation: Conversation, segment: InboxSegment, userId: string): boolean {
  switch (segment) {
    case "unread":
      return conversation.unreadCount > 0;
    case "starred":
      return conversation.starred;
    case "mine":
      return conversation.assigneeId === userId;
    default:
      return true;
  }
}

export interface SearchMatch {
  /** The newest message that contains the query, when the customer's name does not. */
  message?: Message;
}

/** Matches a customer's name, then the text of their messages (newest first). Undefined = no match. */
export function matchConversation(
  conversation: Conversation,
  customerName: string,
  needle: string,
): SearchMatch | undefined {
  if (!needle) return {};
  if (customerName.toLowerCase().includes(needle)) return {};
  for (let i = conversation.messages.length - 1; i >= 0; i--) {
    const message = conversation.messages[i];
    if (message.body.toLowerCase().includes(needle)) return { message };
  }
  return undefined;
}

/* ── message bodies ─────────────────────────────────────────────────────── */

export interface EmailParts {
  subject?: string;
  body: string;
}

/** GoHighLevel stores an email's subject as its first line: "Subject: …". */
export function emailParts(body: string): EmailParts {
  const match = /^Subject:[ \t]*([^\n]+)\n*([\s\S]*)$/.exec(body);
  return match ? { subject: match[1].trim(), body: match[2].trim() } : { body };
}

export interface CallParts {
  /** "Missed call · voicemail (0:24)" */
  title: string;
  /** The voicemail transcript, without its quotes. */
  transcript?: string;
}

export function callParts(body: string): CallParts {
  const at = body.indexOf(": ");
  if (at < 0) return { title: body };
  const transcript = body
    .slice(at + 2)
    .trim()
    .replace(/^[“"]|[”"]$/g, "");
  return { title: body.slice(0, at), transcript: transcript || undefined };
}

/** One line for the conversation list. */
export function previewText(message: Message): string {
  if (message.channel === "call") return callParts(message.body).title;
  const text = message.channel === "email" ? (emailParts(message.body).subject ?? emailParts(message.body).body) : message.body;
  return text.replace(/\s+/g, " ").trim();
}

export interface Snippet {
  before: string;
  match: string;
  after: string;
}

/**
 * A one-line window on a message that opens a few words before the search
 * match, so the match is still visible when the row truncates.
 */
export function snippetAround(text: string, needle: string, lead = 14): Snippet | undefined {
  const flat = text.replace(/\s+/g, " ").trim();
  const at = needle ? flat.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (at < 0) return undefined;
  let start = Math.max(0, at - lead);
  const space = flat.indexOf(" ", start);
  if (start > 0 && space > -1 && space < at) start = space + 1;
  return {
    before: `${start > 0 ? "…" : ""}${flat.slice(start, at)}`,
    match: flat.slice(at, at + needle.length),
    after: flat.slice(at + needle.length),
  };
}

/** The channel a new message goes out on: email threads answer by email, everything else by text. */
export function replyChannel(conversation: Conversation): Exclude<Channel, "call"> {
  return conversation.channel === "email" ? "email" : "sms";
}

/* ── thread shape ───────────────────────────────────────────────────────── */

export interface ThreadItem {
  message: Message;
  /** Continues the previous bubble's group (same sender, minutes apart). */
  grouped: boolean;
  /** Ends its group: the time and delivery state print under it. */
  lastInGroup: boolean;
}

export interface ThreadDay {
  key: string;
  /** "Today" · "Yesterday" · "Wed, Dec 3" */
  label: string;
  items: ThreadItem[];
}

const GROUP_GAP_MS = 10 * 60_000;

function senderKey(message: Message): string {
  if (message.direction === "inbound") return "customer";
  if (message.automated) return `workflow:${message.workflowName ?? ""}`;
  return `member:${message.authorId ?? ""}`;
}

/**
 * Days, each with its messages grouped the way chat apps do: consecutive
 * messages from the same sender on the same channel, under ten minutes apart,
 * share one bubble stack. `breakBefore` starts a new group at a message (the
 * first unread one, under its divider).
 */
export function threadDays(messages: readonly Message[], breakBefore?: string): ThreadDay[] {
  const days: ThreadDay[] = [];
  for (const message of messages) {
    const key = format(parseISO(message.at), "yyyy-MM-dd");
    let day = days.at(-1);
    if (!day || day.key !== key) {
      day = { key, label: dayLabel(message.at), items: [] };
      days.push(day);
    }
    const previous = day.items.at(-1);
    const grouped =
      previous !== undefined &&
      message.id !== breakBefore &&
      message.channel !== "call" &&
      previous.message.channel === message.channel &&
      senderKey(previous.message) === senderKey(message) &&
      Date.parse(message.at) - Date.parse(previous.message.at) < GROUP_GAP_MS;
    if (grouped && previous) previous.lastInGroup = false;
    day.items.push({ message, grouped, lastInGroup: true });
  }
  return days;
}

/** The first of the last `unread` inbound messages — where the "new messages" divider goes. */
export function firstUnreadId(messages: readonly Message[], unread: number): string | undefined {
  if (unread <= 0) return undefined;
  let seen = 0;
  let first: string | undefined;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].direction !== "inbound") continue;
    first = messages[i].id;
    seen += 1;
    if (seen === unread) break;
  }
  return first;
}

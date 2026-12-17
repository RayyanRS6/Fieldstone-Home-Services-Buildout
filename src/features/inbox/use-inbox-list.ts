import { useMemo } from "react";
import { useCurrentUser, useLookups, useWorkspaceSlice } from "@/store";
import type { Conversation, Customer, Message } from "@/types";
import { type InboxSegment, inSegment, matchConversation, sortByActivity } from "./selectors";

export interface InboxRow {
  conversation: Conversation;
  customer?: Customer;
  /** The newest message — what the row previews. */
  last?: Message;
  /** While searching: the newest message containing the query, previewed instead. */
  match?: Message;
}

export interface InboxList {
  rows: InboxRow[];
  counts: Record<InboxSegment, number>;
  /** Conversations with unread messages (the sidebar's count). */
  unread: number;
  /** The conversation with the latest activity, whatever the filters. */
  newestId?: string;
}

/**
 * The conversation list: newest activity first, narrowed to a segment and a
 * search. The open conversation stays listed even once it leaves its segment
 * (opening an unread thread reads it) so the row never vanishes under the cursor.
 */
export function useInboxList(segment: InboxSegment, query: string, selectedId?: string): InboxList {
  const conversations = useWorkspaceSlice("conversations");
  const lookups = useLookups();
  const userId = useCurrentUser().id;

  const sorted = useMemo(() => sortByActivity(conversations), [conversations]);

  const counts = useMemo(() => {
    const result: Record<InboxSegment, number> = { all: sorted.length, unread: 0, starred: 0, mine: 0 };
    for (const conversation of sorted) {
      if (inSegment(conversation, "unread", userId)) result.unread += 1;
      if (inSegment(conversation, "starred", userId)) result.starred += 1;
      if (inSegment(conversation, "mine", userId)) result.mine += 1;
    }
    return result;
  }, [sorted, userId]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sorted.flatMap((conversation): InboxRow[] => {
      if (conversation.id !== selectedId && !inSegment(conversation, segment, userId)) return [];
      const customer = lookups.customer(conversation.customerId);
      const found = matchConversation(conversation, customer?.name ?? "", needle);
      if (!found) return [];
      return [{ conversation, customer, last: conversation.messages.at(-1), match: found.message }];
    });
  }, [sorted, segment, query, userId, lookups, selectedId]);

  const newestId = sorted[0]?.id;
  return useMemo(() => ({ rows, counts, unread: counts.unread, newestId }), [rows, counts, newestId]);
}

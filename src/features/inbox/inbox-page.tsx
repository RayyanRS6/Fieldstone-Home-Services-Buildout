import { type ReactElement, type ReactNode, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { linkParams, paths } from "@/app/paths";
import { useCrumb } from "@/components/shell/crumbs";
import { NewLeadSheet } from "@/features/leads/new-lead-sheet";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useLookups, useSyncStatus, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import { ContextPane, ContextSheet } from "./context-pane";
import { ConversationList } from "./conversation-list";
import { GhlPendingState, NoThreadState, ThreadNotFound } from "./inbox-states";
import { NewConversationSheet } from "./new-conversation-sheet";
import type { InboxSegment } from "./selectors";
import { ThreadPane } from "./thread-pane";
import { useInboxList } from "./use-inbox-list";
import { type InboxLayout, useSurfaceLayout } from "./use-surface-layout";

/** The list column: the whole screen on a phone, 18rem beside a thread, 20rem with the details column too. */
const LIST_WIDTH: Record<InboxLayout, string> = {
  single: "flex-1",
  split: "w-72 shrink-0 border-e",
  full: "w-80 shrink-0 border-e",
};

/**
 * The inbox: GoHighLevel conversations, two-way. A full-height tool — list,
 * thread and customer details side by side when there is room, one at a time
 * on a phone (/app/inbox is the list, /app/inbox/:id the thread).
 */
export default function InboxPage(): ReactElement {
  const sync = useSyncStatus();
  const pending = sync.state === "pending";
  const { ref, layout } = useSurfaceLayout();
  useCustomerDeepLink(pending);

  return (
    // Same gutters as `Page`, flush on phones where the inbox is the whole screen.
    <div className="h-shell min-h-96 w-full md:p-6 lg:px-8">
      <div
        className="flex size-full min-h-0 overflow-hidden bg-card md:rounded-2xl md:border md:shadow-xs/5 md:not-dark:bg-clip-padding"
        data-layout={layout}
        data-testid="inbox-surface"
        ref={ref}
      >
        {pending ? <GhlPendingState /> : layout && <InboxPanes layout={layout} />}
      </div>
    </div>
  );
}

/**
 * /app/inbox?customer=<id> opens that customer's thread — creating it if they
 * have never talked — then settles on /app/inbox/<conversationId>.
 */
function useCustomerDeepLink(pending: boolean): void {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const actions = useWorkspaceActions();
  const lookups = useLookups();
  const customerId = params.get(linkParams.customer);

  useEffect(() => {
    if (!customerId) return;
    const customer = lookups.customer(customerId);
    if (pending || !customer) {
      if (!pending) notify.warning("Customer not found", "They may have been removed from GoHighLevel.");
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete(linkParams.customer);
          return next;
        },
        { replace: true },
      );
      return;
    }
    const conversation = actions.openConversation(customer.id);
    navigate(paths.app.conversation(conversation.id), { replace: true });
  }, [customerId, pending, lookups, actions, navigate, setParams]);
}

function InboxPanes({ layout }: { layout: InboxLayout }): ReactElement {
  const { conversationId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const conversations = useWorkspaceSlice("conversations");
  const lookups = useLookups();

  const [segment, setSegment] = useState<InboxSegment>("all");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [paneOpen, setPaneOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [newLeadOpen, setNewLeadOpen] = useState(false);

  const list = useInboxList(segment, query, conversationId);
  const selected = useMemo(
    () => (conversationId ? conversations.find((c) => c.id === conversationId) : undefined),
    [conversations, conversationId],
  );
  const customer = lookups.customer(selected?.customerId);
  useCrumb(conversationId ? customer?.name : undefined);

  // With room for two panes, never show an empty thread: open the newest conversation.
  const { newestId } = list;
  const deepLinking = params.has(linkParams.customer);
  useEffect(() => {
    if (layout === "single" || conversationId || deepLinking || !newestId) return;
    navigate(paths.app.conversation(newestId), { replace: true });
  }, [layout, conversationId, deepLinking, newestId, navigate]);

  const single = layout === "single";
  const contextMode = layout === "full" ? "pane" : "sheet";
  const showList = !single || !conversationId;
  const showThread = !single || Boolean(conversationId);

  let thread: ReactNode = null;
  if (selected) {
    thread = (
      <ThreadPane
        className={cn("flex-1", single && "motion-safe:animate-[enter_240ms_var(--ease-out-quint)_backwards]")}
        contextMode={contextMode}
        contextOpen={contextMode === "pane" ? paneOpen : sheetOpen}
        conversation={selected}
        draft={drafts[selected.id] ?? ""}
        key={selected.id}
        onDraftChange={(draft) => setDrafts((current) => ({ ...current, [selected.id]: draft }))}
        onToggleContext={() => (contextMode === "pane" ? setPaneOpen((open) => !open) : setSheetOpen(true))}
        single={single}
      />
    );
  } else if (showThread) {
    thread = (
      <div className="flex min-w-0 flex-1 flex-col bg-card">
        {conversationId ? (
          <ThreadNotFound />
        ) : list.counts.all > 0 ? null : (
          <NoThreadState onCompose={() => setComposeOpen(true)} />
        )}
      </div>
    );
  }

  return (
    <>
      {showList && (
        <ConversationList
          className={LIST_WIDTH[layout]}
          list={list}
          narrow={layout === "split"}
          onCompose={() => setComposeOpen(true)}
          onQueryChange={setQuery}
          onSegmentChange={setSegment}
          query={query}
          segment={segment}
          selectedId={selected?.id}
        />
      )}
      {thread}
      {contextMode === "pane" && selected && (
        <ContextPane customer={customer} onNewLead={() => setNewLeadOpen(true)} open={paneOpen} />
      )}
      {contextMode === "sheet" && (
        <ContextSheet
          customer={customer}
          onNewLead={() => {
            setSheetOpen(false);
            setNewLeadOpen(true);
          }}
          onOpenChange={setSheetOpen}
          open={sheetOpen}
        />
      )}
      <NewConversationSheet onOpenChange={setComposeOpen} open={composeOpen} />
      <NewLeadSheet defaultCustomerId={customer?.id} onOpenChange={setNewLeadOpen} open={newLeadOpen} />
    </>
  );
}

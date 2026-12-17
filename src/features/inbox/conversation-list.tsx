import { InboxIcon, SearchXIcon, SquarePenIcon } from "lucide-react";
import type { ReactElement } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips, SearchInput } from "@/components/shared/toolbar";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCurrentUser, useWorkspaceActions } from "@/store";
import { ConversationRow } from "./conversation-row";
import { IconButton } from "./icon-button";
import type { InboxSegment } from "./selectors";
import type { InboxList } from "./use-inbox-list";

const SEGMENTS: { value: InboxSegment; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  { value: "starred", label: "Starred" },
  { value: "mine", label: "Mine" },
];

export interface ConversationListProps {
  list: InboxList;
  segment: InboxSegment;
  onSegmentChange: (segment: InboxSegment) => void;
  query: string;
  onQueryChange: (query: string) => void;
  selectedId?: string;
  onCompose: () => void;
  /** The 18rem column of the split layout: no counts on the chips, so all four fit. */
  narrow?: boolean;
  className?: string;
}

export function ConversationList({
  list,
  segment,
  onSegmentChange,
  query,
  onQueryChange,
  selectedId,
  onCompose,
  narrow = false,
  className,
}: ConversationListProps): ReactElement {
  const actions = useWorkspaceActions();
  const userId = useCurrentUser().id;
  // Keeps "12m ago" honest while the inbox stays open.
  const now = useNow(30_000);
  const filtered = query.trim() !== "" || segment !== "all";

  return (
    <div className={cn("flex min-h-0 min-w-0 flex-col", className)} data-testid="inbox-list">
      <div className="flex shrink-0 flex-col gap-3 border-b px-3 pt-3 pb-3 sm:px-4 sm:pt-4">
        <div className="flex min-h-8 items-center gap-2">
          <h1 className="font-semibold text-lg tracking-tight">Inbox</h1>
          {list.unread > 0 && (
            <span className="nums rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground text-xs">
              {number(list.unread)} unread
            </span>
          )}
          <IconButton
            className="ms-auto"
            data-testid="inbox-compose"
            icon={SquarePenIcon}
            label="New conversation"
            onClick={onCompose}
          />
        </div>
        <SearchInput className="w-full sm:w-full" onChange={onQueryChange} placeholder="Search names and messages" value={query} />
        <FilterChips
          className="sm:flex-nowrap"
          onChange={onSegmentChange}
          // "All" goes without a count, and so does every chip of a narrow list: the header already says how
          // many are unread, and four chips with counts do not fit an 18rem column.
          options={SEGMENTS.map((option) =>
            option.value === "all" || narrow ? option : { ...option, count: list.counts[option.value] },
          )}
          value={segment}
        />
      </div>
      {list.rows.length > 0 ? (
        <ScrollArea className="min-h-0 flex-1" scrollFade>
          <ul aria-label="Conversations" className="flex flex-col gap-0.5 p-2">
            {list.rows.map((row) => (
              <ConversationRow
                highlight={query.trim()}
                key={row.conversation.id}
                now={now}
                onToggleStar={actions.toggleConversationStar}
                row={row}
                selected={row.conversation.id === selectedId}
                userId={userId}
              />
            ))}
          </ul>
        </ScrollArea>
      ) : filtered ? (
        <EmptyState
          action={
            <Button
              onClick={() => {
                onQueryChange("");
                onSegmentChange("all");
              }}
              size="sm"
              variant="outline"
            >
              Show all conversations
            </Button>
          }
          className="my-auto"
          compact
          description={query.trim() ? `Nothing matches “${query.trim()}” here.` : "Nothing in this view right now."}
          icon={SearchXIcon}
          title="No conversations"
        />
      ) : (
        <EmptyState
          action={
            <Button onClick={onCompose} size="sm" variant="outline">
              <SquarePenIcon aria-hidden="true" />
              New conversation
            </Button>
          }
          className="my-auto"
          compact
          description="When a customer texts or emails your GoHighLevel number, the thread shows up here."
          icon={InboxIcon}
          title="No conversations yet"
        />
      )}
    </div>
  );
}

import { HistoryIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { EmptyState } from "@/components/shared/empty-state";
import { SyncedHint } from "@/components/shared/ghl";
import { SectionCard } from "@/components/shared/section-card";
import { useSyncStatus } from "@/store";
import { CardScroll } from "./card-parts";
import { useRecentActivity } from "./use-dashboard-metrics";

const LIMIT = 8;

/**
 * One line on where GoHighLevel stands: the last sync, or what is stopping it.
 * Issues that need a person are the "Needs attention" card's to list, not this footer's.
 */
function SyncLine(): ReactElement {
  const sync = useSyncStatus();
  // Suspended: paused on purpose, and reactivating the account (in the admin console) is what resumes it.
  if (sync.paused && sync.state !== "pending") {
    return <span className="block truncate">Sync is paused while the workspace is suspended</span>;
  }
  if (sync.state === "pending" || sync.state === "disconnected") {
    return (
      <span className="flex items-center justify-between gap-3">
        <span className="truncate">
          {sync.state === "pending" ? "GoHighLevel is not connected yet" : "GoHighLevel is disconnected"}
        </span>
        <Link
          className="shrink-0 font-medium text-foreground underline-offset-4 hover:underline"
          to={paths.app.settingsTab("integrations")}
        >
          {sync.state === "pending" ? "Connect" : "Reconnect"}
        </Link>
      </span>
    );
  }
  return <SyncedHint at={sync.lastSyncAt} />;
}

export function ActivityCard({ className }: { className?: string }): ReactElement {
  const items = useRecentActivity(LIMIT);

  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col"
      description="What changed across the business"
      footer={<SyncLine />}
      title="Recent activity"
    >
      {items.length > 0 ? (
        <CardScroll className="-mx-2 max-h-[19rem] flex-1">
          <ActivityFeed className="px-2 py-1" dense items={items} />
        </CardScroll>
      ) : (
        <EmptyState
          className="my-auto"
          compact
          description="New leads, visits, estimates and jobs are logged here as they happen."
          icon={HistoryIcon}
          title="No activity yet"
        />
      )}
    </SectionCard>
  );
}

import { HistoryIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { CardScroll } from "@/features/dashboard/card-parts";
import { firstName } from "@/lib/format";
import { useWorkspaceSlice } from "@/store";
import type { TeamMember } from "@/types";
import { isFieldRole } from "../lib/roles";

const LIMIT = 12;

/** What this person did across the workspace, newest first. */
export function ActivitySection({ member }: { member: TeamMember }): ReactElement {
  const activity = useWorkspaceSlice("activity");
  const items = useMemo(
    () =>
      activity
        .filter((item) => item.actorId === member.id)
        .slice(0, LIMIT)
        .map((item) => ({ ...item, actor: member })),
    [activity, member],
  );

  return (
    <SectionCard contentClassName="flex flex-col" description="Their latest moves in the workspace" title="Recent activity">
      {items.length > 0 ? (
        <CardScroll className="-mx-2 max-h-[22rem] flex-1">
          <ActivityFeed className="px-2 py-1" dense items={items} />
        </CardScroll>
      ) : (
        <EmptyState
          compact
          description={
            isFieldRole(member.role)
              ? `Visits ${firstName(member.name)} completes, jobs they update and leads they move show up here.`
              : `Leads ${firstName(member.name)} adds, visits they book and jobs they invoice show up here.`
          }
          icon={HistoryIcon}
          title="No activity yet"
        />
      )}
    </SectionCard>
  );
}

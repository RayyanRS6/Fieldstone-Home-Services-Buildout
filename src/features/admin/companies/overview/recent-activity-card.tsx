import type { ReactElement } from "react";
import { paths } from "@/app/paths";
import { SectionCard } from "@/components/shared/section-card";
import { CardLink, CardScroll } from "@/features/dashboard/card-parts";
import { usePlatformStore } from "@/store";
import { AuditFeed } from "../audit";

const SHOWN = 8;

/** The newest entries of the platform audit log. */
export function RecentActivityCard({ className }: { className?: string }): ReactElement {
  const auditEvents = usePlatformStore((s) => s.auditEvents);
  return (
    <SectionCard
      action={<CardLink to={paths.admin.activity}>Activity log</CardLink>}
      className={className}
      contentClassName="flex flex-col"
      description="Admin, billing and integration events"
      title="Recent activity"
    >
      {/* The feed's own padding holds the rows' hover fill, so the scroller never overflows sideways. */}
      <CardScroll className="-mx-2 max-h-[26rem] flex-1">
        <AuditFeed className="px-2 py-1" events={auditEvents.slice(0, SHOWN)} />
      </CardScroll>
    </SectionCard>
  );
}

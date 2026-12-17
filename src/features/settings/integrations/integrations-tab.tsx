/**
 * Settings › Integrations — the GoHighLevel integration center. Rendered
 * inside the Settings page's own layout, so it starts with its own heading
 * and sections: Connection · What syncs · Mapping · Conflicts · Sync log,
 * with a sticky "on this page" strip from `xl`.
 */
import { type ReactElement, type ReactNode, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useCurrentCompany, useSyncStatus, useWorkspaceSlice } from "@/store";
import type { GhlConnection } from "@/types";
import { TabBody, TabHeader } from "../shared/tab-header";
import { ConflictsSection } from "./conflicts-section";
import { ConnectionSection } from "./connection-section";
import { SECTIONS, type SectionId } from "./constants";
import { useActiveSection } from "./hooks";
import { MappingSection } from "./mapping-section";
import { type SectionBadge, SectionNav } from "./section-nav";
import { isLive, type LogFilters, type LogStatus, NO_FILTERS, openConflicts } from "./selectors";
import { SyncLogSection } from "./sync-log-section";
import { WhatSyncsSection } from "./what-syncs-section";

const SECTION_IDS = SECTIONS.map((section) => section.id);

function isSectionId(value: string): value is SectionId {
  return (SECTION_IDS as string[]).includes(value);
}

export default function IntegrationsTab(): ReactElement {
  const company = useCurrentCompany();
  // A different company is a different sub-account: its page starts fresh.
  return <IntegrationCenter key={company.id} />;
}

/**
 * What the "What syncs" heading promises, as true as the connection is right
 * now: within seconds both ways only while the webhooks bring GoHighLevel's
 * changes in; offline, the section's own line says why nothing moves.
 */
function whatSyncsDescription(ghl: GhlConnection, suspended: boolean): string {
  if (suspended || !isLive(ghl.status)) return "Choose what flows which way.";
  if (ghl.status === "degraded" || ghl.webhooks !== "healthy") {
    return "Changes made here reach GoHighLevel within seconds; GoHighLevel’s own changes arrive with the 15-minute pull while its webhooks are down. Choose what flows which way.";
  }
  return "Changes on either side reach the other within seconds. Choose what flows which way.";
}

function IntegrationCenter(): ReactElement {
  const company = useCurrentCompany();
  const { ghl } = company;
  const syncEvents = useWorkspaceSlice("syncEvents");
  const status = useSyncStatus();
  const [filters, setFilters] = useState<LogFilters>(NO_FILTERS);
  const [active, jumpTo] = useActiveSection(SECTION_IDS);
  const location = useLocation();
  const navigate = useNavigate();

  // A deep link such as …/integrations#ghl-sync-log lands on its section; the hash is cleared once used.
  const hash = location.hash.slice(1);
  useEffect(() => {
    if (!isSectionId(hash)) return;
    const frame = window.requestAnimationFrame(() => {
      jumpTo(hash);
      void navigate({ hash: "" }, { replace: true, preventScrollReset: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash, jumpTo, navigate]);

  const showLog = (statusFilter: LogStatus): void => {
    setFilters({ ...NO_FILTERS, status: statusFilter });
    jumpTo("ghl-sync-log");
  };

  const conflicts = useMemo(() => openConflicts(syncEvents).length, [syncEvents]);
  const badges: Partial<Record<SectionId, SectionBadge>> = {};
  if (conflicts > 0) badges["ghl-conflicts"] = { value: conflicts, tone: "warning" };
  if (isLive(ghl.status) && status.failed > 0) badges["ghl-sync-log"] = { value: status.failed, tone: "error" };

  return (
    // The banner under the top bar scrolls away, so sticky things and jump targets clear the bar alone.
    <TabBody className="[--ghl-sticky-top:calc(var(--shell-top,4rem)-var(--shell-banner,0px))]">
      <TabHeader
        description="GoHighLevel is the CRM and automation engine behind Fieldstone. This workspace syncs with its own sub-account — contacts, opportunities, appointments and conversations, both ways."
        title="GoHighLevel"
      />
      <SectionNav active={active} badges={badges} className="max-xl:hidden" onJump={jumpTo} />
      <div className="flex min-w-0 flex-col gap-10" data-testid="ghl-integration-center">
        <Section
          description="One sub-account per company, signed in with a Private Integration Token."
          id="ghl-connection"
          title="Connection"
        >
          <ConnectionSection onShowLog={showLog} />
        </Section>
        <Section
          description={whatSyncsDescription(ghl, company.status === "suspended")}
          id="ghl-what-syncs"
          title="What syncs"
        >
          <WhatSyncsSection />
        </Section>
        <Section
          description="How Fieldstone’s stages, calendars and fields line up with the sub-account’s."
          id="ghl-mapping"
          title="Mapping"
        >
          <MappingSection />
        </Section>
        <Section description="When both sides change the same thing before a sync." id="ghl-conflicts" title="Conflicts">
          <ConflictsSection />
        </Section>
        <Section
          description="The audit trail of every change pushed to or pulled from GoHighLevel, newest first."
          id="ghl-sync-log"
          title="Sync log"
        >
          <SyncLogSection filters={filters} onFiltersChange={setFilters} onResolve={() => jumpTo("ghl-conflicts")} />
        </Section>
      </div>
    </TabBody>
  );
}

/** One section of the tab: an h3 under the tab's h2, then its cards. Lands below the top bar and the strip. */
function Section({
  id,
  title,
  description,
  children,
}: {
  id: SectionId;
  title: string;
  description: string;
  children: ReactNode;
}): ReactElement {
  const headingId = `${id}-title`;
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 scroll-mt-[calc(var(--ghl-sticky-top)+1rem)] flex-col gap-3 xl:scroll-mt-[calc(var(--ghl-sticky-top)+3.75rem)]"
      id={id}
    >
      <div className="min-w-0">
        <h3 className="font-semibold text-sm leading-5" id={headingId}>
          {title}
        </h3>
        <p className="text-pretty text-[13px] text-muted-foreground leading-5">{description}</p>
      </div>
      {children}
    </section>
  );
}

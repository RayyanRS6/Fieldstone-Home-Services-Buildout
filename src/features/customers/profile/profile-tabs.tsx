import { type ReactElement, useState } from "react";
import type { ActivityFeedItem } from "@/components/shared/activity-feed";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { number } from "@/lib/format";
import { useEnabledModules } from "@/store";
import type { Customer } from "@/types";
import { AppointmentsTab } from "./appointments-tab";
import { JobsTab } from "./jobs-tab";
import { LeadsTab } from "./leads-tab";
import { MessagesTab } from "./messages-tab";
import { OverviewTab } from "./overview-tab";
import type { CustomerRecords } from "./records";

const TAB_IDS = ["overview", "leads", "jobs", "appointments", "messages"] as const;
type TabId = (typeof TAB_IDS)[number];

const isTab = (value: unknown): value is TabId => TAB_IDS.some((id) => id === value);

/** A quick rise for the panel that just opened (it mounts on every switch). */
const PANEL = "min-w-0 animate-[enter_0.3s_var(--ease-out-quint)_backwards] motion-reduce:animate-none";

export interface ProfileTabsProps {
  customer: Customer;
  records: CustomerRecords;
  timeline: ActivityFeedItem[];
  now: number;
  onNewLead: () => void;
}

export function ProfileTabs({ customer, records, timeline, now, onNewLead }: ProfileTabsProps): ReactElement {
  const [tab, setTab] = useState<TabId>("overview");
  // One trade has nothing to tell apart, so rows skip the module dot.
  const showModule = useEnabledModules().length > 1;
  const messages = records.conversation?.messages.filter((message) => Date.parse(message.at) <= now).length ?? 0;

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "leads", label: "Leads & estimates", count: records.leads.length + records.estimates.length },
    { id: "jobs", label: "Jobs", count: records.jobs.length },
    { id: "appointments", label: "Appointments", count: records.upcoming.length + records.past.length },
    { id: "messages", label: "Messages", count: messages },
  ];

  return (
    <Tabs
      className="min-w-0 gap-4"
      onValueChange={(value: unknown) => {
        if (isTab(value)) setTab(value);
      }}
      value={tab}
    >
      {/* Scrolls sideways on a phone; the hairline runs the full width under the tabs. */}
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <TabsList className="min-w-full justify-start border-b" variant="underline">
          {tabs.map(({ id, label, count }) => (
            <TabsTab className="grow-0" key={id} value={id}>
              {label}
              {count !== undefined && count > 0 && (
                <span className="nums font-normal text-muted-foreground text-xs">{number(count)}</span>
              )}
            </TabsTab>
          ))}
        </TabsList>
      </div>
      <TabsPanel className={PANEL} value="overview">
        <OverviewTab customer={customer} showModule={showModule} timeline={timeline} upcoming={records.upcoming} />
      </TabsPanel>
      <TabsPanel className={PANEL} value="leads">
        <LeadsTab
          customer={customer}
          estimates={records.estimates}
          leads={records.leads}
          onNewLead={onNewLead}
          showModule={showModule}
        />
      </TabsPanel>
      <TabsPanel className={PANEL} value="jobs">
        <JobsTab customer={customer} jobs={records.jobs} showModule={showModule} />
      </TabsPanel>
      <TabsPanel className={PANEL} value="appointments">
        <AppointmentsTab customer={customer} past={records.past} showModule={showModule} upcoming={records.upcoming} />
      </TabsPanel>
      <TabsPanel className={PANEL} value="messages">
        <MessagesTab conversation={records.conversation} customer={customer} now={now} />
      </TabsPanel>
    </Tabs>
  );
}

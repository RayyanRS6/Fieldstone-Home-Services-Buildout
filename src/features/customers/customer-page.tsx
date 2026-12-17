import { ArrowLeftIcon, UserRoundXIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Page } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { useCrumb } from "@/components/shell/crumbs";
import { Button } from "@/components/ui/button";
import { NewLeadSheet } from "@/features/leads/new-lead-sheet";
import { useLookups, useSyncStatus, useWorkspaceSlice } from "@/store";
import { EditCustomerSheet } from "./customer-sheets";
import { ContactCard } from "./profile/contact-card";
import { ProfileHeader } from "./profile/profile-header";
import { ProfileStats } from "./profile/profile-stats";
import { ProfileTabs } from "./profile/profile-tabs";
import { customerRecords, customerTimeline } from "./profile/records";
import type { CustomerSummary } from "./selectors";
import { useCustomerSummaries } from "./use-customer-summaries";

function CustomerNotFound(): ReactElement {
  return (
    <Page width="narrow">
      <SectionCard>
        <EmptyState
          action={
            <Button render={<Link to={paths.app.customers} />} variant="outline">
              <ArrowLeftIcon aria-hidden="true" />
              Back to customers
            </Button>
          }
          description="This contact may have been merged or deleted in GoHighLevel, or the link is out of date."
          icon={UserRoundXIcon}
          title="Customer not found"
        />
      </SectionCard>
    </Page>
  );
}

type Sheet = "edit" | "lead" | null;

function CustomerProfile({ summary, now }: { summary: CustomerSummary; now: number }): ReactElement {
  const { customer } = summary;
  const leads = useWorkspaceSlice("leads");
  const estimates = useWorkspaceSlice("estimates");
  const jobs = useWorkspaceSlice("jobs");
  const appointments = useWorkspaceSlice("appointments");
  const conversations = useWorkspaceSlice("conversations");
  const { member } = useLookups();
  const { lastSyncAt } = useSyncStatus();
  const [sheet, setSheet] = useState<Sheet>(null);

  const records = useMemo(
    () => customerRecords({ leads, estimates, jobs, appointments, conversations }, customer.id, now),
    [leads, estimates, jobs, appointments, conversations, customer.id, now],
  );
  const timeline = useMemo(() => customerTimeline(customer, records, member, now), [customer, records, member, now]);
  // The last pull covered every contact that existed by then; a contact added since has not been through one.
  const syncedAt = lastSyncAt && Date.parse(lastSyncAt) >= Date.parse(customer.createdAt) ? lastSyncAt : undefined;
  const sheetProps = (name: Exclude<Sheet, null>) => ({
    open: sheet === name,
    onOpenChange: (open: boolean) => setSheet(open ? name : null),
  });

  return (
    <>
      <Page>
        <ProfileHeader
          customer={customer}
          onEdit={() => setSheet("edit")}
          onNewLead={() => setSheet("lead")}
          sync={summary.sync}
          syncedAt={syncedAt}
        />
        {/* The stats span the page so the four sit in one row on a laptop; the rail and the tabs share the space below. */}
        <ProfileStats records={records} summary={summary} />
        <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[20rem_minmax(0,1fr)]">
          <ContactCard
            className="xl:sticky xl:top-[calc(var(--shell-top,0px)+1.5rem)]"
            customer={customer}
            onEdit={() => setSheet("edit")}
          />
          <ProfileTabs
            customer={customer}
            now={now}
            onNewLead={() => setSheet("lead")}
            records={records}
            timeline={timeline}
          />
        </div>
      </Page>
      <EditCustomerSheet customer={customer} {...sheetProps("edit")} />
      <NewLeadSheet defaultCustomerId={customer.id} {...sheetProps("lead")} />
    </>
  );
}

export default function CustomerPage(): ReactElement {
  const { customerId } = useParams();
  const { byId, now } = useCustomerSummaries();
  const summary = customerId ? byId.get(customerId) : undefined;
  useCrumb(summary?.customer.name);

  if (!summary) return <CustomerNotFound />;
  // Keyed so tab, sheet and "show more" state start fresh when one profile links to another.
  return <CustomerProfile key={summary.customer.id} now={now} summary={summary} />;
}

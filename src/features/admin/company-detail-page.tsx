import { ArrowLeftIcon, Building2Icon } from "lucide-react";
import { type ReactElement, useRef } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Page } from "@/components/shared/page";
import { ToneDot } from "@/components/shared/status-badge";
import { useCrumb } from "@/components/shell/crumbs";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { GHL_STATUS } from "@/data/labels";
import { useCompany, useWorkspaceFor } from "@/store";
import type { Company } from "@/types";
import { ActivityTab } from "./companies/detail/activity-tab";
import { BillingTab } from "./companies/detail/billing-tab";
import { CompanyHeader } from "./companies/detail/company-header";
import { GhlTab } from "./companies/detail/ghl-tab";
import { IndustriesTab } from "./companies/detail/industries-tab";
import { OverviewTab } from "./companies/detail/overview-tab";
import { UsersTab } from "./companies/detail/users-tab";
import { COMPANY_TABS, type CompanyTab, TAB_PARAM } from "./companies/metrics";
import { useTabInView } from "./use-tab-in-view";

function isTab(value: unknown): value is CompanyTab {
  return COMPANY_TABS.some((tab) => tab === value);
}

function TabCount({ value }: { value: number }): ReactElement {
  return <span className="nums ms-1.5 rounded-md bg-muted px-1.5 text-muted-foreground text-xs leading-5">{value}</span>;
}

export default function AdminCompanyDetailPage(): ReactElement {
  const { companyId } = useParams();
  const company = useCompany(companyId);
  useCrumb(company?.name);

  if (!company) {
    return (
      <Page>
        <EmptyState
          action={
            <Button render={<Link to={paths.admin.companies} />} variant="outline">
              <ArrowLeftIcon aria-hidden="true" />
              All companies
            </Button>
          }
          className="min-h-[50svh]"
          description="It may have been removed, or the link is out of date."
          icon={Building2Icon}
          title="Company not found"
        />
      </Page>
    );
  }
  return <CompanyDetail company={company} />;
}

function CompanyDetail({ company }: { company: Company }): ReactElement {
  const [params, setParams] = useSearchParams();
  const ws = useWorkspaceFor(company.id);
  const requested = params.get(TAB_PARAM);
  const tab: CompanyTab = isTab(requested) ? requested : "overview";
  const tabStrip = useRef<HTMLDivElement>(null);
  // A deep link (?tab=billing from Needs attention) opens with its tab in view.
  useTabInView(tabStrip, tab);

  const select = (next: unknown): void => {
    if (!isTab(next)) return;
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === "overview") updated.delete(TAB_PARAM);
        else updated.set(TAB_PARAM, next);
        return updated;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  return (
    <Page>
      <CompanyHeader company={company} />
      <Tabs className="min-w-0 gap-5" onValueChange={select} value={tab}>
        {/* Scrolls sideways on phones, fading where tabs continue; from 640px all six fit (and the fade would eat
            the first tab), so it only fades below sm. The hairline runs under every tab either way. */}
        <div className="no-scrollbar max-sm:mask-fade-x -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" ref={tabStrip}>
          <TabsList className="w-max min-w-full justify-start border-b" variant="underline">
            <TabsTab className="grow-0 px-3" data-tab="overview" value="overview">
              Overview
            </TabsTab>
            <TabsTab className="grow-0 px-3" data-tab="industries" value="industries">
              Industries
              <TabCount value={company.modules.length} />
            </TabsTab>
            <TabsTab className="grow-0 px-3" data-tab="ghl" value="ghl">
              <ToneDot className="me-1.5 size-1.5" tone={GHL_STATUS[company.ghl.status].tone} />
              GoHighLevel
            </TabsTab>
            <TabsTab className="grow-0 px-3" data-tab="users" value="users">
              Users
              <TabCount value={ws?.team.length ?? company.seatsUsed} />
            </TabsTab>
            <TabsTab className="grow-0 px-3" data-tab="billing" value="billing">
              Billing
            </TabsTab>
            <TabsTab className="grow-0 px-3" data-tab="activity" value="activity">
              Activity
            </TabsTab>
          </TabsList>
        </div>
        <TabsPanel value="overview">
          <OverviewTab company={company} />
        </TabsPanel>
        <TabsPanel value="industries">
          <IndustriesTab company={company} />
        </TabsPanel>
        <TabsPanel value="ghl">
          <GhlTab company={company} />
        </TabsPanel>
        <TabsPanel value="users">
          <UsersTab company={company} />
        </TabsPanel>
        <TabsPanel value="billing">
          <BillingTab company={company} />
        </TabsPanel>
        <TabsPanel value="activity">
          <ActivityTab company={company} />
        </TabsPanel>
      </Tabs>
    </Page>
  );
}

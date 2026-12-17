import { type ReactElement, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { DateRangeSelect } from "@/components/shared/date-fields";
import type { DateRangePreset } from "@/components/shared/date-range";
import { ModuleDot } from "@/components/shared/module-badge";
import { Page, PageHeader } from "@/components/shared/page";
import { FilterSelect } from "@/components/shared/toolbar";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { useTabInView } from "@/features/admin/use-tab-in-view";
import { useCurrentCompany, useEnabledModules } from "@/store";
import { ExportMenu } from "./export-menu";
import { parseReportTab, REPORT_TABS, type ReportTab, TAB_PARAM } from "./report-tabs";
import type { IndustryFilter, ReportScope } from "./scope";
import { FinancialTab } from "./tabs/financial-tab";
import { OperationsTab } from "./tabs/operations-tab";
import { OverviewTab } from "./tabs/overview-tab";
import { SalesTab } from "./tabs/sales-tab";
import { TeamTab } from "./tabs/team-tab";
import { useReportScope } from "./use-reports";

function TabContent({ tab, scope }: { tab: ReportTab; scope: ReportScope }): ReactElement {
  switch (tab) {
    case "overview":
      return <OverviewTab scope={scope} />;
    case "sales":
      return <SalesTab scope={scope} />;
    case "operations":
      return <OperationsTab scope={scope} />;
    case "team":
      return <TeamTab scope={scope} />;
    case "financial":
      return <FinancialTab scope={scope} />;
  }
}

export default function ReportsPage(): ReactElement {
  const company = useCurrentCompany();
  const modules = useEnabledModules();
  const [params, setParams] = useSearchParams();
  const tab = parseReportTab(params.get(TAB_PARAM));
  const [preset, setPreset] = useState<DateRangePreset>("30d");
  const [industry, setIndustry] = useState<IndustryFilter>("all");
  // A single-industry company (or one that switched off the chosen industry) reports on everything.
  const filter: IndustryFilter = modules.some((module) => module.id === industry) ? industry : "all";
  const scope = useReportScope(preset, filter);
  const { range, previous, focus } = scope;
  const tabStrip = useRef<HTMLDivElement>(null);

  // On a phone the strip scrolls sideways: keep the open tab in view, also when it was opened from a link, and once
  // the web font has widened the labels.
  useTabInView(tabStrip, tab);

  const openTab = (next: ReportTab): void => {
    setParams(
      (current) => {
        const query = new URLSearchParams(current);
        if (next === "overview") query.delete(TAB_PARAM);
        else query.set(TAB_PARAM, next);
        return query;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  const tabLabel = REPORT_TABS.find((entry) => entry.id === tab)?.label ?? "Overview";

  return (
    // The tab grids stagger their own cards, so the page's entrance only runs on the header.
    <Page className="*:nth-2:animate-none">
      <PageHeader
        actions={
          <>
            {modules.length > 1 && (
              <FilterSelect
                allLabel="All industries"
                label="Industry"
                onChange={setIndustry}
                options={modules.map((module) => ({
                  value: module.id,
                  label: module.name,
                  icon: <ModuleDot moduleId={module.id} />,
                }))}
                value={filter}
              />
            )}
            <DateRangeSelect onChange={setPreset} value={preset} />
            <ExportMenu period={range.label} report={tabLabel} />
          </>
        }
        description={
          <>
            {focus ? `${focus.name} at ${company.name}` : company.name} ·{" "}
            <span className="whitespace-nowrap">
              {range.label} {previous ? range.comparisonLabel : "· nothing earlier to compare"}
            </span>
          </>
        }
        title="Reports"
      />
      <Tabs className="min-w-0 gap-6" onValueChange={(value) => openTab(parseReportTab(String(value)))} value={tab}>
        {/* Scrolls sideways on phones; the hairline under the tabs runs the full width either way. */}
        <div className="no-scrollbar max-sm:mask-fade-x -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" ref={tabStrip}>
          <TabsList className="w-max min-w-full justify-start border-b" variant="underline">
            {REPORT_TABS.map((entry) => (
              <TabsTab className="grow-0 px-3" data-tab={entry.id} data-testid={`reports-tab-${entry.id}`} key={entry.id} value={entry.id}>
                {entry.label}
              </TabsTab>
            ))}
          </TabsList>
        </div>
        {REPORT_TABS.map((entry) => (
          <TabsPanel key={entry.id} value={entry.id}>
            {entry.id === tab && <TabContent scope={scope} tab={entry.id} />}
          </TabsPanel>
        ))}
      </Tabs>
    </Page>
  );
}

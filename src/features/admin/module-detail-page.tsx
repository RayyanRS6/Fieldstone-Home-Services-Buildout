import { type ReactElement, useMemo, useRef } from "react";
import { useParams, useSearchParams } from "react-router";
import { Page } from "@/components/shared/page";
import { useCrumb } from "@/components/shell/crumbs";
import { NotFound } from "@/components/shell/route-states";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { MODULES } from "@/data/modules";
import { useCompanies } from "@/store";
import type { IndustryModule } from "@/types";
import { CalculatorTab } from "./platform/module-detail/calculator-tab";
import { CompaniesTab } from "./platform/module-detail/companies-tab";
import { ModuleHeader } from "./platform/module-detail/module-header";
import { OverviewTab } from "./platform/module-detail/overview-tab";
import { PriceBookTab } from "./platform/module-detail/price-book-tab";
import { ServicesTab } from "./platform/module-detail/services-tab";
import { MODULE_TAB_LABEL, type ModuleTab, parseTab, tabsFor } from "./platform/module-detail/tabs";
import { TemplatesTab } from "./platform/module-detail/templates-tab";
import { WorkflowTab } from "./platform/module-detail/workflow-tab";
import { useTabInView } from "./use-tab-in-view";

function TabContent({
  tab,
  module: mod,
  onOpenTab,
}: {
  tab: ModuleTab;
  module: IndustryModule;
  onOpenTab: (tab: ModuleTab) => void;
}): ReactElement {
  switch (tab) {
    case "overview":
      return <OverviewTab module={mod} onOpenTab={onOpenTab} />;
    case "services":
      return <ServicesTab module={mod} />;
    case "workflow":
      return <WorkflowTab module={mod} />;
    case "price-book":
      return <PriceBookTab module={mod} />;
    case "templates":
      return <TemplatesTab module={mod} />;
    case "calculator":
      return <CalculatorTab module={mod} />;
    case "companies":
      return <CompaniesTab module={mod} />;
  }
}

function ModuleDetail({ module: mod }: { module: IndustryModule }): ReactElement {
  const companies = useCompanies();
  const users = useMemo(() => companies.filter((company) => company.modules.includes(mod.id)), [companies, mod.id]);
  const [params, setParams] = useSearchParams();
  const tabs = tabsFor(mod);
  const tab = parseTab(params.get("tab"), tabs);
  const tabStrip = useRef<HTMLDivElement>(null);

  // On a phone the strip scrolls sideways: keep the open tab in view, also when it was opened from a link.
  useTabInView(tabStrip, tab);

  const openTab = (next: ModuleTab): void => {
    setParams(
      (current) => {
        const query = new URLSearchParams(current);
        if (next === "overview") query.delete("tab");
        else query.set("tab", next);
        return query;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  // A tile further down the overview opens a tab: when the tabs have scrolled away above, bring them back under the
  // top bar, so the reader starts at the top of that tab — not deep inside it, where the overview's scroll left off.
  const openTabFromContent = (next: ModuleTab): void => {
    openTab(next);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tabStrip.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <Page>
      <ModuleHeader module={mod} users={users} />
      <Tabs className="min-w-0 gap-6" onValueChange={(value) => openTab(parseTab(value, tabs))} value={tab}>
        {/* Scrolls sideways on phones, fading where tabs continue; the hairline under the tabs runs the full width either way. */}
        <div
          className="no-scrollbar max-sm:mask-fade-x -mx-4 scroll-mt-[calc(var(--shell-sticky-top,4rem)+0.5rem)] overflow-x-auto px-4 sm:mx-0 sm:px-0"
          ref={tabStrip}
        >
          <TabsList className="w-max min-w-full justify-start border-b" variant="underline">
            {tabs.map((id) => (
              <TabsTab className="grow-0 px-3" data-tab={id} data-testid={`module-tab-${id}`} key={id} value={id}>
                {MODULE_TAB_LABEL[id]}
              </TabsTab>
            ))}
          </TabsList>
        </div>
        {tabs.map((id) => (
          <TabsPanel key={id} value={id}>
            {id === tab && <TabContent module={mod} onOpenTab={openTabFromContent} tab={id} />}
          </TabsPanel>
        ))}
      </Tabs>
    </Page>
  );
}

export default function AdminModuleDetailPage(): ReactElement {
  const { moduleId } = useParams();
  const mod = MODULES.find((item) => item.id === moduleId);
  useCrumb(mod?.name);
  if (!mod) return <NotFound />;
  // Keyed by module so a tab's local state (the selected stage or calculator service) starts fresh on another module.
  return <ModuleDetail key={mod.id} module={mod} />;
}

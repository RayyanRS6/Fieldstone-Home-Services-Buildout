import { type ReactElement, useMemo } from "react";
import { Page, PageHeader, PageSection } from "@/components/shared/page";
import type { StatCardProps } from "@/components/shared/stat-card";
import { StatStrip } from "@/components/shared/stat-card";
import { COMING_SOON_MODULES, LIVE_MODULES } from "@/data/modules";
import { money, number, percent, plural } from "@/lib/format";
import { useCompanies } from "@/store";
import { addOnMrr, billedAddOns, WAITLIST } from "./platform/selectors";
import { AdoptionMatrix } from "./platform/modules/adoption-matrix";
import { LiveModuleCard, RoadmapTeaser } from "./platform/modules/live-module-card";
import { RoadmapCard } from "./platform/modules/roadmap-card";
import { useModuleSwitch } from "./platform/use-module-switch";

const LIVE_IDS = new Set(LIVE_MODULES.map((mod) => mod.id));

export default function AdminModulesPage(): ReactElement {
  const companies = useCompanies();
  const moduleSwitch = useModuleSwitch();

  const stats = useMemo<StatCardProps[]>(() => {
    const activations = companies.reduce(
      (count, company) => count + company.modules.filter((id) => LIVE_IDS.has(id)).length,
      0,
    );
    const multiTrade = companies.filter((company) => company.modules.length >= 2).length;
    const addOnRevenue = companies.reduce((total, company) => total + addOnMrr(company), 0);
    const addOns = companies.reduce((count, company) => count + billedAddOns(company).length, 0);
    const waiting = COMING_SOON_MODULES.reduce((count, mod) => count + (WAITLIST[mod.id] ?? 0), 0);
    return [
      {
        label: "Live modules",
        value: number(LIVE_MODULES.length),
        hint: `${plural(activations, "activation")} across ${plural(companies.length, "company", "companies")}`,
      },
      {
        label: "2+ industries",
        value: number(multiTrade),
        hint:
          companies.length > 0
            ? `${percent(multiTrade / companies.length)} of companies run several trades`
            : "No companies yet",
      },
      {
        label: "Add-on MRR",
        value: money(addOnRevenue),
        hint: addOns > 0 ? `${plural(addOns, "add-on")} beyond plan allowances` : "Every module is inside a plan allowance",
      },
      {
        label: "On the roadmap",
        value: number(COMING_SOON_MODULES.length),
        hint: `${plural(waiting, "company", "companies")} on waitlists`,
      },
    ];
  }, [companies]);

  return (
    <>
      <Page>
        <PageHeader
          description="One platform for every trade. Each company runs on the industries we activate for it — any mix of the live modules, narrowed where needed to just the service lines that company sells."
          title="Industry modules"
        />
        <StatStrip items={stats} />
        <PageSection
          description="Each industry brings its own services, job workflow, price book, estimate templates and customer calculator."
          title="Available now"
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {LIVE_MODULES.map((mod) => (
              <LiveModuleCard companies={companies} key={mod.id} module={mod} />
            ))}
            <RoadmapTeaser className="max-md:hidden" />
          </div>
        </PageSection>
        <AdoptionMatrix companies={companies} onToggle={moduleSwitch.request} />
        <section className="scroll-mt-20" id="roadmap">
          <RoadmapCard />
        </section>
      </Page>
      {moduleSwitch.dialog}
    </>
  );
}

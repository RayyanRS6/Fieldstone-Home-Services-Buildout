import { ArrowRightIcon, HardHatIcon, ListFilterIcon, StoreIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { ModuleList } from "@/components/shared/module-badge";
import { Button } from "@/components/ui/button";
import { moduleScopes } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { describeScope, useCompanies, useCurrentCompany, useSwitchCompany } from "@/store";
import type { Company } from "@/types";
import { LAUNCH_CONTAINER, SectionHeading } from "./section-heading";

interface Scenario {
  companyId: string;
  title: string;
  detail: string;
}

/** The client's three scenarios, in the client's order. */
const SCENARIOS: Scenario[] = [
  {
    companyId: "co_northwind",
    title: "HVAC only",
    detail: "Sees nothing but HVAC services, templates and workflows.",
  },
  {
    companyId: "co_luxe",
    title: "Bathroom renovation only",
    detail: "One module, narrowed to bathrooms.",
  },
  {
    companyId: "co_summit",
    title: "HVAC + plumbing + bathroom renovation",
    detail: "Three modules at once.",
  },
];

/** Anchor of this section, so other parts of the launcher can scroll to it. */
export const DEMO_COMPANIES_ID = "demo-companies";

const COUNT_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

/** Trailing arrow of a card action: quiet until the row is hovered or focused, then it nudges forward. */
const ACTION_ARROW =
  "text-muted-foreground transition-[translate,color] duration-200 ease-(--ease-out-quint) group-hover/action:translate-x-0.5 group-hover/action:text-foreground group-focus-visible/action:text-foreground";

/** "Six" — counts that open a sentence read better spelled out. */
function countWord(count: number): string {
  return COUNT_WORDS[count] ?? String(count);
}

function ScenarioCard({ company, scenario }: { company: Company; scenario: Scenario }): ReactElement {
  // The scope comes from the company alone, so the launcher never builds the other demo workspaces.
  const narrowed = useMemo(() => moduleScopes(company).filter((entry) => entry.scoped), [company]);
  const switchCompany = useSwitchCompany();
  const isOpen = useCurrentCompany().id === company.id;

  return (
    <li className="flex flex-col rounded-2xl border bg-card shadow-xs/5">
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <CompanyAvatar company={company} size="lg" />
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-base leading-snug">{company.name}</h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
              {company.city}, {company.state}
              {isOpen && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
                    Open now
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
        <p className="mt-5 text-pretty text-sm">
          <span className="font-medium">{scenario.title}</span>
          <span className="text-muted-foreground"> — {scenario.detail}</span>
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <ModuleList moduleIds={company.modules} withIcon />
          {narrowed.map((entry) => (
            <p className="flex items-center gap-1.5 text-muted-foreground text-xs" key={entry.module.id}>
              <ListFilterIcon aria-hidden="true" className="size-3.5 shrink-0" />
              <span>
                {entry.module.name} · {describeScope(entry)}
              </span>
            </p>
          ))}
        </div>
      </div>
      <div className="flex flex-col border-t p-2">
        <Button
          className="group/action justify-start text-sm"
          render={<Link onClick={() => switchCompany(company.id)} to={paths.app.root} />}
          variant="ghost"
        >
          <StoreIcon aria-hidden="true" className="text-muted-foreground" />
          <span className="flex-1 text-start">Open workspace</span>
          <ArrowRightIcon aria-hidden="true" className={ACTION_ARROW} />
        </Button>
        <Button
          className="group/action justify-start text-sm"
          render={<Link to={paths.estimate(company.slug)} />}
          variant="ghost"
        >
          <HardHatIcon aria-hidden="true" className="text-muted-foreground" />
          <span className="flex-1 text-start">Customer estimator</span>
          <ArrowRightIcon aria-hidden="true" className={ACTION_ARROW} />
        </Button>
      </div>
    </li>
  );
}

/** "Step into a demo company": the client's three scenarios, each one click from its workspace or estimator. */
export function DemoCompaniesSection(): ReactElement {
  const companies = useCompanies();
  const scenarios = SCENARIOS.flatMap((scenario) => {
    const company = companies.find((c) => c.id === scenario.companyId);
    return company ? [{ scenario, company }] : [];
  });
  const more = companies.length - scenarios.length;

  return (
    <section
      aria-labelledby="demo-companies-title"
      className={cn(LAUNCH_CONTAINER, "scroll-mt-20 pb-16 sm:pb-24")}
      id={DEMO_COMPANIES_ID}
    >
      <SectionHeading
        description="Each workspace only sees the modules — and the services — its company bought. Switch between them to watch the product reshape itself."
        eyebrow="Demo companies"
        id="demo-companies-title"
        index="04"
        title="Step into a demo company"
      />
      <ul className="mt-10 grid gap-4 md:grid-cols-3">
        {scenarios.map(({ scenario, company }) => (
          <ScenarioCard company={company} key={company.id} scenario={scenario} />
        ))}
      </ul>
      {more > 0 && (
        <p className="mt-6 text-pretty text-muted-foreground text-sm">
          {countWord(more)} more sample {more === 1 ? "company covers" : "companies cover"} trials, onboarding, past-due,
          suspended and disconnected accounts — find them in the{" "}
          <Link
            className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
            to={paths.admin.companies}
          >
            platform admin
          </Link>
          .
        </p>
      )}
    </section>
  );
}

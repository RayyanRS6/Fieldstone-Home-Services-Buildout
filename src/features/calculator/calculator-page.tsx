/**
 * /app/calculator — the price calculator builder. A company shapes the
 * customer-facing estimator for each industry it sells: which services it
 * offers, the questions behind each, what every answer costs and where it
 * leads — with the real estimator running beside it as a live preview.
 *
 * Deep link: /app/calculator?module=<moduleId>&service=<serviceId> opens on that
 * industry and service (the params are cleared once read).
 */
import { ArrowUpRightIcon, CalculatorIcon, CopyIcon } from "lucide-react";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { linkParams } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleDot } from "@/components/shared/module-badge";
import { Page, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import { useCatalog, useCurrentCompany, useWorkspaceSlice } from "@/store";
import type { ModuleId } from "@/types";
import { CalculatorBuilder } from "./calculator-builder";
import { copyText } from "./lib/copy";
import { estimatorPath, estimatorUrl } from "./lib/stats";

export default function CalculatorPage(): ReactElement {
  const company = useCurrentCompany();
  const calculators = useWorkspaceSlice("calculators");
  const catalog = useCatalog();
  const [searchParams, setSearchParams] = useSearchParams();

  // Industries the company sells that have a calculator, or could start one.
  const industries = useMemo(
    () => catalog.modules.filter((entry) => calculators[entry.module.id] !== undefined || entry.module.calculator !== undefined),
    [catalog.modules, calculators],
  );

  const [moduleChoice, setModuleChoice] = useState<ModuleId | undefined>(undefined);
  const [serviceByModule, setServiceByModule] = useState<Partial<Record<ModuleId, string>>>({});

  // A deep link picks the industry (or finds it from the service) once, then leaves the address bar.
  const moduleParam = searchParams.get(linkParams.module) ?? undefined;
  const serviceParam = searchParams.get(linkParams.service) ?? undefined;
  const linkKey = moduleParam || serviceParam ? `${moduleParam ?? ""}|${serviceParam ?? ""}` : "";
  const [seenLink, setSeenLink] = useState("");
  if (linkKey && linkKey !== seenLink) {
    setSeenLink(linkKey);
    const linked =
      industries.find((entry) => entry.module.id === moduleParam) ??
      industries.find((entry) => calculators[entry.module.id]?.services.some((service) => service.id === serviceParam));
    if (linked) {
      setModuleChoice(linked.module.id);
      if (serviceParam) setServiceByModule((current) => ({ ...current, [linked.module.id]: serviceParam }));
    }
  }
  useEffect(() => {
    if (!linkKey) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(linkParams.module);
        next.delete(linkParams.service);
        return next;
      },
      { replace: true },
    );
  }, [linkKey, setSearchParams]);

  const entry = industries.find((candidate) => candidate.module.id === moduleChoice) ?? industries[0];
  const moduleId = entry?.module.id;
  const multiIndustry = industries.length > 1;
  const livePath = estimatorPath(company.slug, multiIndustry ? moduleId : undefined);

  const header = (
    <PageHeader
        actions={
          entry ? (
            <>
              {/* Same tab on purpose: the prototype keeps its data in this tab, so a new one would show the seeded calculator, not these edits. */}
              <Button render={<Link to={livePath} />} variant="outline">
                <ArrowUpRightIcon aria-hidden="true" />
                View live page
              </Button>
              <Button
                onClick={() => void copyText(estimatorUrl(company.slug, multiIndustry ? moduleId : undefined), "Link")}
                variant="outline"
              >
                <CopyIcon aria-hidden="true" />
                Copy link
              </Button>
            </>
          ) : undefined
        }
        description="Set the questions, options and prices homeowners use to price their own project."
        title="Price calculator"
      >
        {multiIndustry && moduleId && (
          <Tabs onValueChange={(value) => setModuleChoice(value as ModuleId)} value={moduleId}>
            <TabsList aria-label="Industry" className="max-w-full overflow-x-auto no-scrollbar">
              {industries.map((candidate) => {
                const live = calculators[candidate.module.id]?.published === true;
                return (
                  <TabsTab className="grow-0" key={candidate.module.id} value={candidate.module.id}>
                    <ModuleDot moduleId={candidate.module.id} />
                    {candidate.module.name}
                    {!live && <span className="font-normal text-muted-foreground text-xs">Draft</span>}
                  </TabsTab>
                );
              })}
            </TabsList>
          </Tabs>
        )}
      </PageHeader>
  );

  return (
    <Page>
      {entry && moduleId ? (
        <CalculatorBuilder
          entry={entry}
          header={header}
          multiIndustry={multiIndustry}
          onSelectService={(serviceId) => setServiceByModule((current) => ({ ...current, [moduleId]: serviceId }))}
          selectedServiceId={serviceByModule[moduleId]}
        />
      ) : (
        <>
          {header}
          <EmptyState
            className="rounded-2xl border border-dashed"
            description="None of your industries comes with a price calculator yet. Your platform admin can add one that does."
            icon={CalculatorIcon}
            title="No price calculator to set up"
          />
        </>
      )}
    </Page>
  );
}

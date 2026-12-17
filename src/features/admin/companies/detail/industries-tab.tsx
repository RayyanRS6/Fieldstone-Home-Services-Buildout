import { StoreIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { NumberTicker } from "@/components/shared/number-ticker";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { COMING_SOON_MODULES, LIVE_MODULES, MODULE_BY_ID } from "@/data/modules";
import { PLAN_BY_ID } from "@/data/plans";
import { money, plural } from "@/lib/format";
import { useCatalogFor } from "@/store";
import type { Company, ModuleId } from "@/types";
import { useModuleSwitch } from "../../platform/use-module-switch";
import { possessive, splitModules } from "../metrics";
import { useOpenWorkspace } from "../status-actions";
import { ComingSoonTile, LiveModuleTile } from "./module-tile";

/** The plan price, each industry as included or an add-on, and the total that follows the switches. */
function BillingImpactCard({ company }: { company: Company }): ReactElement {
  const plan = PLAN_BY_ID[company.plan];
  const split = splitModules(company.plan, company.modules);
  const suspended = company.status === "suspended";
  const lines: { moduleId: ModuleId; price: number | undefined }[] = company.modules.map((moduleId) => ({
    moduleId,
    price: split.addOns.find((a) => a.moduleId === moduleId)?.price,
  }));

  return (
    <SectionCard contentClassName="flex flex-col gap-4" description="Follows the switches as they flip" title="Billing impact">
      <div className="flex flex-col gap-2.5 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <span className="flex flex-col">
            <span className="font-medium">{plan.name} plan</span>
            <span className="text-muted-foreground text-xs">
              {plural(plan.modulesIncluded, "industry", "industries")} included
            </span>
          </span>
          <span className="nums">{money(plan.priceMonthly)}</span>
        </div>
        {lines.map((line) => (
          <div className="flex items-center justify-between gap-3" key={line.moduleId}>
            <span className="flex min-w-0 items-center gap-2">
              <ModuleIcon moduleId={line.moduleId} size="sm" />
              <span className="truncate">{MODULE_BY_ID[line.moduleId].name}</span>
            </span>
            <span className={line.price ? "nums" : "text-muted-foreground text-xs"}>
              {line.price ? `+${money(line.price)}` : "Included"}
            </span>
          </div>
        ))}
      </div>
      <div className="flex items-baseline justify-between gap-3 border-t pt-4">
        <span className="font-medium text-sm">Monthly total</span>
        <span className="nums flex items-baseline gap-1">
          <NumberTicker className="font-semibold text-2xl text-brand tracking-tight" format={money} value={company.mrr} />
          <span className="text-muted-foreground text-xs">/ mo</span>
        </span>
      </div>
      {suspended && (
        <p className="-mt-2 text-muted-foreground text-xs">Suspended — nothing is billed until the account is reactivated.</p>
      )}
    </SectionCard>
  );
}

function WhatTheySeeCard({ company }: { company: Company }): ReactElement {
  const openWorkspace = useOpenWorkspace();
  return (
    <SectionCard contentClassName="flex flex-col gap-3" title="What the company sees">
      <p className="text-pretty text-muted-foreground text-sm">
        A switch changes {possessive(company.name)} workspace at once: the industry joins their sidebar, lead form, price book and
        estimate templates. A new calculator stays unpublished until their team reviews it.
      </p>
      <Button className="self-start" onClick={() => openWorkspace(company.id)} variant="outline">
        <StoreIcon aria-hidden="true" />
        Open workspace
      </Button>
    </SectionCard>
  );
}

/** Industry modules for one company: every live module with its switch and service lines, and the roadmap. */
export function IndustriesTab({ company }: { company: Company }): ReactElement {
  const catalog = useCatalogFor(company.id);
  // The console's one module switch (matrix, module page, here): instant on, a confirm before off.
  const moduleSwitch = useModuleSwitch();

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <section aria-label="Live industries" className="flex min-w-0 flex-col gap-3">
          {LIVE_MODULES.map((mod) => (
            <LiveModuleTile
              company={company}
              entry={catalog?.byModule[mod.id]}
              key={mod.id}
              mod={mod}
              onToggle={(next) => moduleSwitch.request(company, next.id)}
            />
          ))}
        </section>
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold text-sm">On the roadmap</h2>
            <p className="text-[13px] text-muted-foreground">Not available to activate yet.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {COMING_SOON_MODULES.map((mod) => (
              <ComingSoonTile company={company} key={mod.id} mod={mod} />
            ))}
          </div>
        </section>
      </div>
      <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-20">
        <BillingImpactCard company={company} />
        <WhatTheySeeCard company={company} />
      </aside>
      {moduleSwitch.dialog}
    </div>
  );
}

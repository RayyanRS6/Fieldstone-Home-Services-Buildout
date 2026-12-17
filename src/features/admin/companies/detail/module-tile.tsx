import { BellIcon, CheckIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { companyMrr, PLAN_BY_ID } from "@/data/plans";
import { money, plural } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import type { ModuleCatalog } from "@/store";
import type { Company, IndustryModule } from "@/types";
import { splitModules } from "../metrics";
import { ScopeControl } from "./scope-control";

/** "Included in Scale plan" or "+$99 / mo" — what this module costs (or would cost) this company. */
function priceLine(company: Company, mod: IndustryModule): { included: boolean; text: string } {
  const planName = PLAN_BY_ID[company.plan].name;
  if (company.modules.includes(mod.id)) {
    const addOn = splitModules(company.plan, company.modules).addOns.find((a) => a.moduleId === mod.id);
    return addOn
      ? { included: false, text: `+${money(addOn.price)} / mo` }
      : { included: true, text: `Included in ${planName} plan` };
  }
  const extra = companyMrr(company.plan, [...company.modules, mod.id]) - companyMrr(company.plan, company.modules);
  return extra > 0
    ? { included: false, text: `+${money(extra)} / mo` }
    : { included: true, text: `Included in ${planName} plan` };
}

/** What the module brings, in the words of the service-lines strip below ("service lines", "calculator flows"). */
function Includes({ mod }: { mod: IndustryModule }): ReactElement {
  const facts = [
    plural(mod.serviceCategories.length, "service line"),
    plural(mod.estimateTemplates.length, "template"),
    plural(mod.calculator?.services.length ?? 0, "calculator flow"),
    plural(mod.workflow.length, "workflow stage"),
  ];
  return (
    <ul aria-label="Includes" className="nums flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-foreground/80">
      {facts.map((fact) => (
        <li className="flex items-center gap-1.5" key={fact}>
          <CheckIcon aria-hidden="true" className="size-3 text-muted-foreground" />
          {fact}
        </li>
      ))}
    </ul>
  );
}

/**
 * A live module as one row of the activation list: identity, what it
 * includes, its price for this company and the switch. Once active it opens up
 * the service-lines control and what the company actually gets.
 */
export function LiveModuleTile({
  company,
  mod,
  entry,
  onToggle,
}: {
  company: Company;
  mod: IndustryModule;
  /** The company's catalog entry for this module while it is active. */
  entry: ModuleCatalog | undefined;
  /** The switch was flipped: turn the module on, or ask before turning it off. */
  onToggle: (mod: IndustryModule) => void;
}): ReactElement {
  const active = company.modules.includes(mod.id);
  const last = active && company.modules.length === 1;
  const price = priceLine(company, mod);
  const switchId = `module-switch-${mod.id}`;

  return (
    <article
      aria-labelledby={`${switchId}-name`}
      className={cn(
        "min-w-0 rounded-2xl border bg-card shadow-xs/5 transition-[border-color,box-shadow] duration-200 ease-(--ease-out-quint)",
        active && mod.tone.border,
      )}
      data-module={mod.id}
    >
      <div className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
        <ModuleIcon moduleId={mod.id} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <h3 className="font-semibold text-sm leading-5" id={`${switchId}-name`}>
                {mod.name}
                <span className="ms-2 font-normal text-muted-foreground text-xs max-sm:hidden">{mod.longName}</span>
              </h3>
              <p className="text-pretty text-muted-foreground text-sm">{mod.tagline}</p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span
                className={cn(
                  "nums text-xs max-sm:hidden",
                  price.included ? "text-success-foreground" : "font-medium text-foreground",
                )}
              >
                {price.text}
              </span>
              <Switch
                aria-describedby={last ? `${switchId}-why` : undefined}
                aria-label={`${mod.name} for ${company.name}`}
                checked={active}
                disabled={last}
                id={switchId}
                onCheckedChange={() => onToggle(mod)}
              />
            </div>
          </div>
          <Includes mod={mod} />
          <span className={cn("nums text-xs sm:hidden", price.included ? "text-success-foreground" : "font-medium")}>
            {price.text}
          </span>
        </div>
      </div>

      {active && entry && (
        <div className="flex flex-col gap-2 rounded-b-[calc(var(--radius-2xl)-1px)] border-t bg-muted/40 px-4 py-3 transition-[opacity,translate] duration-200 ease-(--ease-out-quint) starting:-translate-y-1 starting:opacity-0 motion-reduce:transition-none sm:ps-[4.75rem] sm:pe-5">
          <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
            <span className="shrink-0 font-medium text-muted-foreground text-xs sm:w-20">Service lines</span>
            <div className="min-w-0 flex-1">
              <ScopeControl company={company} entry={entry} />
            </div>
          </div>
          <p className="nums text-muted-foreground text-xs leading-4 sm:ps-24">
            They get {plural(entry.categories.length, "service line")} · {plural(entry.templates.length, "template")} ·{" "}
            {plural(entry.priceBook.length, "price-book item")} ·{" "}
            {entry.calculator ? plural(entry.calculator.services.length, "calculator flow") : "no calculator flow"}
          </p>
          {last && (
            <p className="text-muted-foreground text-xs sm:ps-24" id={`${switchId}-why`}>
              Their only industry — activate another before switching this one off.
            </p>
          )}
        </div>
      )}
    </article>
  );
}

/**
 * A coming-soon module: muted, compact, with an "Add to waitlist" bell to note
 * that this company wants it (decorative — the list lives in the sales CRM).
 * The bell is icon-only so the name and tagline get the width.
 */
export function ComingSoonTile({ company, mod }: { company: Company; mod: IndustryModule }): ReactElement {
  const [added, setAdded] = useState(false);
  return (
    <article className="flex min-w-0 items-center gap-3 rounded-xl border border-dashed bg-muted/24 p-3">
      <ModuleIcon className="opacity-64 grayscale" moduleId={mod.id} />
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="truncate font-medium text-muted-foreground text-sm leading-5">{mod.name}</h3>
        <p className="line-clamp-2 text-pretty text-muted-foreground text-xs leading-4">{mod.tagline}</p>
      </div>
      <Tooltip>
        <TooltipTrigger
          render={
            // Once added it stays focusable (aria-disabled, not disabled) so its tooltip still says so.
            <Button
              aria-disabled={added || undefined}
              aria-label={
                added ? `${company.name} is on the ${mod.name} waitlist` : `Add ${company.name} to the ${mod.name} waitlist`
              }
              className={cn("shrink-0", added && "cursor-default text-success-foreground hover:bg-transparent")}
              onClick={() => {
                if (added) return;
                setAdded(true);
                notify.success(
                  `${company.name} is on the ${mod.name} waitlist`,
                  `${company.ownerName} gets an email the day ${mod.name} can be activated.`,
                );
              }}
              size="icon-sm"
              variant="ghost"
            />
          }
        >
          {added ? <CheckIcon aria-hidden="true" /> : <BellIcon aria-hidden="true" />}
        </TooltipTrigger>
        <TooltipPopup>{added ? "On the waitlist" : "Add to waitlist"}</TooltipPopup>
      </Tooltip>
    </article>
  );
}

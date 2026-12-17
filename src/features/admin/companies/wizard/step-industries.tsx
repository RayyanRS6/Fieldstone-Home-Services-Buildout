import type { ReactElement } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { COMING_SOON_MODULES, LIVE_MODULES } from "@/data/modules";
import { companyMrr, PLAN_BY_ID } from "@/data/plans";
import { money, number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { describeScope } from "@/store";
import type { IndustryModule, ModuleId } from "@/types";
import { splitModules } from "../metrics";
import { type CompanyDraft, moduleContents } from "./draft";
import { ScopeChecklist } from "./scope-checklist";
import type { StepProps } from "./step-company";

/** What a module costs this draft: "Included" or "+$129/mo" (the real change in MRR for one not picked yet). */
function priceLabel(draft: CompanyDraft, moduleId: ModuleId): string {
  if (draft.modules.includes(moduleId)) {
    const addOn = splitModules(draft.plan, draft.modules).addOns.find((a) => a.moduleId === moduleId);
    return addOn ? `+${money(addOn.price)}/mo` : "Included";
  }
  const extra = companyMrr(draft.plan, [...draft.modules, moduleId]) - companyMrr(draft.plan, draft.modules);
  return extra > 0 ? `+${money(extra)}/mo` : "Included";
}

/** "6 service lines · 4 templates · 24 price-book items · 4 calculator flows" */
export function contentsLine(mod: IndustryModule, categoryIds?: readonly string[]): string {
  const contents = moduleContents(mod, categoryIds);
  return [
    plural(contents.categories, "service line"),
    plural(contents.templates, "template"),
    plural(contents.priceBook, "price-book item"),
    contents.flows > 0 ? plural(contents.flows, "calculator flow") : "no calculator flow",
  ].join(" · ");
}

/** Step 3 — live industries to activate (multi-select, each optionally narrowed) and what's coming. */
export function StepIndustries({ draft, update, errors }: StepProps): ReactElement {
  const plan = PLAN_BY_ID[draft.plan];

  const toggle = (moduleId: ModuleId, on: boolean): void => {
    const modules = on ? [...draft.modules, moduleId] : draft.modules.filter((id) => id !== moduleId);
    const scope = { ...draft.scope };
    if (!on) delete scope[moduleId];
    update({ modules, scope });
  };

  const setScope = (moduleId: ModuleId, categoryIds: string[] | undefined): void => {
    const scope = { ...draft.scope };
    if (categoryIds) scope[moduleId] = categoryIds;
    else delete scope[moduleId];
    update({ scope });
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground text-sm">
        {plan.name} includes {plural(plan.modulesIncluded, "industry", "industries")}; each one beyond that adds its
        monthly add-on.
      </p>

      <div className="flex flex-col gap-3">
        {LIVE_MODULES.map((mod) => (
          <IndustryTile
            error={errors[`scope:${mod.id}`]}
            key={mod.id}
            module={mod}
            onScope={(ids) => setScope(mod.id, ids)}
            onToggle={(on) => toggle(mod.id, on)}
            price={priceLabel(draft, mod.id)}
            scope={draft.scope[mod.id]}
            selected={draft.modules.includes(mod.id)}
          />
        ))}
        {errors.modules && (
          <p className="text-destructive-foreground text-sm" role="alert">
            {errors.modules}
          </p>
        )}
      </div>

      <section className="flex flex-col gap-3">
        <h4 className="font-medium text-muted-foreground text-xs">Coming soon</h4>
        <ul className="grid grid-cols-1 gap-2 @md:grid-cols-2 @2xl:grid-cols-3">
          {COMING_SOON_MODULES.map((mod) => (
            <li
              aria-disabled="true"
              className="flex items-center gap-3 rounded-xl border border-dashed px-3 py-2.5 text-muted-foreground"
              key={mod.id}
            >
              <ModuleIcon className="opacity-64 grayscale" moduleId={mod.id} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm">{mod.name}</span>
              <Badge size="sm" variant="outline">
                Soon
              </Badge>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function IndustryTile({
  module: mod,
  selected,
  scope,
  price,
  error,
  onToggle,
  onScope,
}: {
  module: IndustryModule;
  selected: boolean;
  scope: string[] | undefined;
  price: string;
  error: string | undefined;
  onToggle: (on: boolean) => void;
  onScope: (categoryIds: string[] | undefined) => void;
}): ReactElement {
  const narrowed = scope !== undefined;
  const all = mod.serviceCategories.length;
  const granted = mod.serviceCategories.filter((category) => scope?.includes(category.id));

  return (
    <div
      className={cn(
        "rounded-xl border bg-card transition-[border-color,box-shadow] duration-200 ease-(--ease-out-quint)",
        selected && [mod.tone.border, "shadow-xs"],
      )}
    >
      <label className="flex cursor-pointer items-start gap-3 p-4">
        <Checkbox checked={selected} className="mt-2.5" onCheckedChange={(on) => onToggle(on)} />
        <ModuleIcon moduleId={mod.id} size="lg" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate font-semibold text-sm">{mod.name}</span>
            <span
              className={cn(
                "nums shrink-0 text-xs",
                price === "Included" ? "font-medium text-success-foreground" : "text-muted-foreground",
              )}
            >
              {price}
            </span>
          </span>
          <span className="text-muted-foreground text-xs leading-4">{mod.tagline}</span>
          <span className="nums mt-1 text-[13px] text-foreground/80 leading-5">
            {contentsLine(mod, narrowed && granted.length > 0 ? scope : undefined)}
          </span>
        </span>
      </label>

      {selected && (
        <div className="flex flex-col gap-3 border-t px-4 pt-3 pb-4 transition-[opacity,translate] duration-200 ease-(--ease-out-quint) starting:-translate-y-1 starting:opacity-0 motion-reduce:transition-none">
          <RadioGroup
            aria-label={`${mod.name} service lines`}
            className="flex flex-row flex-wrap gap-x-5 gap-y-2"
            onValueChange={(value) => onScope(value === "all" ? undefined : [])}
            value={narrowed ? "some" : "all"}
          >
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Radio value="all" />
              All {number(all)} service lines
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Radio value="some" />
              Choose service lines
            </label>
          </RadioGroup>

          {narrowed && (
            <>
              <ScopeChecklist
                className="-mx-2.5"
                invalid={Boolean(error)}
                module={mod}
                onChange={(ids) => onScope(ids)}
                value={scope}
              />
              {error ? (
                <p className="text-destructive-foreground text-xs" role="alert">
                  {error}
                </p>
              ) : (
                <p className="text-muted-foreground text-xs">
                  {describeScope({ module: mod, scoped: true, granted: granted.map((c) => ({ ...c, moduleId: mod.id })) })} —
                  the company sees only these services, templates, prices and calculator flows.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

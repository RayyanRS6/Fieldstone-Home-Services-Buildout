import type { ReactElement } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { ModuleIcon } from "@/components/shared/module-badge";
import { NumberTicker } from "@/components/shared/number-ticker";
import { MODULE_BY_ID } from "@/data/modules";
import { PLAN_BY_ID } from "@/data/plans";
import { money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { describeScope } from "@/store";
import type { ModuleId } from "@/types";
import { splitModules } from "../metrics";
import { type CompanyDraft, companyInitials, draftMrr, type GhlTestState, slugify, TRIAL_DAYS } from "./draft";

/** "Bathroom remodels only" for a narrowed module in the draft, "All service lines" otherwise. */
export function draftScopeLabel(draft: Pick<CompanyDraft, "scope">, moduleId: ModuleId): string {
  const mod = MODULE_BY_ID[moduleId];
  const chosen = draft.scope[moduleId];
  if (!chosen || chosen.length === 0 || chosen.length === mod.serviceCategories.length) return "All service lines";
  const granted = mod.serviceCategories
    .filter((category) => chosen.includes(category.id))
    .map((category) => ({ ...category, moduleId }));
  return describeScope({ module: mod, scoped: true, granted });
}

/** Plan price, each industry as included or an add-on, and the monthly total. */
export function PriceLines({ draft, className }: { draft: CompanyDraft; className?: string }): ReactElement {
  const plan = PLAN_BY_ID[draft.plan];
  const split = splitModules(draft.plan, draft.modules);
  return (
    <div className={cn("flex flex-col gap-2 text-sm", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span>{plan.name} plan</span>
        <span className="nums tabular-nums">{money(plan.priceMonthly)}</span>
      </div>
      {draft.modules.length === 0 && <p className="text-muted-foreground text-xs">No industries yet</p>}
      {draft.modules.map((moduleId) => {
        const addOn = split.addOns.find((a) => a.moduleId === moduleId);
        return (
          <div className="flex items-start justify-between gap-3" key={moduleId}>
            <span className="flex min-w-0 items-start gap-2">
              <ModuleIcon className="mt-px" moduleId={moduleId} size="sm" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate leading-5">{MODULE_BY_ID[moduleId].name}</span>
                <span className="truncate text-muted-foreground text-xs leading-4">{draftScopeLabel(draft, moduleId)}</span>
              </span>
            </span>
            <span className={cn("nums shrink-0 tabular-nums leading-5", !addOn && "text-muted-foreground text-xs")}>
              {addOn ? `+${money(addOn.price)}` : "Included"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** The running monthly total. */
export function MrrTotal({ draft, className }: { draft: CompanyDraft; className?: string }): ReactElement {
  return (
    <span className={cn("nums inline-flex items-baseline gap-1", className)}>
      <NumberTicker className="font-semibold text-brand tracking-tight" format={money} value={draftMrr(draft)} />
      <span className="text-muted-foreground text-xs">/ mo</span>
    </span>
  );
}

/** The live summary beside the steps: who the company is, what it buys and what it will pay. */
export function WizardSummary({ draft, test }: { draft: CompanyDraft; test: GhlTestState }): ReactElement {
  const slug = slugify(draft.name);
  const plan = PLAN_BY_ID[draft.plan];
  const ghl =
    draft.ghlMode === "later"
      ? "Connect later"
      : test.status === "passed"
        ? "Connected"
        : draft.locationId
          ? "Not tested yet"
          : "Waiting for a location ID";

  return (
    <div className="flex h-full flex-col gap-5">
      <p className="font-medium text-muted-foreground text-xs">Summary</p>
      <div className="flex items-center gap-3">
        <CompanyAvatar
          company={{
            name: draft.name || "New company",
            initials: companyInitials(draft.name) || "NC",
            brandColor: draft.brandColor,
          }}
          size="lg"
        />
        <div className="flex min-w-0 flex-col">
          <span className={cn("truncate font-semibold text-sm", !draft.name.trim() && "text-muted-foreground")}>
            {draft.name.trim() || "New company"}
          </span>
          <span className="truncate text-muted-foreground text-xs">
            {draft.city.trim() ? `${draft.city.trim()}${draft.state ? `, ${draft.state}` : ""}` : "Location"}
            {slug && <span className="font-mono"> · /{slug}</span>}
          </span>
        </div>
      </div>

      <dl className="flex flex-col gap-2 border-t pt-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Seats</dt>
          <dd className="nums">{plural(plan.seatsIncluded, "seat")}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Starts as</dt>
          <dd>{draft.trial ? `${TRIAL_DAYS}-day trial` : "Onboarding"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">GoHighLevel</dt>
          <dd className={cn(test.status === "passed" && draft.ghlMode === "now" && "text-success-foreground")}>{ghl}</dd>
        </div>
      </dl>

      <PriceLines className="border-t pt-4" draft={draft} />

      <div className="mt-auto flex flex-col gap-1 border-t pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-medium text-sm">Monthly total</span>
          <MrrTotal className="text-xl" draft={draft} />
        </div>
        <p className="text-muted-foreground text-xs">
          {draft.trial ? `Free for ${TRIAL_DAYS} days, then billed monthly` : "Billed monthly once onboarding is done"}
        </p>
      </div>
    </div>
  );
}

import type { ReactElement, ReactNode } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { Button } from "@/components/ui/button";
import { MODULE_BY_ID } from "@/data/modules";
import { PLAN_BY_ID } from "@/data/plans";
import { plural } from "@/lib/format";
import { type CompanyDraft, companyInitials, type GhlTestState, normalizeWebsite, slugify, type StepId, TRIAL_DAYS } from "./draft";
import { contentsLine } from "./step-industries";
import { MrrTotal, PriceLines } from "./summary";

function Section({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <section className="flex flex-col gap-3 border-t pt-4 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-semibold text-sm">{title}</h4>
        <Button className="-me-2" onClick={onEdit} size="sm" variant="ghost">
          Edit
        </Button>
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** Step 5 — everything at a glance before the account is created. */
export function StepReview({
  draft,
  test,
  onEdit,
}: {
  draft: CompanyDraft;
  test: GhlTestState;
  onEdit: (step: StepId) => void;
}): ReactElement {
  const plan = PLAN_BY_ID[draft.plan];
  const connected = draft.ghlMode === "now" && test.status === "passed";

  return (
    <div className="flex flex-col gap-4">
      <Section onEdit={() => onEdit("company")} title="Company">
        <div className="flex items-center gap-3">
          <CompanyAvatar
            company={{ name: draft.name, initials: companyInitials(draft.name), brandColor: draft.brandColor }}
            size="lg"
          />
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-sm">{draft.name.trim()}</span>
            <span className="truncate text-muted-foreground text-xs">
              {draft.city.trim()}, {draft.state} · <span className="font-mono">/estimate/{slugify(draft.name)}</span>
            </span>
          </div>
        </div>
        <dl className="flex flex-col gap-2">
          <Row label="Owner">
            {draft.ownerName.trim()} · {draft.ownerEmail.trim()}
          </Row>
          {draft.phone && <Row label="Phone">{draft.phone}</Row>}
          {draft.website.trim() && <Row label="Website">{normalizeWebsite(draft.website)}</Row>}
        </dl>
      </Section>

      <Section onEdit={() => onEdit("plan")} title="Plan">
        <dl className="flex flex-col gap-2">
          <Row label="Plan">
            {plan.name} · {plural(plan.seatsIncluded, "seat")} ·{" "}
            {plural(plan.modulesIncluded, "industry", "industries")} included
          </Row>
          <Row label="Starts as">{draft.trial ? `${TRIAL_DAYS}-day free trial` : "Onboarding — billing starts when it's done"}</Row>
        </dl>
      </Section>

      <Section onEdit={() => onEdit("industries")} title="Industries">
        <ul className="flex flex-col gap-2">
          {draft.modules.map((moduleId) => {
            const chosen = draft.scope[moduleId];
            return (
              <li className="text-sm" key={moduleId}>
                <span className="font-medium">{MODULE_BY_ID[moduleId].name}</span>
                <span className="text-muted-foreground"> · {contentsLine(MODULE_BY_ID[moduleId], chosen)}</span>
              </li>
            );
          })}
        </ul>
        <PriceLines className="rounded-xl bg-muted/56 p-3" draft={draft} />
      </Section>

      <Section onEdit={() => onEdit("ghl")} title="GoHighLevel">
        <dl className="flex flex-col gap-2">
          <Row label="Status">{connected ? "Connected — first sync runs on create" : "Not connected — connect it later"}</Row>
          {connected && (
            <Row label="Location ID">
              <span className="font-mono text-xs">{draft.locationId}</span>
            </Row>
          )}
        </dl>
      </Section>

      <div className="flex items-baseline justify-between gap-3 rounded-xl border p-4">
        <span className="flex flex-col">
          <span className="font-medium text-sm">Monthly total</span>
          <span className="text-muted-foreground text-xs">
            {draft.trial ? `Free for ${TRIAL_DAYS} days, then billed monthly` : "Billed monthly"}
          </span>
        </span>
        <MrrTotal className="text-2xl" draft={draft} />
      </div>
    </div>
  );
}

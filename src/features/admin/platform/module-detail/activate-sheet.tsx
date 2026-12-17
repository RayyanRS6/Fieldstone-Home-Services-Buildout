import { type ReactElement, useState } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { FormSheet } from "@/components/shared/form-sheet";
import { CompanyStatusBadge } from "@/components/shared/status-badge";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { PLAN_BY_ID } from "@/data/plans";
import { money, plural } from "@/lib/format";
import type { Company, IndustryModule } from "@/types";
import { mrrChange } from "../selectors";

/** "+$99/mo" · "Included in Scale" · "Billed again once reactivated" */
function billingNote(company: Company, mod: IndustryModule): string {
  if (company.status === "suspended") return "Not billed while suspended";
  const change = mrrChange(company, mod.id);
  return change > 0 ? `+${money(change)}/mo` : `Included in ${PLAN_BY_ID[company.plan].name}`;
}

/**
 * Pick a company that does not run the module yet and switch it on. The
 * company's workspace receives the price book, templates and an unpublished
 * calculator; its bill follows.
 */
export function ActivateSheet({
  module: mod,
  candidates,
  open,
  onOpenChange,
  onActivate,
}: {
  module: IndustryModule;
  candidates: readonly Company[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onActivate: (company: Company) => void;
}): ReactElement {
  // The choice is a draft; it is cleared whenever the sheet opens again.
  const [choice, setChoice] = useState<string | null>(null);
  const chosen = candidates.find((company) => company.id === choice);

  return (
    <FormSheet
      description={`The workspace gets ${mod.name} services, a price book, estimate templates and a draft calculator.`}
      onOpenChange={(next) => {
        if (next) setChoice(null);
        onOpenChange(next);
      }}
      onSubmit={() => {
        if (!chosen) return false;
        onActivate(chosen);
      }}
      open={open}
      submitDisabled={!chosen}
      submitLabel={chosen ? `Activate for ${chosen.name}` : "Activate"}
      title={`Activate ${mod.name}`}
    >
      <RadioGroup
        aria-label="Company"
        className="gap-0 divide-y rounded-xl border"
        onValueChange={(value) => setChoice(String(value))}
        value={choice}
      >
        {candidates.map((company) => (
          <label
            className="flex cursor-pointer items-center gap-3 px-3 py-3 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-accent/48 has-data-checked:bg-accent/64"
            key={company.id}
          >
            <Radio value={company.id} />
            <CompanyAvatar company={company} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-sm">{company.name}</span>
              <span className="block truncate text-muted-foreground text-xs">
                {PLAN_BY_ID[company.plan].name} ·{" "}
                {company.modules.length === 0 ? "No industries yet" : plural(company.modules.length, "industry", "industries")}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className="nums text-muted-foreground text-xs">{billingNote(company, mod)}</span>
              {company.status !== "active" && <CompanyStatusBadge size="sm" status={company.status} />}
            </span>
          </label>
        ))}
      </RadioGroup>
    </FormSheet>
  );
}

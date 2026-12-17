import { differenceInCalendarDays, startOfDay } from "date-fns";
import type { ReactElement } from "react";
import { DateField } from "@/components/shared/date-fields";
import { FormField, FormRow } from "@/components/shared/form-field";
import { MoneyInput, PercentInput } from "@/components/shared/inputs";
import { SectionCard } from "@/components/shared/section-card";
import { useNow } from "@/components/shell/sync-clock";
import { Textarea } from "@/components/ui/textarea";
import { money, percent, plural } from "@/lib/format";
import { useCatalog } from "@/store";
import type { EstimateDraft } from "./draft";
import { jobExample } from "./examples";
import { StepTitle } from "./step-title";

export interface PricingSectionProps {
  draft: EstimateDraft;
  update: (changes: Partial<EstimateDraft>) => void;
  /** The required lines' total, which a discount cannot exceed. */
  subtotal: number;
  defaultTaxRate: number;
}

export function PricingSection({ draft, update, subtotal, defaultTaxRate }: PricingSectionProps): ReactElement {
  const today = startOfDay(useNow(60_000));
  const days = differenceInCalendarDays(draft.validUntil, today);
  const tooMuch = draft.discount > subtotal && draft.discount > 0;
  return (
    <SectionCard
      description="What comes off, what’s added, and how long the price holds."
      title={<StepTitle step={4}>Pricing</StepTitle>}
    >
      <FormRow className="@xl:grid-cols-3">
        <FormField
          hint={
            tooMuch
              ? `More than the subtotal — the estimate takes off ${money(subtotal)} at most.`
              : "Dollars off the subtotal, before tax."
          }
          label="Discount"
          optional
        >
          <MoneyInput
            onChange={(discount) => update({ discount: discount ?? 0 })}
            value={draft.discount > 0 ? draft.discount : undefined}
          />
        </FormField>
        <FormField
          hint={
            draft.taxRate === defaultTaxRate
              ? "Your default rate, from Settings."
              : `Your default is ${percent(defaultTaxRate, 2)}.`
          }
          label="Sales tax"
        >
          <PercentInput onChange={(taxRate) => update({ taxRate })} value={draft.taxRate} />
        </FormField>
        <FormField
          hint={days === 0 ? "Expires at the end of today." : `${plural(days, "day")} from today.`}
          label="Valid until"
        >
          <DateField
            min={today}
            onChange={(validUntil) => {
              if (validUntil) update({ validUntil: startOfDay(validUntil) });
            }}
            value={draft.validUntil}
          />
        </FormField>
      </FormRow>
    </SectionCard>
  );
}

export interface ScopeSectionProps {
  draft: EstimateDraft;
  update: (changes: Partial<EstimateDraft>) => void;
  /** The applied template's name, if the scope came from one. */
  templateName?: string;
}

export function ScopeSection({ draft, update, templateName }: ScopeSectionProps): ReactElement {
  const example = jobExample(useCatalog(), draft.moduleId);
  return (
    <SectionCard
      contentClassName="flex flex-col gap-5"
      description="Plain words the customer reads above the prices."
      title={<StepTitle step={5}>Scope & terms</StepTitle>}
    >
      <FormField
        hint={
          templateName
            ? `Filled in from “${templateName}” — make it about this home.`
            : "What’s included, what isn’t, and how long the work takes."
        }
        label="Scope of work"
      >
        <Textarea
          className="min-h-28"
          onChange={(event) => update({ scope: event.target.value })}
          placeholder={example.scope ?? "What you’ll do, what’s included, and how long the work takes…"}
          value={draft.scope}
        />
      </FormField>
      <FormField hint="Deposit, payment and warranty — printed under the totals." label="Terms">
        <Textarea onChange={(event) => update({ terms: event.target.value })} value={draft.terms} />
      </FormField>
    </SectionCard>
  );
}

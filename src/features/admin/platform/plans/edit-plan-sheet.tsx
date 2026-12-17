import { type ReactElement, useState } from "react";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { MoneyInput, QuantityInput, TagInput } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { notify } from "@/lib/notify";
import type { Plan } from "@/types";

interface PlanDraft {
  name: string;
  description: string;
  priceMonthly: number | undefined;
  priceYearly: number | undefined;
  seatsIncluded: number;
  modulesIncluded: number;
  features: string[];
  highlighted: boolean;
}

function draftOf(plan: Plan): PlanDraft {
  return {
    name: plan.name,
    description: plan.description,
    priceMonthly: plan.priceMonthly,
    priceYearly: plan.priceYearly,
    seatsIncluded: plan.seatsIncluded,
    modulesIncluded: plan.modulesIncluded,
    features: plan.features,
    highlighted: plan.highlighted ?? false,
  };
}

/**
 * The plan editor. Decorative in this prototype: it opens on the plan's real
 * values and confirms a save, but published prices stay as they are — the
 * billing provider owns them.
 */
export function EditPlanSheet({
  plan,
  open,
  onOpenChange,
}: {
  plan: Plan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const [draft, setDraft] = useState<PlanDraft>(() => draftOf(plan));
  const set = <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]): void =>
    setDraft((current) => ({ ...current, [key]: value }));
  const missingName = draft.name.trim() === "";

  return (
    <FormSheet
      description="Changes go out with the next pricing update; existing companies move to them at renewal."
      onOpenChange={onOpenChange}
      onSubmit={() => {
        if (missingName) return false;
        notify.success(
          `${draft.name.trim()} changes saved`,
          "They go out with the next pricing update; existing companies move to them at renewal.",
        );
      }}
      open={open}
      size="lg"
      submitDisabled={missingName || draft.priceMonthly === undefined || draft.priceYearly === undefined}
      submitLabel="Save plan"
      title={`Edit ${plan.name}`}
    >
      <FormSection title="Plan">
        <FormField error={missingName ? "Give the plan a name" : undefined} htmlFor="plan-name" label="Name" required>
          <Input id="plan-name" onChange={(event) => set("name", event.target.value)} value={draft.name} />
        </FormField>
        <FormField htmlFor="plan-description" label="Description">
          <Textarea
            id="plan-description"
            onChange={(event) => set("description", event.target.value)}
            rows={2}
            value={draft.description}
          />
        </FormField>
      </FormSection>

      <FormSection description="Industries beyond the included count bill as add-ons." title="Price and allowance">
        <FormRow>
          <FormField label="Monthly price" required>
            <MoneyInput cents={false} onChange={(value) => set("priceMonthly", value)} value={draft.priceMonthly} />
          </FormField>
          <FormField hint="Usually ten times the monthly price" label="Yearly price" required>
            <MoneyInput cents={false} onChange={(value) => set("priceYearly", value)} value={draft.priceYearly} />
          </FormField>
        </FormRow>
        <FormRow>
          <FormField label="Seats included">
            <QuantityInput max={500} min={1} onChange={(value) => set("seatsIncluded", value)} value={draft.seatsIncluded} />
          </FormField>
          <FormField label="Industries included">
            <QuantityInput max={10} min={1} onChange={(value) => set("modulesIncluded", value)} value={draft.modulesIncluded} />
          </FormField>
        </FormRow>
      </FormSection>

      <FormSection title="What’s included">
        <FormField hint="Shown as a checklist on the pricing page, in this order" label="Features">
          <TagInput onChange={(value) => set("features", value)} placeholder="Add a feature" value={draft.features} />
        </FormField>
        <label className="flex items-start justify-between gap-4 text-sm" htmlFor="plan-highlighted">
          <span>
            <span className="font-medium">Mark as most popular</span>
            <span className="block text-muted-foreground text-xs">Highlights this plan on the pricing page</span>
          </span>
          <Switch
            checked={draft.highlighted}
            id="plan-highlighted"
            onCheckedChange={(checked) => set("highlighted", checked)}
          />
        </label>
      </FormSection>
    </FormSheet>
  );
}

import { type ReactElement, useMemo } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { PercentInput, QuantityInput } from "@/components/shared/inputs";
import { SectionCard } from "@/components/shared/section-card";
import { useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { WorkspaceSettings } from "@/types";
import { SavedIndicator } from "../shared/saved-indicator";
import { useSavedFlash } from "../shared/use-saved-flash";
import { useFieldDraft } from "../shared/use-field-draft";
import { TextSetting } from "./text-setting";

type Defaults = Partial<Omit<WorkspaceSettings, "rolePermissions">>;

/** The number the store gives the next record — the same rule as the add actions (never below 1001). */
function nextNumber(numbers: string[]): number {
  return numbers.reduce((max, n) => Math.max(max, Number.parseInt(n.split("-").pop() ?? "0", 10) || 0), 1000) + 1;
}

const PREFIX = /^[A-Z]{2,5}$/;
const validatePrefix = (value: string): string | undefined =>
  PREFIX.test(value) ? undefined : "Use 2 to 5 letters, like EST";
const normalizePrefix = (value: string): string => value.trim().toUpperCase();

function TaxRateField({ value, onCommit }: { value: number; onCommit: (next: number) => void }): ReactElement {
  const field = useFieldDraft({
    value,
    onCommit,
    validate: (next) => (next > 0.15 ? "That's higher than any US sales tax — check the rate" : undefined),
  });
  return (
    <FormField error={field.error} hint="Added to taxable lines on new estimates." label="Sales tax">
      <div className="w-full" {...field.containerProps}>
        <PercentInput digits={3} onChange={field.onChange} value={field.value} />
      </div>
    </FormField>
  );
}

function ValidityField({ value, onCommit }: { value: number; onCommit: (next: number) => void }): ReactElement {
  const field = useFieldDraft({ value, onCommit, normalize: (next) => Math.min(120, Math.max(7, Math.round(next))) });
  return (
    <FormField hint="The expiry date printed on new estimates." label="Estimates valid for">
      <div className="w-full" {...field.containerProps}>
        <QuantityInput max={120} min={7} onChange={field.onChange} unit="days" value={field.value} />
      </div>
    </FormField>
  );
}

export function EstimatesCard(): ReactElement {
  const settings = useWorkspaceSlice("settings");
  const estimates = useWorkspaceSlice("estimates");
  const jobs = useWorkspaceSlice("jobs");
  const actions = useWorkspaceActions();
  const { saved, markSaved } = useSavedFlash();
  const nextEstimate = useMemo(() => nextNumber(estimates.map((e) => e.number)), [estimates]);
  const nextJob = useMemo(() => nextNumber(jobs.map((j) => j.number)), [jobs]);

  const save = (changes: Defaults): void => {
    actions.updateSettings(changes);
    markSaved();
  };

  return (
    <SectionCard
      action={<SavedIndicator corner saved={saved} />}
      description="Defaults for new estimates and jobs. Anything already sent keeps its own terms and number."
      title="Estimates & jobs"
    >
      <FormRow>
        <TaxRateField onCommit={(taxRate) => save({ taxRate })} value={settings.taxRate} />
        <ValidityField onCommit={(estimateValidDays) => save({ estimateValidDays })} value={settings.estimateValidDays} />
        <TextSetting
          hint={
            <>
              Next estimate: <span className="font-mono text-foreground">{`${settings.estimatePrefix}-${nextEstimate}`}</span>
            </>
          }
          inputClassName="font-mono uppercase"
          label="Estimate number prefix"
          maxLength={5}
          normalize={normalizePrefix}
          onCommit={(estimatePrefix) => save({ estimatePrefix })}
          validate={validatePrefix}
          value={settings.estimatePrefix}
        />
        <TextSetting
          hint={
            <>
              Next job: <span className="font-mono text-foreground">{`${settings.jobPrefix}-${nextJob}`}</span>
            </>
          }
          inputClassName="font-mono uppercase"
          label="Job number prefix"
          maxLength={5}
          normalize={normalizePrefix}
          onCommit={(jobPrefix) => save({ jobPrefix })}
          validate={validatePrefix}
          value={settings.jobPrefix}
        />
      </FormRow>
    </SectionCard>
  );
}

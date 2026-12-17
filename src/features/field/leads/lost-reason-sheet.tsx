import type { ReactElement } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { Input } from "@/components/ui/input";
import { syncPhrase, useGhlReach } from "@/features/field/lib/sync-phrase";
import { type ChoiceOption, ChoiceChips } from "@/features/field/today/choice-chips";
import { type FormErrors, hasErrors, useSheetForm } from "@/features/field/today/use-sheet-form";

/** The reasons offices file most; the office reports group lost leads by them. */
const REASONS = [
  "Went with another company",
  "Price too high",
  "Not ready yet",
  "No response",
  "Outside our service area",
  "Doing it themselves",
] as const;

type PresetReason = (typeof REASONS)[number];

const OPTIONS: readonly ChoiceOption<PresetReason>[] = REASONS.map((reason) => ({ value: reason, label: reason }));

interface LostDraft {
  reason: PresetReason | "";
  details: string;
}

export interface LostReasonSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerName: string;
  /** Called with the reason as it should be stored, e.g. "Price too high — got a quote $2k lower". */
  onConfirm: (reason: string) => void;
}

/** Moving a lead to Lost asks why, so the office can learn from it. */
export function LostReasonSheet({ open, onOpenChange, customerName, onConfirm }: LostReasonSheetProps): ReactElement {
  const { draft, update, errors, setErrors } = useSheetForm<LostDraft>(open, () => ({ reason: "", details: "" }));
  const reach = useGhlReach();

  const submit = (): boolean | undefined => {
    const details = draft.details.trim();
    const found: FormErrors<LostDraft> = {
      reason: draft.reason || details ? undefined : "Pick a reason, or write one below.",
    };
    if (hasErrors(found)) {
      setErrors(found);
      return false;
    }
    onConfirm(draft.reason ? `${draft.reason}${details ? ` — ${details}` : ""}` : details);
    return undefined;
  };

  return (
    <FormSheet
      description={`${customerName}'s lead moves to Lost. The office gets the reason, which ${syncPhrase(reach)}.`}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Mark as lost"
      title="Why was it lost?"
    >
      <FormField error={errors.reason} label="Reason">
        <ChoiceChips<PresetReason | "">
          aria-label="Reason"
          onChange={(reason) => update({ reason })}
          options={OPTIONS}
          value={draft.reason}
        />
      </FormField>
      <FormField label="Details" optional={draft.reason !== ""}>
        <Input
          onChange={(event) => {
            update({ details: event.target.value });
            // Either a preset or their own words will do.
            setErrors({});
          }}
          placeholder="Got a lower quote, wants to revisit in spring…"
          value={draft.details}
        />
      </FormField>
    </FormSheet>
  );
}

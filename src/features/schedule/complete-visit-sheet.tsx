import { type ReactElement, useState } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { QuantityInput } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspaceActions } from "@/store";
import type { Appointment, ModuleId } from "@/types";

interface OutcomeDraft {
  summary: string;
  findings: string;
  photosCount: number;
  recommendedNextStep: string;
}

const EMPTY: OutcomeDraft = { summary: "", findings: "", photosCount: 0, recommendedNextStep: "" };

/** Example notes in the visit's own trade, so an HVAC consultation never suggests measuring a bathroom. */
const EXAMPLES: Partial<Record<ModuleId, { summary: string; findings: string }>> = {
  hvac: {
    summary: "Walked the house with the homeowners and agreed on a two-stage furnace in the same spot…",
    findings: "Furnace is 18 years old, 80% AFUE\nReturn duct is undersized upstairs",
  },
  plumbing: {
    summary: "Checked the water heater and the main shutoff with the homeowner and agreed on a tankless swap…",
    findings: "50-gallon tank, 12 years old\nGas line is ½ in. and needs upsizing",
  },
  roofing: {
    summary: "Walked the roof with the homeowners and agreed on a full tear-off before the rains…",
    findings: "Two layers of shingles\nSoft decking around the chimney",
  },
  electrical: {
    summary: "Looked over the panel with the homeowner and agreed on a 200 A upgrade…",
    findings: "100 A panel with no open slots\nNo GFCI protection in the garage",
  },
  renovation: {
    summary: "Walked the space with the homeowners and agreed on a layout…",
    findings: "Bathroom measures 9 ft × 12 ft\nSubfloor is soft near the toilet flange",
  },
};

const GENERIC_EXAMPLE = {
  summary: "Walked the job with the homeowner and agreed on the scope…",
  findings: "Measurements, equipment, anything the estimate needs",
};

export interface CompleteVisitSheetProps {
  appointment: Appointment;
  customerName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The short outcome form that closes a site visit: what was found and agreed,
 * how many photos, and the next step. Saving completes the visit, nudges the
 * lead to "Send estimate" and posts the summary to the GoHighLevel contact.
 */
export function CompleteVisitSheet({ appointment, customerName, open, onOpenChange }: CompleteVisitSheetProps): ReactElement {
  const actions = useWorkspaceActions();
  const [draft, setDraft] = useState<OutcomeDraft>(EMPTY);
  const [error, setError] = useState<string>();

  const change = (next: Partial<OutcomeDraft>): void => setDraft((previous) => ({ ...previous, ...next }));
  const example = EXAMPLES[appointment.moduleId] ?? GENERIC_EXAMPLE;

  return (
    <FormSheet
      description={`${customerName} · ${appointment.title}`}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setDraft(EMPTY);
          setError(undefined);
        }
      }}
      onSubmit={() => {
        const summary = draft.summary.trim();
        if (!summary) {
          setError("Add a line about what you found and agreed on");
          return false;
        }
        actions.completeVisit(appointment.id, {
          summary,
          findings: draft.findings
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean),
          photosCount: draft.photosCount,
          recommendedNextStep: draft.recommendedNextStep.trim(),
        });
        setDraft(EMPTY);
        setError(undefined);
      }}
      open={open}
      submitLabel="Complete visit"
      title="Complete site visit"
    >
      <FormField error={error} label="Summary" required>
        <Textarea
          onChange={(event) => {
            change({ summary: event.target.value });
            if (error) setError(undefined);
          }}
          placeholder={example.summary}
          rows={3}
          value={draft.summary}
        />
      </FormField>
      <FormField hint="One per line: measurements, equipment, anything the estimate needs." label="Findings" optional>
        <Textarea
          onChange={(event) => change({ findings: event.target.value })}
          placeholder={example.findings}
          rows={4}
          value={draft.findings}
        />
      </FormField>
      <FormField label="Recommended next step" optional>
        <Input
          onChange={(event) => change({ recommendedNextStep: event.target.value })}
          placeholder="Send the estimate by Friday"
          value={draft.recommendedNextStep}
        />
      </FormField>
      <FormField label="Photos taken">
        <QuantityInput
          className="sm:w-48"
          max={99}
          onChange={(photosCount) => change({ photosCount })}
          unit="photos"
          value={draft.photosCount}
        />
      </FormField>
    </FormSheet>
  );
}

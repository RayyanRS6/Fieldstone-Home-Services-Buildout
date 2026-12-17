import type { ReactElement } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { useFieldActions } from "@/components/shell/field-screen";
import { Textarea } from "@/components/ui/textarea";
import { LIVE_STATUSES } from "@/features/field/lib/appointments";
import { type ChoiceOption, ChoiceChips } from "@/features/field/today/choice-chips";
import { type FormErrors, hasErrors, useSheetForm } from "@/features/field/today/use-sheet-form";
import { useFieldMember } from "@/store";
import type { Appointment, Job } from "@/types";

type PauseReason = "parts" | "customer" | "weather" | "change_order" | "inspection";

const REASONS: readonly ChoiceOption<PauseReason>[] = [
  { value: "parts", label: "Waiting on parts" },
  { value: "customer", label: "Customer asked" },
  { value: "change_order", label: "Needs a change order" },
  { value: "inspection", label: "Inspection or permit" },
  { value: "weather", label: "Weather" },
];

/** How each reason reads in the note the office gets. */
const REASON_TEXT: Record<PauseReason, string> = {
  parts: "waiting on parts",
  customer: "the customer asked to pause",
  change_order: "the work needs a change order",
  inspection: "waiting on an inspection or permit",
  weather: "weather",
};

interface PauseDraft {
  reason: PauseReason | "";
  details: string;
}

export interface PauseJobSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: Job;
  /** Today's crew day for the job: once under way, the crew's day on site ends with the pause. */
  crewDay?: Appointment;
}

/**
 * "Pause": the job goes on hold with a reason. The reason is posted as an
 * issue on the job, so the office sees why straight away.
 */
export function PauseJobSheet({ open, onOpenChange, job, crewDay }: PauseJobSheetProps): ReactElement {
  const actions = useFieldActions();
  const member = useFieldMember();
  const { draft, update, errors, setErrors } = useSheetForm<PauseDraft>(open, () => ({ reason: "", details: "" }));

  const submit = (): boolean | undefined => {
    const details = draft.details.trim();
    const found: FormErrors<PauseDraft> = {
      details: draft.reason || details ? undefined : "Pick a reason or say what's holding the job up.",
    };
    if (hasErrors(found)) {
      setErrors(found);
      return false;
    }
    const why = draft.reason ? REASON_TEXT[draft.reason] : "";
    const body = why ? `On hold — ${why}${details ? `: ${details}` : "."}` : `On hold: ${details}`;
    actions.addJobNote(job.id, body, "issue");
    // The crew packs up: a day under way is over, so Today moves on to the next stop.
    if (crewDay && LIVE_STATUSES.has(crewDay.status)) actions.setAppointmentStatus(crewDay.id, "completed");
    actions.setJobStatus(job.id, "on_hold");
    if (member.status === "en_route" || member.status === "on_job") actions.updateMember(member.id, { status: "available" });
    return undefined;
  };

  return (
    <FormSheet
      description="The job moves to On hold and the office sees your reason right away."
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Pause job"
      title="Pause this job"
    >
      <FormField label="Why">
        <ChoiceChips<PauseReason | "">
          aria-label="Why the job is paused"
          onChange={(reason) => {
            update({ reason });
            setErrors({});
          }}
          options={REASONS}
          value={draft.reason}
        />
      </FormField>
      <FormField
        error={errors.details}
        hint="Say what's needed to start again and when, if you know."
        label="Details"
        optional={draft.reason !== ""}
      >
        <Textarea
          onChange={(event) => update({ details: event.target.value })}
          placeholder="Special-order parts arrive Monday; the customer is fine with the delay."
          rows={3}
          value={draft.details}
        />
      </FormField>
    </FormSheet>
  );
}

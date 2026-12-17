import type { ReactElement } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { JobPicker } from "@/components/shared/pickers";
import { useFieldActions } from "@/components/shell/field-screen";
import { Textarea } from "@/components/ui/textarea";
import { syncPhrase, useGhlReach } from "@/features/field/lib/sync-phrase";
import { notify } from "@/lib/notify";
import { useFieldMember, useLookups } from "@/store";
import type { JobNote } from "@/types";
import { type ChoiceOption, ChoiceChips } from "./choice-chips";
import { type FormErrors, hasErrors, useSheetForm } from "./use-sheet-form";

const NOTE_KINDS: readonly ChoiceOption<JobNote["kind"]>[] = [
  { value: "note", label: "Note" },
  { value: "update", label: "Update" },
  { value: "issue", label: "Issue" },
];

const PLACEHOLDER: Record<JobNote["kind"], string> = {
  // Trade-neutral on purpose: every company's technicians see these.
  note: "Gate code, where to park, what the customer asked…",
  update: "Day 1 done, inspection booked for Friday…",
  issue: "Found more damage than we quoted for — needs a change order…",
};

const HINT: Record<JobNote["kind"], string> = {
  note: "Only your crew and the office see notes.",
  update: "Posts to the office feed.",
  issue: "Flags the job for the office right away.",
};

interface NoteDraft {
  jobId: string | undefined;
  kind: JobNote["kind"];
  body: string;
}

export interface JobNoteSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselects a job — the stop in hand, or the job screen's own job. */
  jobId?: string;
}

/**
 * "Add a note" to one of the technician's active jobs: a plain note, a
 * progress update or an issue for the office.
 *
 * @example
 * <JobNoteSheet open={open} onOpenChange={setOpen} jobId={job.id} />
 */
export function JobNoteSheet({ open, onOpenChange, jobId }: JobNoteSheetProps): ReactElement {
  const member = useFieldMember();
  const actions = useFieldActions();
  const lookups = useLookups();
  const reach = useGhlReach();
  const { draft, update, errors, setErrors } = useSheetForm<NoteDraft>(open, () => ({
    jobId,
    kind: "note",
    body: "",
  }));

  const submit = (): boolean | undefined => {
    const body = draft.body.trim();
    const found: FormErrors<NoteDraft> = {
      jobId: draft.jobId ? undefined : "Choose the job this note is for.",
      body: body ? undefined : "Write the note first.",
    };
    if (!draft.jobId || hasErrors(found)) {
      setErrors(found);
      return false;
    }
    actions.addJobNote(draft.jobId, body, draft.kind);
    // Plain notes sync quietly; updates and issues already announce themselves.
    if (draft.kind === "note") notify.success("Note added", lookups.job(draft.jobId)?.number);
    return undefined;
  };

  return (
    <FormSheet
      description={`It lands on the job and ${syncPhrase(reach)}.`}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel={draft.kind === "issue" ? "Flag issue" : draft.kind === "update" ? "Post update" : "Add note"}
      title="Add a note"
    >
      <FormField error={errors.jobId} label="Job">
        <JobPicker
          activeOnly
          memberId={member.id}
          onChange={(next) => update({ jobId: next })}
          placeholder="Choose one of your jobs"
          value={draft.jobId}
        />
      </FormField>
      <FormField hint={HINT[draft.kind]} label="Kind">
        <ChoiceChips aria-label="Kind of note" onChange={(kind) => update({ kind })} options={NOTE_KINDS} value={draft.kind} />
      </FormField>
      <FormField error={errors.body} label="Note">
        <Textarea
          onChange={(event) => update({ body: event.target.value })}
          placeholder={PLACEHOLDER[draft.kind]}
          rows={4}
          value={draft.body}
        />
      </FormField>
    </FormSheet>
  );
}

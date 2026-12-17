import { type ReactElement, useState } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { MemberMultiPicker, MemberPicker } from "@/components/shared/pickers";
import { useWorkspaceActions } from "@/store";
import type { Job } from "@/types";

export interface CrewSheetProps {
  job: Job;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Who leads the job and who is on the crew. The lead is always part of the crew. */
export function CrewSheet({ job, open, onOpenChange }: CrewSheetProps): ReactElement {
  const actions = useWorkspaceActions();
  const [leadId, setLeadId] = useState<string | undefined>(job.leadTechId);
  const [crewIds, setCrewIds] = useState<string[]>(job.crewIds);
  const [error, setError] = useState<string | undefined>();
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setLeadId(job.leadTechId);
      setCrewIds(job.crewIds);
      setError(undefined);
    }
  }

  return (
    <FormSheet
      description="The crew sees this job in the technician app; the lead gets the day’s checklist."
      onOpenChange={onOpenChange}
      onSubmit={() => {
        if (!leadId) {
          setError("Pick who leads the job.");
          return false;
        }
        const crew = crewIds.includes(leadId) ? crewIds : [leadId, ...crewIds];
        actions.updateJob(job.id, { leadTechId: leadId, crewIds: [leadId, ...crew.filter((id) => id !== leadId)] });
        return true;
      }}
      open={open}
      size="md"
      submitLabel="Save crew"
      title="Manage crew"
    >
      <FormField error={error} hint="Runs the job on site and closes out the checklist." label="Lead technician" required>
        <MemberPicker
          onChange={(id) => {
            setLeadId(id);
            setError(undefined);
            if (id && !crewIds.includes(id)) setCrewIds((previous) => [id, ...previous]);
          }}
          value={leadId}
        />
      </FormField>
      <FormField hint="Everyone who works this job, the lead included." label="Crew">
        <MemberMultiPicker
          onChange={(ids) => {
            setCrewIds(ids);
            if (leadId && !ids.includes(leadId)) setLeadId(ids[0]);
          }}
          value={crewIds}
        />
      </FormField>
    </FormSheet>
  );
}

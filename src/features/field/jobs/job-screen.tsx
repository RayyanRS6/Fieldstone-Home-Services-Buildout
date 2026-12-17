import { type ReactElement, useMemo, useState } from "react";
import { FieldScreen, FieldSection } from "@/components/shell/field-screen";
import { useNow } from "@/components/shell/sync-clock";
import { hasLaterCrewDay, isOpenStop } from "@/features/field/lib/appointments";
import { ExpenseSheet } from "@/features/field/today/expense-sheet";
import { JobNoteSheet } from "@/features/field/today/job-note-sheet";
import { JobPhotoSheet } from "@/features/field/today/job-photo-sheet";
import { useFieldMember, useLookups, useWorkspaceSlice } from "@/store";
import type { Job } from "@/types";
import { CompleteJobSheet } from "./complete-job-sheet";
import { HoldNotice } from "./hold-notice";
import { JobFooter } from "./job-footer";
import { JobHero } from "./job-hero";
import { JobInfo } from "./job-info";
import { CLOSED_JOB_STATUSES, holdReason, planJob, todaysStop } from "./job-model";
import { JobNotes } from "./job-notes";
import { JobPhotos } from "./job-photos";
import { type JobQuickSheet, JobQuickActions } from "./job-quick-actions";
import { PauseJobSheet } from "./pause-job-sheet";
import { WorkflowSection } from "./workflow-section";

type JobSheet = JobQuickSheet | "pause" | "complete";

/**
 * One job in the technician app: where it stands and where to go, the
 * workflow to tick through, quick ways to log notes, photos and expenses, and
 * the one next step pinned at the bottom.
 */
export function JobScreen({ job }: { job: Job }): ReactElement {
  const lookups = useLookups();
  const member = useFieldMember();
  const appointments = useWorkspaceSlice("appointments");
  const now = useNow();
  const plan = useMemo(() => planJob(job), [job]);
  const todayStop = useMemo(() => todaysStop(appointments, job.id, new Date(now)), [appointments, job.id, now]);
  // Day 2 of 5 on your own crew: the footer walks today's crew day; the job is completed on its last day.
  const walkDay =
    todayStop !== undefined &&
    todayStop.assigneeIds.includes(member.id) &&
    isOpenStop(todayStop) &&
    hasLaterCrewDay(appointments, todayStop, job);
  const customer = lookups.customer(job.customerId);
  const [sheet, setSheet] = useState<JobSheet | null>(null);

  const sheetProps = (name: JobSheet) => ({
    open: sheet === name,
    onOpenChange: (open: boolean) => setSheet(open ? name : null),
  });
  // A closed job is a record now: nothing more is logged against it from the field.
  const open = !CLOSED_JOB_STATUSES.has(job.status);

  return (
    <FieldScreen
      back
      footer={
        <JobFooter
          crewDay={walkDay ? todayStop : undefined}
          job={job}
          onComplete={() => setSheet("complete")}
          onPause={() => setSheet("pause")}
        />
      }
      subtitle={customer?.name}
      title={<span className="font-mono">{job.number}</span>}
    >
      {job.status === "on_hold" && <HoldNotice reason={holdReason(job.notes)} />}

      <JobHero customer={customer} job={job} plan={plan} todayStop={todayStop} />

      <WorkflowSection job={job} plan={plan} />

      {open && (
        <FieldSection title="Quick actions">
          <JobQuickActions onOpen={setSheet} />
        </FieldSection>
      )}

      <JobPhotos onAdd={open ? () => setSheet("photo") : undefined} photos={job.photos} />
      <JobNotes notes={job.notes} onAdd={open ? () => setSheet("note") : undefined} />
      <JobInfo job={job} />

      <JobNoteSheet jobId={job.id} {...sheetProps("note")} />
      <JobPhotoSheet jobId={job.id} {...sheetProps("photo")} />
      <ExpenseSheet jobId={job.id} {...sheetProps("expense")} />
      <PauseJobSheet crewDay={todayStop} job={job} {...sheetProps("pause")} />
      <CompleteJobSheet
        crewDay={todayStop}
        job={job}
        onAddPhoto={() => setSheet("photo")}
        plan={plan}
        {...sheetProps("complete")}
      />
    </FieldScreen>
  );
}

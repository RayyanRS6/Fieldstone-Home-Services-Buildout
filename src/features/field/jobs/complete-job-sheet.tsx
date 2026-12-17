import {
  BellRingIcon,
  CameraIcon,
  CheckIcon,
  CircleAlertIcon,
  CloudUploadIcon,
  ListChecksIcon,
  LoaderCircleIcon,
  type LucideIcon,
  NotebookPenIcon,
  ZapIcon,
} from "lucide-react";
import { type ReactElement, type ReactNode, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { useFieldActions } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { isOpenStop } from "@/features/field/lib/appointments";
import { firstName, plural } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useFieldMember, useLookups, useSyncStatus, useWorkspace } from "@/store";
import type { Appointment, Job } from "@/types";
import { eventsSince, type JobPlan } from "./job-model";

type RowTone = "done" | "pending" | "warning" | "neutral";

const MARKER: Record<RowTone, string> = {
  done: "bg-success/8 text-success-foreground dark:bg-success/16",
  pending: "bg-muted text-muted-foreground",
  warning: "bg-warning/8 text-warning-foreground dark:bg-warning/16",
  neutral: "bg-muted text-foreground",
};

function Row({
  icon: Icon,
  tone,
  title,
  detail,
  spin = false,
}: {
  icon: LucideIcon;
  tone: RowTone;
  title: ReactNode;
  detail?: ReactNode;
  spin?: boolean;
}): ReactElement {
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", MARKER[tone])}>
        <Icon aria-hidden="true" className={cn("size-4.5", spin && "animate-spin")} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col pt-px">
        <span className="text-pretty font-medium text-[15px] leading-5">{title}</span>
        {detail && <span className="mt-0.5 text-pretty text-[13px] text-muted-foreground leading-5">{detail}</span>}
      </span>
    </li>
  );
}

/** Before: what is being signed off, and what is missing. */
function Review({ job, plan, onAddPhoto }: { job: Job; plan: JobPlan; onAddPhoto: () => void }): ReactElement {
  const open = plan.stages.flatMap((stage) => stage.tasks.filter((task) => !task.done));
  const afterPhotos = job.photos.filter((photo) => photo.kind === "after").length;
  const issues = job.notes.filter((note) => note.kind === "issue").length;

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col divide-y">
        {plan.totalTasks > 0 && (
          <Row
            detail={
              open.length > 0
                ? `Still open: ${open
                    .slice(0, 2)
                    .map((task) => task.label)
                    .join("; ")}${open.length > 2 ? ` and ${open.length - 2} more` : ""}.`
                : "Every task in every stage is ticked."
            }
            icon={ListChecksIcon}
            title={
              <span className="nums">
                {plan.doneTasks} of {plural(plan.totalTasks, "task")} done
              </span>
            }
            tone={open.length > 0 ? "warning" : "done"}
          />
        )}
        <Row
          detail={
            afterPhotos > 0
              ? `${plural(afterPhotos, "after photo")} for the customer's record.`
              : "No after photo yet — the office uses it for the review request and the invoice."
          }
          icon={CameraIcon}
          title={<span className="nums">{plural(job.photos.length, "photo")}</span>}
          tone={afterPhotos > 0 ? "done" : "warning"}
        />
        <Row
          detail={issues > 0 ? `${plural(issues, "issue")} flagged to the office.` : "No issues flagged."}
          icon={NotebookPenIcon}
          title={<span className="nums">{plural(job.notes.length, "note")}</span>}
          tone="neutral"
        />
      </ul>

      {afterPhotos === 0 && (
        <Button className="h-11 sm:h-11" onClick={onAddPhoto} variant="outline">
          <CameraIcon aria-hidden="true" />
          Add an after photo first
        </Button>
      )}

      {open.length > 0 && (
        <p className="flex items-start gap-2.5 rounded-xl bg-warning/8 px-3.5 py-3 text-pretty text-sm leading-5 dark:bg-warning/16">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
          <span>
            Completing the job ticks the {plural(open.length, "open task")} for you. If any step was skipped, add a note
            for the office.
          </span>
        </p>
      )}
    </div>
  );
}

/** After: what happened, read from the sync log and the automations the completion set off. */
function Outcome({ job, since }: { job: Job; since: string }): ReactElement {
  const ws = useWorkspace();
  const member = useFieldMember();
  const { paused } = useSyncStatus();
  const customer = useLookups().customer(job.customerId);
  const events = eventsSince(ws.syncEvents, since);
  const pushed = events.find((event) => event.entity === "opportunity" && event.summary.includes(job.number));
  const workflows = ws.automations.filter(
    (automation) => automation.trigger.type === "job_completed" && (automation.lastRunAt ?? "") >= since,
  );

  const sync =
    pushed?.status === "success"
      ? { tone: "done" as const, icon: CloudUploadIcon, title: "Synced to GoHighLevel", spin: false }
      : pushed?.status === "syncing" || pushed?.status === "retrying"
        ? { tone: "pending" as const, icon: LoaderCircleIcon, title: "Syncing to GoHighLevel…", spin: true }
        : {
            tone: "warning" as const,
            icon: CloudUploadIcon,
            title: "Saved — sync queued",
            spin: false,
          };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-3 pt-2 text-center">
        <span className="flex size-14 animate-pop items-center justify-center rounded-full bg-success/8 text-success-foreground dark:bg-success/16">
          <CheckIcon aria-hidden="true" className="size-7" strokeWidth={2.5} />
        </span>
        <div className="flex flex-col gap-1">
          <p className="font-semibold text-xl tracking-tight">Nice work, {firstName(member.name)}</p>
          <p className="text-pretty text-muted-foreground text-sm">
            {job.title} for {customer?.name ?? "the customer"} is closed out.
          </p>
        </div>
      </div>

      <ul className="flex flex-col divide-y" role="status">
        <Row
          detail={
            sync.tone !== "warning"
              ? "The opportunity is marked completed."
              : paused
                ? "Sync is paused while the workspace is suspended — the change waits in the queue until it's reactivated."
                : "GoHighLevel isn't connected right now — the change waits in the queue until it is."
          }
          icon={sync.icon}
          spin={sync.spin}
          title={sync.title}
          tone={sync.tone}
        />
        {workflows.map((automation) => (
          <Row
            detail={automation.description}
            icon={ZapIcon}
            key={automation.id}
            title={`Workflow ‘${automation.ghlWorkflowName}’ started`}
            tone="done"
          />
        ))}
        <Row
          detail="It's on the office board and in the activity feed."
          icon={BellRingIcon}
          title="Office notified"
          tone="done"
        />
      </ul>
    </div>
  );
}

export interface CompleteJobSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: Job;
  plan: JobPlan;
  /** Today's crew day for the job: it closes with the job, so Today moves on to the next stop. */
  crewDay?: Appointment;
  /** Close this sheet and open the photo sheet. */
  onAddPhoto: () => void;
}

/**
 * "Complete job": a short review of tasks, photos and notes (with a warning
 * for unticked tasks), then a success state listing what the completion set
 * off — the GoHighLevel sync, workflows such as the review request, and the
 * office's board.
 */
export function CompleteJobSheet({
  open,
  onOpenChange,
  job,
  plan,
  crewDay,
  onAddPhoto,
}: CompleteJobSheetProps): ReactElement {
  const actions = useFieldActions();
  const member = useFieldMember();
  const customer = useLookups().customer(job.customerId);
  // When this sheet completed the job; reset each time it opens (React's "adjust state on a prop change" pattern).
  const [completedAt, setCompletedAt] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setCompletedAt(null);
  }

  const complete = (): void => {
    setCompletedAt(new Date().toISOString());
    // Today's crew day closes first, so the sync toast ends on the job and the workflow it fired.
    if (crewDay && isOpenStop(crewDay)) actions.setAppointmentStatus(crewDay.id, "completed");
    actions.setJobStatus(job.id, "completed");
    if (member.status === "en_route" || member.status === "on_job") actions.updateMember(member.id, { status: "available" });
    // The sheet's done state says what synced and which workflows started; the shared toast would repeat it.
    notify.dismissSync();
  };

  const done = completedAt !== null;

  return (
    <ResponsiveSheet
      description={
        done ? `${job.number} · ${customer?.name ?? "Customer"}` : `${job.title} for ${customer?.name ?? "the customer"}`
      }
      footer={
        done ? (
          <>
            <Button render={<Link to={paths.field.root} />} variant="outline">
              Back to today
            </Button>
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          </>
        ) : (
          <>
            <Button onClick={() => onOpenChange(false)} variant="outline">
              Not yet
            </Button>
            <Button onClick={complete}>Complete job</Button>
          </>
        )
      }
      onOpenChange={onOpenChange}
      open={open}
      title={done ? "Job complete" : `Complete ${job.number}?`}
    >
      {done ? (
        <Outcome job={job} since={completedAt} />
      ) : (
        <Review job={job} onAddPhoto={onAddPhoto} plan={plan} />
      )}
    </ResponsiveSheet>
  );
}

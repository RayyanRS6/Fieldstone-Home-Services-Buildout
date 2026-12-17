import { TriangleAlertIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { PhotoGrid } from "@/components/shared/photo-tile";
import { Button } from "@/components/ui/button";
import { syncPhrase, useGhlReach } from "@/features/field/lib/sync-phrase";
import { plural } from "@/lib/format";
import type { Appointment } from "@/types";
import { checklistProgress } from "../visit-model";
import { type DraftProblems, filledFindings, nextStepChoice, type StepId, type VisitDraft } from "./flow-model";

function Missing({ children }: { children: ReactNode }): ReactElement {
  return (
    <p className="flex gap-2 text-pretty text-[15px] text-warning-foreground leading-6">
      <TriangleAlertIcon aria-hidden="true" className="mt-1 size-4 shrink-0" />
      {children}
    </p>
  );
}

function ReviewBlock({
  label,
  onEdit,
  children,
}: {
  label: string;
  onEdit: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <section className="flex flex-col gap-1.5 border-t px-4 pt-2 pb-3.5 first:border-t-0" aria-label={label}>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h3 className="text-[13px] text-muted-foreground leading-5">{label}</h3>
        <Button
          aria-label={`Edit ${label.toLowerCase()}`}
          className="-me-2 h-9 px-2.5 font-medium text-[15px] sm:h-9 sm:text-[15px]"
          onClick={onEdit}
          variant="ghost"
        >
          Edit
        </Button>
      </div>
      {children}
    </section>
  );
}

/** Step 5 — everything on one screen before it goes to the office, each part one tap from its step. */
export function ReviewStep({
  stop,
  draft,
  problems,
  customerName,
  onEdit,
}: {
  stop: Appointment;
  draft: VisitDraft;
  problems: DraftProblems;
  customerName: string;
  onEdit: (step: StepId) => void;
}): ReactElement {
  const reach = useGhlReach();
  const progress = checklistProgress(stop.checklist);
  const skipped = stop.checklist.filter((item) => !item.done);
  const findings = filledFindings(draft.findings);
  const choice = nextStepChoice(draft.nextStep);
  const note = draft.officeNote.trim();

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
        <ReviewBlock label="Checklist" onEdit={() => onEdit("checklist")}>
          <p className="nums text-[15px] leading-6">
            <span className="font-medium">
              {progress.done} of {progress.total}
            </span>{" "}
            <span className="text-muted-foreground">done</span>
          </p>
          {skipped.length > 0 && (
            <Missing>
              Not done: {skipped.map((item) => item.label.charAt(0).toLowerCase() + item.label.slice(1)).join("; ")}
            </Missing>
          )}
        </ReviewBlock>

        <ReviewBlock label="Summary" onEdit={() => onEdit("findings")}>
          {problems.summary ? (
            <Missing>No summary yet — add a line or two for the office.</Missing>
          ) : (
            <p className="whitespace-pre-line text-pretty text-[15px] leading-6">{draft.summary.trim()}</p>
          )}
        </ReviewBlock>

        <ReviewBlock label="Measurements" onEdit={() => onEdit("findings")}>
          {findings.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {findings.map((row) => (
                <li className="text-pretty text-[15px] leading-6" key={row.id}>
                  <span className="font-medium">{row.label.trim()}:</span> {row.value.trim()}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-muted-foreground leading-6">None recorded</p>
          )}
        </ReviewBlock>

        <ReviewBlock label="Photos" onEdit={() => onEdit("photos")}>
          {draft.photos.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="nums text-[15px] leading-6">{plural(draft.photos.length, "photo")}</p>
              <PhotoGrid max={4} photos={draft.photos} />
            </div>
          ) : (
            <p className="text-[15px] text-muted-foreground leading-6">No photos</p>
          )}
        </ReviewBlock>

        <ReviewBlock label="Next step" onEdit={() => onEdit("next")}>
          {choice ? (
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                <choice.icon aria-hidden="true" className="size-4.5" />
              </span>
              {/* One line sits on the tile's centre; a note runs on below it. */}
              <div className="flex min-h-9 min-w-0 flex-col justify-center">
                <p className="font-medium text-[15px] leading-6">{choice.label}</p>
                {note && <p className="text-pretty text-[15px] text-muted-foreground leading-6">“{note}”</p>}
              </div>
            </div>
          ) : (
            <Missing>Choose what should happen next.</Missing>
          )}
        </ReviewBlock>
      </div>
      <p className="text-pretty px-1 text-[13px] text-muted-foreground leading-5">
        Submitting closes the visit, saves it to {customerName}'s record and {syncPhrase(reach, { it: true })}.
      </p>
    </div>
  );
}

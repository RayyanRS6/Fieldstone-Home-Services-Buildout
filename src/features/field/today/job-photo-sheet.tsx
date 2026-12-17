import { CameraIcon, RefreshCwIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { PhotoTile } from "@/components/shared/photo-tile";
import { JobPicker } from "@/components/shared/pickers";
import { useFieldActions } from "@/components/shell/field-screen";
import { Input } from "@/components/ui/input";
import { syncPhrase, useGhlReach } from "@/features/field/lib/sync-phrase";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useFieldMember, useLookups } from "@/store";
import type { JobPhoto } from "@/types";
import { type ChoiceOption, ChoiceChips } from "./choice-chips";
import { type FormErrors, hasErrors, useSheetForm } from "./use-sheet-form";

const PHOTO_KINDS: readonly ChoiceOption<JobPhoto["kind"]>[] = [
  { value: "before", label: "Before" },
  { value: "progress", label: "In progress" },
  { value: "after", label: "After" },
];

interface PhotoDraft {
  jobId: string | undefined;
  kind: JobPhoto["kind"];
  caption: string;
  /** The captured shot — the prototype paints photos from a hue. */
  shot: number | undefined;
}

const CAPTURE =
  "flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/48 text-muted-foreground outline-none transition-[background-color,border-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]";

function Capture({
  shot,
  kind,
  invalid,
  onShoot,
}: {
  shot: number | undefined;
  kind: JobPhoto["kind"];
  invalid: boolean;
  onShoot: () => void;
}): ReactElement {
  if (shot === undefined) {
    return (
      <button
        aria-invalid={invalid || undefined}
        className={cn(CAPTURE, "aspect-video", invalid && "border-destructive/48")}
        onClick={onShoot}
        type="button"
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-background text-foreground shadow-xs/5">
          <CameraIcon aria-hidden="true" className="size-6" />
        </span>
        <span className="font-medium text-[15px] text-foreground">Take photo</span>
      </button>
    );
  }
  return (
    <div className="relative w-full">
      <PhotoTile aspect="video" hue={shot} kind={kind} />
      <button
        className="absolute end-2 bottom-2 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-black/55 px-3 font-medium text-[13px] text-white outline-none backdrop-blur-sm transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-black/65 focus-visible:ring-2 focus-visible:ring-white active:scale-[0.96]"
        onClick={onShoot}
        type="button"
      >
        <RefreshCwIcon aria-hidden="true" className="size-3.5" />
        Retake
      </button>
    </div>
  );
}

export interface JobPhotoSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselects a job — the stop in hand, or the job screen's own job. */
  jobId?: string;
}

/**
 * "Add photo" to one of the technician's active jobs: take the shot, tag it
 * before / in progress / after, caption it.
 *
 * @example
 * <JobPhotoSheet open={open} onOpenChange={setOpen} jobId={job.id} />
 */
export function JobPhotoSheet({ open, onOpenChange, jobId }: JobPhotoSheetProps): ReactElement {
  const member = useFieldMember();
  const actions = useFieldActions();
  const lookups = useLookups();
  const reach = useGhlReach();
  const { draft, update, errors, setErrors } = useSheetForm<PhotoDraft>(open, () => ({
    jobId,
    kind: "progress",
    caption: "",
    shot: undefined,
  }));

  const submit = (): boolean | undefined => {
    const caption = draft.caption.trim();
    const found: FormErrors<PhotoDraft> = {
      jobId: draft.jobId ? undefined : "Choose the job this photo is for.",
      shot: draft.shot === undefined ? "Take the photo first." : undefined,
      caption: caption ? undefined : "Add a short caption so the office knows what it shows.",
    };
    if (!draft.jobId || hasErrors(found)) {
      setErrors(found);
      return false;
    }
    actions.addJobPhoto(draft.jobId, caption, draft.kind);
    notify.success("Photo added", `${lookups.job(draft.jobId)?.number ?? "Job"} · ${caption}`);
    return undefined;
  };

  return (
    <FormSheet
      description={`It goes into the job's gallery and ${syncPhrase(reach)}.`}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Add photo"
      title="Add photo"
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
      <FormField error={errors.shot} label="Photo">
        <Capture
          invalid={errors.shot !== undefined}
          kind={draft.kind}
          onShoot={() => update({ shot: Math.floor(Math.random() * 360) })}
          shot={draft.shot}
        />
      </FormField>
      <FormField label="Stage">
        <ChoiceChips aria-label="Photo stage" onChange={(kind) => update({ kind })} options={PHOTO_KINDS} value={draft.kind} />
      </FormField>
      <FormField error={errors.caption} label="Caption">
        <Input
          onChange={(event) => update({ caption: event.target.value })}
          placeholder="What it shows, e.g. the work area"
          value={draft.caption}
        />
      </FormField>
    </FormSheet>
  );
}

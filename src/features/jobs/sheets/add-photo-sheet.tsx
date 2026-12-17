import { type ChangeEvent, type ReactElement, useState } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { PhotoTile } from "@/components/shared/photo-tile";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { useWorkspaceActions } from "@/store";
import type { Job, JobPhoto } from "@/types";
import { PHOTO_KINDS } from "../detail/photos-tab";

/** A soft hue for the preview, derived from the job so it does not flicker while typing. */
function previewHue(job: Job): number {
  let hash = 0;
  for (const char of job.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

export interface AddPhotoSheetProps {
  job: Job;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Caption and kind for a new job photo (the prototype draws the picture itself). */
export function AddPhotoSheet({ job, open, onOpenChange }: AddPhotoSheetProps): ReactElement {
  const actions = useWorkspaceActions();
  const [caption, setCaption] = useState("");
  const [kind, setKind] = useState<JobPhoto["kind"]>("progress");
  const [error, setError] = useState<string | undefined>();
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCaption("");
      setKind(job.status === "scheduled" ? "before" : job.progress >= 100 ? "after" : "progress");
      setError(undefined);
    }
  }

  return (
    <FormSheet
      description={`Shared with the crew and synced to ${job.number}’s contact in GoHighLevel.`}
      onOpenChange={onOpenChange}
      onSubmit={() => {
        const text = caption.trim();
        if (!text) {
          setError("Say what the photo shows.");
          return false;
        }
        actions.addJobPhoto(job.id, text, kind);
        return true;
      }}
      open={open}
      submitLabel="Add photo"
      title="Add photo"
    >
      <PhotoTile aspect="video" caption={caption.trim() || undefined} hue={previewHue(job)} kind={kind} />
      <FormField label="Kind">
        <SegmentedControl aria-label="Kind of photo" className="w-full" role="radiogroup">
          {PHOTO_KINDS.map((option) => (
            <SegmentedControlItem
              aria-checked={kind === option.kind}
              className="flex-1"
              data-pressed={kind === option.kind ? "" : undefined}
              key={option.kind}
              onClick={() => setKind(option.kind)}
              role="radio"
            >
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </FormField>
      <FormField error={error} hint={PHOTO_KINDS.find((option) => option.kind === kind)?.hint} label="Caption" required>
        <Input
          autoComplete="off"
          data-testid="photo-caption"
          maxLength={80}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            setCaption(event.target.value);
            setError(undefined);
          }}
          placeholder="Condenser pad, east side"
          value={caption}
        />
      </FormField>
    </FormSheet>
  );
}

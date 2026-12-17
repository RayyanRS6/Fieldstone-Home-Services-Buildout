import { RefreshCwIcon, Trash2Icon } from "lucide-react";
import type { ReactElement } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { type PhotoKind, PhotoTile } from "@/components/shared/photo-tile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type ChoiceOption, ChoiceChips } from "@/features/field/today/choice-chips";
import { useSheetForm } from "@/features/field/today/use-sheet-form";
import { type DraftPhoto, draftId } from "./flow-model";

const PHOTO_KINDS: readonly ChoiceOption<PhotoKind>[] = [
  { value: "before", label: "Before" },
  { value: "progress", label: "In progress" },
  { value: "after", label: "After" },
];

/** The prototype has no camera: a "shot" is a hue the photo tile paints from. */
function takeShot(): number {
  return Math.floor(Math.random() * 360);
}

export interface PhotoSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The photo being changed; leave it out to add a new one. */
  photo: DraftPhoto | undefined;
  /** Stage a new photo starts on. */
  defaultKind: PhotoKind;
  onSave: (photo: DraftPhoto) => void;
  onRemove: (photoId: string) => void;
}

/**
 * Add or change one visit photo: the shot (retake it), its stage and a
 * caption. Photos stay in the draft until the visit is submitted.
 */
export function PhotoSheet({ open, onOpenChange, photo, defaultKind, onSave, onRemove }: PhotoSheetProps): ReactElement {
  const editing = photo !== undefined;
  const { draft, update } = useSheetForm<DraftPhoto>(
    open,
    () => photo ?? { id: draftId("photo"), hue: takeShot(), kind: defaultKind, caption: "" },
  );

  return (
    <FormSheet
      description={editing ? undefined : "Saved with the visit when you submit it."}
      footerStart={
        editing ? (
          <Button
            onClick={() => {
              onRemove(draft.id);
              onOpenChange(false);
            }}
            variant="destructive-outline"
          >
            <Trash2Icon aria-hidden="true" />
            Remove photo
          </Button>
        ) : undefined
      }
      onOpenChange={onOpenChange}
      onSubmit={() => onSave({ ...draft, caption: draft.caption.trim() })}
      open={open}
      submitLabel={editing ? "Save photo" : "Add photo"}
      title={editing ? "Photo" : "Add photo"}
    >
      <div className="relative w-full">
        <PhotoTile aspect="video" caption={draft.caption.trim() || undefined} hue={draft.hue} kind={draft.kind} />
        <button
          className="absolute end-2 top-2 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-black/55 px-3 font-medium text-[13px] text-white outline-none backdrop-blur-sm transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-black/65 focus-visible:ring-2 focus-visible:ring-white active:scale-[0.96]"
          onClick={() => update({ hue: takeShot() })}
          type="button"
        >
          <RefreshCwIcon aria-hidden="true" className="size-3.5" />
          Retake
        </button>
      </div>
      <FormField label="Stage">
        <ChoiceChips aria-label="Photo stage" onChange={(kind) => update({ kind })} options={PHOTO_KINDS} value={draft.kind} />
      </FormField>
      <FormField label="Caption" optional>
        <Input
          onChange={(event) => update({ caption: event.target.value })}
          placeholder="What it shows, e.g. Unit nameplate"
          value={draft.caption}
        />
      </FormField>
    </FormSheet>
  );
}

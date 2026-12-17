import { CameraIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { PhotoGrid, type PhotoKind } from "@/components/shared/photo-tile";
import { plural } from "@/lib/format";
import type { Appointment } from "@/types";
import type { DraftPhoto, VisitDraft } from "./flow-model";
import { PhotoSheet } from "./photo-sheet";

const CAPTURE =
  "flex aspect-video w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-muted/48 text-muted-foreground outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]";

/**
 * Step 3 — photos. Each "Add photo" takes a shot, tagged before / in progress
 * / after with an optional caption; tap a photo to change or remove it.
 * Encouraged, never required.
 */
export function PhotosStep({
  stop,
  draft,
  onChange,
}: {
  stop: Appointment;
  draft: VisitDraft;
  onChange: (patch: Partial<VisitDraft>) => void;
}): ReactElement {
  const [sheetOpen, setSheetOpen] = useState(false);
  // Kept while the sheet animates closed, so its content does not jump.
  const [editing, setEditing] = useState<DraftPhoto | undefined>(undefined);
  const defaultKind: PhotoKind = stop.type === "follow_up" ? "after" : "before";
  const count = draft.photos.length;

  const openSheet = (photo: DraftPhoto | undefined): void => {
    setEditing(photo);
    setSheetOpen(true);
  };

  const save = (photo: DraftPhoto): void => {
    const exists = draft.photos.some((item) => item.id === photo.id);
    onChange({
      photos: exists ? draft.photos.map((item) => (item.id === photo.id ? photo : item)) : [...draft.photos, photo],
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {count === 0 ? (
        <>
          <button className={CAPTURE} onClick={() => openSheet(undefined)} type="button">
            <span className="flex size-12 items-center justify-center rounded-full bg-background text-foreground shadow-xs/5">
              <CameraIcon aria-hidden="true" className="size-6" />
            </span>
            <span className="font-medium text-[15px] text-foreground">Add photo</span>
            <span className="text-[13px]">Before, in progress or after</span>
          </button>
          <p className="text-pretty px-1 text-[13px] text-muted-foreground leading-5">
            Not required — but one photo of the existing conditions usually saves a second trip.
          </p>
        </>
      ) : (
        <>
          <p className="nums px-1 text-[15px] leading-6">
            <span className="font-semibold">{plural(count, "photo")}</span>
            <span className="text-muted-foreground"> · tap one to change it</span>
          </p>
          <PhotoGrid
            onAdd={() => openSheet(undefined)}
            onSelect={(selected) => openSheet(draft.photos.find((photo) => photo.id === selected.id))}
            photos={draft.photos}
          />
        </>
      )}
      <PhotoSheet
        defaultKind={defaultKind}
        onOpenChange={setSheetOpen}
        onRemove={(photoId) => onChange({ photos: draft.photos.filter((photo) => photo.id !== photoId) })}
        onSave={save}
        open={sheetOpen}
        photo={editing}
      />
    </div>
  );
}

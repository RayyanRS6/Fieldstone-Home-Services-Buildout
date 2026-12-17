import { type ReactElement, useMemo, useState } from "react";
import { PhotoGrid, PhotoTile } from "@/components/shared/photo-tile";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { FilterChips } from "@/components/shared/toolbar";
import { FieldSection } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { syncPhrase, useGhlReach } from "@/features/field/lib/sync-phrase";
import { dateTime } from "@/lib/format";
import { useLookups } from "@/store";
import type { JobPhoto } from "@/types";
import { newestFirst } from "./job-model";

type KindFilter = "all" | JobPhoto["kind"];

const KIND_LABEL: Record<JobPhoto["kind"], string> = {
  before: "Before",
  progress: "In progress",
  after: "After",
};

const KINDS: readonly JobPhoto["kind"][] = ["before", "progress", "after"];

export interface JobPhotosProps {
  photos: readonly JobPhoto[];
  /** Opens the photo sheet; leave out when the job takes no more photos. */
  onAdd?: () => void;
}

/** The job's gallery, newest first, filterable by before / in progress / after. Tap a photo to see it large. */
export function JobPhotos({ photos, onAdd }: JobPhotosProps): ReactElement {
  const lookups = useLookups();
  const reach = useGhlReach();
  const [kind, setKind] = useState<KindFilter>("all");
  // The photo stays chosen while the viewer animates closed.
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);

  const sorted = useMemo(() => newestFirst(photos), [photos]);
  const present = KINDS.filter((k) => sorted.some((photo) => photo.kind === k));
  // A filter whose photos are gone falls back to everything.
  const active: KindFilter = kind !== "all" && present.includes(kind) ? kind : "all";
  const visible = active === "all" ? sorted : sorted.filter((photo) => photo.kind === active);
  const viewing = sorted.find((photo) => photo.id === viewingId);
  const author = lookups.member(viewing?.authorId);

  return (
    <FieldSection
      action={sorted.length > 0 ? <span className="nums">{sorted.length}</span> : undefined}
      title="Photos"
    >
      {present.length > 1 && (
        <FilterChips
          onChange={setKind}
          options={[
            { value: "all", label: "All", count: sorted.length },
            ...present.map((k) => ({
              value: k,
              label: KIND_LABEL[k],
              count: sorted.filter((photo) => photo.kind === k).length,
            })),
          ]}
          value={active}
        />
      )}
      <PhotoGrid
        onAdd={onAdd}
        onSelect={(photo) => {
          setViewingId(photo.id);
          setViewerOpen(true);
        }}
        photos={visible}
      />
      {sorted.length === 0 && onAdd && (
        <p className="px-1 text-pretty text-[13px] text-muted-foreground leading-5">
          {reach === "connected"
            ? "Before, in-progress and after shots go to the office and the customer's record in GoHighLevel."
            : `Before, in-progress and after shots go to the office now; each one ${syncPhrase(reach)}.`}
        </p>
      )}

      <ResponsiveSheet
        description={
          viewing
            ? [KIND_LABEL[viewing.kind], author?.name, dateTime(viewing.at)].filter(Boolean).join(" · ")
            : undefined
        }
        footer={
          <Button onClick={() => setViewerOpen(false)} variant="outline">
            Close
          </Button>
        }
        onOpenChange={setViewerOpen}
        open={viewerOpen && viewing !== undefined}
        title={viewing?.caption ?? "Photo"}
      >
        {viewing && <PhotoTile aspect="square" hue={viewing.hue} kind={viewing.kind} />}
      </ResponsiveSheet>
    </FieldSection>
  );
}

import { CameraIcon, ImagePlusIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { PhotoTile } from "@/components/shared/photo-tile";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { dateTime, number, plural, relativeTime } from "@/lib/format";
import { useLookups } from "@/store";
import type { JobPhoto } from "@/types";
import type { JobRow } from "../lib/rows";

export const PHOTO_KINDS: readonly { kind: JobPhoto["kind"]; label: string; hint: string }[] = [
  { kind: "before", label: "Before", hint: "The site as the crew found it" },
  { kind: "progress", label: "Progress", hint: "Work under way, for the office and the customer" },
  { kind: "after", label: "After", hint: "The finished work" },
];

function PhotoCard({ photo, onOpen }: { photo: JobPhoto; onOpen: () => void }): ReactElement {
  const lookups = useLookups();
  const author = lookups.member(photo.authorId);
  return (
    <li className="min-w-0">
      <button
        className="group flex w-full min-w-0 cursor-pointer flex-col gap-2 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        data-testid="job-photo"
        onClick={onOpen}
        type="button"
      >
        <PhotoTile
          aspect="video"
          className="transition-transform duration-200 ease-(--ease-out-quint) group-hover:scale-[1.015] group-active:scale-[0.99]"
          hue={photo.hue}
          kind={photo.kind}
        />
        <span className="flex min-w-0 flex-col px-0.5">
          <span className="truncate font-medium text-sm leading-5">{photo.caption || "Untitled photo"}</span>
          <span className="truncate text-muted-foreground text-xs leading-4">
            {author ? `${author.name} · ` : ""}
            {relativeTime(photo.at)}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Before, progress and after photos with who took them and when; a tap opens the photo large. */
export function PhotosTab({ row, onAddPhoto }: { row: JobRow; onAddPhoto: () => void }): ReactElement {
  const { job } = row;
  const lookups = useLookups();
  const [openId, setOpenId] = useState<string | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  if (openId && openId !== shownId) setShownId(openId);
  const shown = job.photos.find((photo) => photo.id === (openId ?? shownId));
  const shownAuthor = shown ? lookups.member(shown.authorId) : undefined;

  return (
    <>
      <SectionCard
        action={
          job.photos.length > 0 ? (
            <Button className="-me-2" data-testid="job-add-photo" onClick={onAddPhoto} size="sm" variant="ghost">
              <ImagePlusIcon aria-hidden="true" />
              Add photo
            </Button>
          ) : undefined
        }
        contentClassName="flex flex-col gap-6"
        description={
          job.photos.length > 0
            ? `${plural(job.photos.length, "photo")} from the crew and the office`
            : "Before, progress and after shots from the crew"
        }
        title="Photos"
      >
        {job.photos.length === 0 ? (
          <EmptyState
            action={
              <Button data-testid="job-add-photo" onClick={onAddPhoto} size="sm" variant="outline">
                <ImagePlusIcon aria-hidden="true" />
                Add the first photo
              </Button>
            }
            compact
            description="Technicians add photos from the field app; the office can add them here too. They sync to the contact in GoHighLevel."
            icon={CameraIcon}
            title="No photos yet"
          />
        ) : (
          PHOTO_KINDS.map(({ kind, label, hint }) => {
            const photos = job.photos.filter((photo) => photo.kind === kind);
            return (
              <section aria-label={`${label} photos`} className="flex flex-col gap-3" key={kind}>
                <div className="flex items-baseline gap-2">
                  <h3 className="font-semibold text-sm">{label}</h3>
                  <span className="nums text-muted-foreground text-xs">{number(photos.length)}</span>
                  <span className="truncate text-muted-foreground text-xs max-sm:hidden">· {hint}</span>
                </div>
                {photos.length > 0 ? (
                  <ul className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 2xl:grid-cols-4">
                    {photos.map((photo) => (
                      <PhotoCard key={photo.id} onOpen={() => setOpenId(photo.id)} photo={photo} />
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed px-4 py-5 text-center text-muted-foreground text-xs">
                    No {label.toLowerCase()} photos yet
                  </p>
                )}
              </section>
            );
          })
        )}
      </SectionCard>

      <ResponsiveSheet
        description={
          shown ? `${shownAuthor ? `${shownAuthor.name} · ` : ""}${dateTime(shown.at)}` : undefined
        }
        onOpenChange={(open) => {
          if (!open) setOpenId(null);
        }}
        open={openId !== null}
        size="lg"
        title={shown?.caption || "Photo"}
      >
        {shown && <PhotoTile aspect="video" hue={shown.hue} kind={shown.kind} />}
      </ResponsiveSheet>
    </>
  );
}

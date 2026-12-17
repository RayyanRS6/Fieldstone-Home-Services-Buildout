import { NotebookPenIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonAvatar } from "@/components/shared/person";
import { ToneBadge } from "@/components/shared/status-badge";
import { FieldSection } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { relativeTime } from "@/lib/format";
import { useLookups } from "@/store";
import type { JobNote } from "@/types";
import { newestFirst } from "./job-model";

/** How many notes show before "Show all". */
const PREVIEW = 4;

const KIND_BADGE: Record<Exclude<JobNote["kind"], "note">, { label: string; tone: "error" | "info" }> = {
  issue: { label: "Issue", tone: "error" },
  update: { label: "Update for the office", tone: "info" },
};

export interface JobNotesProps {
  notes: readonly JobNote[];
  /** Opens the note sheet; leave out when the job takes no more notes. */
  onAdd?: () => void;
}

/** What the crew and the office wrote on the job, newest first, issues and updates marked. */
export function JobNotes({ notes, onAdd }: JobNotesProps): ReactElement {
  const lookups = useLookups();
  const [expanded, setExpanded] = useState(false);
  const sorted = useMemo(() => newestFirst(notes), [notes]);
  const visible = expanded ? sorted : sorted.slice(0, PREVIEW);

  return (
    <FieldSection action={sorted.length > 0 ? <span className="nums">{sorted.length}</span> : undefined} title="Notes">
      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed">
          <EmptyState
            action={
              onAdd ? (
                <Button className="h-10 sm:h-10" onClick={onAdd} variant="outline">
                  Add note
                </Button>
              ) : undefined
            }
            compact
            description="Gate codes, what the customer asked, anything the office should know."
            icon={NotebookPenIcon}
            title="No notes yet"
          />
        </div>
      ) : (
        <div className="rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5">
          <ol className="flex flex-col">
            {visible.map((note, index) => {
              const author = lookups.member(note.authorId);
              const badge = note.kind === "note" ? undefined : KIND_BADGE[note.kind];
              const last = index === visible.length - 1;
              return (
                <li className={last ? "relative flex gap-3" : "relative flex gap-3 pb-5"} key={note.id}>
                  {!last && <span aria-hidden="true" className="absolute top-8 bottom-1 left-3 w-px bg-border" />}
                  <PersonAvatar
                    className="mt-0.5"
                    hue={author?.hue}
                    initials={author?.initials}
                    name={author?.name ?? "Office"}
                    size="sm"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium text-sm leading-6">{author?.name ?? "Office"}</span>
                      {badge && (
                        <ToneBadge className="shrink-0" tone={badge.tone}>
                          {badge.label}
                        </ToneBadge>
                      )}
                      <time className="nums ms-auto shrink-0 text-muted-foreground text-xs" dateTime={note.at}>
                        {relativeTime(note.at)}
                      </time>
                    </div>
                    <p className="text-pretty text-[15px] leading-6">{note.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          {sorted.length > PREVIEW && (
            <Button
              className="mt-3 h-10 w-full sm:h-10"
              onClick={() => setExpanded((current) => !current)}
              variant="ghost"
            >
              {expanded ? "Show fewer" : `Show all ${sorted.length} notes`}
            </Button>
          )}
        </div>
      )}
    </FieldSection>
  );
}

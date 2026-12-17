import { MessageSquareTextIcon, SendHorizontalIcon, TriangleAlertIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type KeyboardEvent, type ReactElement, useId, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonAvatar } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { Kbd } from "@/components/ui/kbd";
import { dateTime, relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups, useWorkspaceActions } from "@/store";
import type { JobNote } from "@/types";
import type { JobRow } from "../lib/rows";

type NoteKind = JobNote["kind"];

const KINDS: readonly { kind: NoteKind; label: string; hint: string }[] = [
  { kind: "note", label: "Note", hint: "Internal — stays with the office and crew." },
  { kind: "update", label: "Update", hint: "Shows in the activity feed for the team." },
  { kind: "issue", label: "Issue", hint: "Flags a problem on the job for the office." },
];

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

function Composer({ jobId }: { jobId: string }): ReactElement {
  const actions = useWorkspaceActions();
  const fieldId = useId();
  const hintId = useId();
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<NoteKind>("note");
  const text = body.trim();

  const post = (): void => {
    if (!text) return;
    actions.addJobNote(jobId, text, kind);
    setBody("");
    setKind("note");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      post();
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <label className="sr-only" htmlFor={fieldId}>
        Write a note
      </label>
      <Textarea
        aria-describedby={hintId}
        className="min-h-20"
        data-testid="job-note-input"
        id={fieldId}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Share an update, leave a note for the crew, or flag an issue…"
        value={body}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SegmentedControl aria-label="Kind of note" role="radiogroup" size="sm">
          {KINDS.map((option) => (
            <SegmentedControlItem
              aria-checked={kind === option.kind}
              data-pressed={kind === option.kind ? "" : undefined}
              data-testid={`note-kind-${option.kind}`}
              key={option.kind}
              onClick={() => setKind(option.kind)}
              role="radio"
            >
              {option.kind === "issue" && <TriangleAlertIcon aria-hidden="true" />}
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <span className="min-w-0 flex-1 text-muted-foreground text-xs max-sm:basis-full max-sm:order-last" id={hintId}>
          {KINDS.find((option) => option.kind === kind)?.hint}
        </span>
        <span className="flex items-center gap-2 max-sm:ms-auto">
          <span className="hidden items-center gap-1 text-muted-foreground text-xs lg:inline-flex">
            <Kbd>Ctrl</Kbd>
            <Kbd>Enter</Kbd>
          </span>
          <Button data-testid="job-note-post" disabled={!text} onClick={post} size="sm">
            <SendHorizontalIcon aria-hidden="true" />
            Post
          </Button>
        </span>
      </div>
    </div>
  );
}

function NoteItem({ note }: { note: JobNote }): ReactElement {
  const lookups = useLookups();
  const author = lookups.member(note.authorId);
  const issue = note.kind === "issue";
  return (
    <motion.li
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "flex gap-3 rounded-xl p-3",
        issue && "bg-warning/8 ring-1 ring-warning/24 ring-inset dark:bg-warning/12",
      )}
      data-kind={note.kind}
      data-testid="job-note"
      initial={{ opacity: 0, y: -6 }}
      layout="position"
      transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
    >
      {author ? (
        <PersonAvatar hue={author.hue} initials={author.initials} name={author.name} size="sm" />
      ) : (
        <span className="size-6 shrink-0 rounded-full bg-muted" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-sm leading-5">{author?.name ?? "Office"}</span>
          {note.kind === "update" && (
            <ToneBadge size="sm" tone="info">
              Update
            </ToneBadge>
          )}
          {issue && (
            <ToneBadge size="sm" tone="warning">
              <TriangleAlertIcon aria-hidden="true" />
              Issue
            </ToneBadge>
          )}
          <time className="nums text-muted-foreground text-xs" dateTime={note.at} title={dateTime(note.at)}>
            {relativeTime(note.at)}
          </time>
        </div>
        <p className="whitespace-pre-line text-pretty text-sm leading-6">{note.body}</p>
      </div>
    </motion.li>
  );
}

/** A composer for notes, updates and issues, over the job's timeline (issues stand out). */
export function NotesTab({ row }: { row: JobRow }): ReactElement {
  const { job } = row;
  const issues = job.notes.filter((note) => note.kind === "issue").length;
  return (
    <SectionCard
      contentClassName="flex flex-col gap-5"
      description={
        issues > 0
          ? `${issues === 1 ? "1 issue" : `${issues} issues`} flagged on this job`
          : "What the crew and the office know about this job"
      }
      title="Notes & updates"
    >
      <Composer jobId={job.id} />
      {job.notes.length > 0 ? (
        <ol className="-mx-3 flex flex-col gap-1">
          <AnimatePresence initial={false}>
            {job.notes.map((note) => (
              <NoteItem key={note.id} note={note} />
            ))}
          </AnimatePresence>
        </ol>
      ) : (
        <EmptyState
          compact
          description="Gate codes, customer preferences, what the crew found — post it here so everyone sees it."
          icon={MessageSquareTextIcon}
          title="No notes yet"
        />
      )}
    </SectionCard>
  );
}

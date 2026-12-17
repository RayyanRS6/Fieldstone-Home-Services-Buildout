/**
 * A job's activity, newest first. The job's own records carry its history —
 * finished stages, notes, photos and the expenses charged to it — so even a
 * job whose moves are older than the workspace feed has a story. The feed adds
 * what happened since (status changes made in the office or the field app),
 * minus the entries the records already tell.
 */
import type { ActivityFeedItem } from "@/components/shared/activity-feed";
import { money } from "@/lib/format";
import type { ActivityItem, Expense, Job, JobNote, JobPhoto } from "@/types";
import { jobWorkflow } from "./workflow";

type Actor = ActivityFeedItem["actor"];

export interface TimelineSources {
  /** The workspace feed, newest first. */
  activity: readonly ActivityItem[];
  expenses: readonly Expense[];
  member: (id: string | undefined) => Actor;
  /** The job's own page: feed entries pointing here don't link to it again. */
  jobHref: string;
}

const NOTE_VERB: Record<JobNote["kind"], string> = {
  note: "left a note",
  update: "posted an update",
  issue: "flagged an issue",
};

const PHOTO_NOUN: Record<JobPhoto["kind"], string> = { before: "before", progress: "progress", after: "after" };

/** The opening words of a note, cut at a word, for a one-line quote. */
function quote(body: string, max = 64): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= max) return `“${text}”`;
  const cut = text.slice(0, max);
  return `“${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 12)).replace(/[,.;:—–-]+$/, "")}…”`;
}

/** Photos one person added in one sitting (same day, same group) read as one entry. */
function photoEntries(job: Job, member: TimelineSources["member"]): ActivityFeedItem[] {
  const groups = new Map<string, JobPhoto[]>();
  for (const photo of job.photos) {
    const key = `${photo.authorId}|${photo.kind}|${new Date(photo.at).toDateString()}`;
    groups.set(key, [...(groups.get(key) ?? []), photo]);
  }
  return [...groups.values()].map((photos) => {
    const latest = photos.reduce((a, b) => (b.at > a.at ? b : a));
    const noun = PHOTO_NOUN[latest.kind];
    return {
      id: `photos-${latest.id}`,
      at: latest.at,
      kind: "job",
      actor: member(latest.authorId),
      text: photos.length === 1 ? `added a ${noun} photo` : `added ${photos.length} ${noun} photos`,
    };
  });
}

export function jobTimeline(job: Job, sources: TimelineSources, limit = 12): ActivityFeedItem[] {
  const { activity, expenses, member, jobHref } = sources;

  const own: ActivityFeedItem[] = [
    ...jobWorkflow(job).stages.flatMap((stage): ActivityFeedItem[] =>
      stage.state === "done" && stage.completedAt
        ? [
            {
              id: `stage-${stage.stage.id}`,
              at: stage.completedAt,
              kind: "job",
              actor: member(stage.completedById),
              text: `finished ${stage.stage.name.toLowerCase()}`,
            },
          ]
        : [],
    ),
    ...job.notes.map(
      (note): ActivityFeedItem => ({
        id: `note-${note.id}`,
        at: note.at,
        kind: "job",
        actor: member(note.authorId),
        text: `${NOTE_VERB[note.kind]}: ${quote(note.body)}`,
      }),
    ),
    ...photoEntries(job, member),
    ...expenses
      .filter((expense) => expense.jobId === job.id)
      .map(
        (expense): ActivityFeedItem => ({
          id: `expense-${expense.id}`,
          at: expense.date,
          kind: "expense",
          actor: member(expense.memberId),
          text: `logged ${money(expense.amount, { cents: true })} at ${expense.vendor}${expense.status === "rejected" ? " (rejected)" : ""}`,
        }),
      ),
  ];

  // An update or issue also writes a feed line at the note's moment ("posted an update on job …"): the note says it
  // better. Status changes and everything else from the feed stay.
  const noteAuthorAt = job.notes.map((note) => ({ authorId: note.authorId, at: Date.parse(note.at) }));
  const told = (item: ActivityItem): boolean =>
    noteAuthorAt.some((note) => note.authorId === item.actorId && Math.abs(note.at - Date.parse(item.at)) < 5_000);
  const feed: ActivityFeedItem[] = activity
    .filter((item) => (item.href === jobHref || item.text.includes(job.number)) && !told(item))
    .map((item) => ({
      id: item.id,
      at: item.at,
      kind: item.kind,
      text: item.text,
      actor: member(item.actorId),
      href: item.href === jobHref ? undefined : item.href,
    }));

  return [...own, ...feed].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
}

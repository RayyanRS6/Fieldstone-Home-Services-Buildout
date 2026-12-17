/**
 * Pure selectors behind the dashboard's operational cards. Each takes plain
 * workspace records plus `now`, so they can be checked in Node and memoised
 * by the hooks in `use-dashboard-metrics.ts`.
 */
import { differenceInCalendarDays, isSameDay } from "date-fns";
import { OPEN_STAGE_IDS, STAGE_BY_ID } from "@/data/pipeline";
import { estimateTotals } from "@/lib/estimate";
import { money, moneyCompact, percent, plural } from "@/lib/format";
import type { SyncStatusSummary } from "@/store";
import type { Appointment, Estimate, Job, JobCosts, Lead, PipelineStage, SyncEvent, TeamMember } from "@/types";

/* ── Today ─────────────────────────────────────────────────────────────── */

export interface TodaySchedule {
  /** Today's appointments in time order (cancelled ones included, so the day reads true). */
  stops: Appointment[];
  /** Position of the "now" marker: before `stops[nowIndex]`, or after the last stop. */
  nowIndex: number;
  done: number;
  /** En route or on site right now. */
  active: number;
  upcoming: number;
  /** Cancelled or no-show. */
  dropped: number;
}

export function selectToday(appointments: readonly Appointment[], now: number): TodaySchedule {
  const today = new Date(now);
  const stops = appointments
    .filter((appointment) => isSameDay(new Date(appointment.start), today))
    .toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.title.localeCompare(b.title));
  const next = stops.findIndex((appointment) => Date.parse(appointment.start) > now);

  let done = 0;
  let active = 0;
  let dropped = 0;
  for (const { status } of stops) {
    if (status === "completed") done += 1;
    else if (status === "en_route" || status === "in_progress") active += 1;
    else if (status === "cancelled" || status === "no_show") dropped += 1;
  }

  return {
    stops,
    nowIndex: next === -1 ? stops.length : next,
    done,
    active,
    upcoming: stops.length - done - active - dropped,
    dropped,
  };
}

/* ── Pipeline ──────────────────────────────────────────────────────────── */

export interface PipelineStageSummary {
  stage: PipelineStage;
  count: number;
  value: number;
}

export interface PipelineSummary {
  stages: PipelineStageSummary[];
  count: number;
  value: number;
  /** Each open lead's value times its stage's win probability. */
  weighted: number;
}

export function selectPipeline(leads: readonly Lead[]): PipelineSummary {
  const stages = OPEN_STAGE_IDS.map((id): PipelineStageSummary => ({ stage: STAGE_BY_ID[id], count: 0, value: 0 }));
  const byId = new Map(stages.map((entry) => [entry.stage.id, entry]));
  let weighted = 0;
  for (const lead of leads) {
    const entry = byId.get(lead.stage);
    if (!entry) continue;
    entry.count += 1;
    entry.value += lead.value;
    weighted += lead.value * entry.stage.probability;
  }
  return {
    stages,
    count: stages.reduce((sum, entry) => sum + entry.count, 0),
    value: stages.reduce((sum, entry) => sum + entry.value, 0),
    weighted,
  };
}

/* ── Team ──────────────────────────────────────────────────────────────── */

/** Technicians ranked by revenue this month, then by jobs completed. */
export function selectTeamLeaders(team: readonly TeamMember[], limit = 5): TeamMember[] {
  return team
    .filter((member) => member.role === "technician")
    .toSorted(
      (a, b) =>
        b.stats.revenueMtd - a.stats.revenueMtd ||
        b.stats.jobsCompleted - a.stats.jobsCompleted ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit);
}

/* ── Needs attention ───────────────────────────────────────────────────── */

export type AttentionKind = "sync" | "job" | "estimate" | "followUp";

export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  /**
   * Colour flags the exceptions — a broken sync, a job over budget. Routine
   * to-dos (estimates waiting, follow-ups due) stay neutral: the card already
   * says they need attention and their meta says how late they are.
   */
  tone: "error" | "warning" | "info" | "neutral";
  title: string;
  detail: string;
  /** Short note on the right: "2d overdue", "+18%". */
  meta?: string;
  href: string;
}

export interface AttentionSummary {
  items: AttentionItem[];
  counts: Record<AttentionKind, number>;
}

export interface AttentionInput {
  leads: readonly Lead[];
  estimates: readonly Estimate[];
  jobs: readonly Job[];
  sync: SyncStatusSummary;
  /** Changes saved while GoHighLevel was unreachable (`countQueued`) — what an offline sync item counts. */
  queued: number;
  customerName: (customerId: string) => string;
  links: {
    integrations: string;
    lead: (id: string) => string;
    estimate: (id: string) => string;
    job: (id: string) => string;
  };
  now: number;
}

/** An estimate counts as stale once it has waited this many days for a decision. */
export const STALE_ESTIMATE_DAYS = 3;

const costOf = ({ labor, materials, subcontractors, other }: JobCosts): number =>
  labor + materials + subcontractors + other;

/**
 * The changes waiting for GoHighLevel: pushes the store saved and marked "· queued" while it could not reach it.
 * A failure such as the "Connection lost · 401" is not a change, so the count matches the sync log's "Queued".
 */
export function countQueued(events: readonly SyncEvent[]): number {
  return events.filter((event) => event.status === "failed" && event.detail.endsWith("· queued")).length;
}

function syncItems({ sync, queued, links }: AttentionInput): AttentionItem[] {
  if (sync.state === "pending") {
    return [
      {
        id: "sync-pending",
        kind: "sync",
        tone: "info",
        title: "Connect GoHighLevel",
        detail: "Contacts, pipeline and messages sync once it is connected",
        href: links.integrations,
      },
    ];
  }
  // A billing suspension pauses sync on purpose: nothing is broken, the team keeps working and changes queue.
  if (sync.paused) {
    return [
      {
        id: "sync-paused",
        kind: "sync",
        tone: "neutral",
        title: "Sync paused while suspended",
        detail:
          queued > 0
            ? `${plural(queued, "change")} queued until it’s reactivated`
            : "The team keeps working; changes queue until it’s reactivated",
        href: links.integrations,
      },
    ];
  }
  if (sync.state === "disconnected") {
    return [
      {
        id: "sync-disconnected",
        kind: "sync",
        tone: "error",
        title: "GoHighLevel is disconnected",
        detail: queued > 0 ? `${plural(queued, "change")} waiting to sync` : "Changes are queued until it reconnects",
        href: links.integrations,
      },
    ];
  }
  if (sync.issues === 0) return [];
  const parts = [
    sync.conflicts > 0 ? plural(sync.conflicts, "conflict") : undefined,
    sync.failed > 0 ? `${sync.failed} failed` : undefined,
  ].filter(Boolean);
  return [
    {
      id: "sync-issues",
      kind: "sync",
      tone: "error",
      title: plural(sync.issues, "GoHighLevel sync issue"),
      detail: `${parts.join(" · ")} — review in Integrations`,
      href: links.integrations,
    },
  ];
}

function overBudgetItems({ jobs, links }: AttentionInput): AttentionItem[] {
  return jobs
    .flatMap((job) => {
      if (job.status !== "in_progress" && job.status !== "on_hold" && job.status !== "completed") return [];
      const budget = costOf(job.budget);
      const spent = costOf(job.costs);
      if (budget <= 0 || spent <= budget) return [];
      return [{ job, over: spent - budget, share: spent / budget - 1 }];
    })
    .toSorted((a, b) => b.share - a.share)
    .map(({ job, over, share }) => ({
      id: `job-${job.id}`,
      kind: "job" as const,
      tone: "warning" as const,
      title: job.title,
      detail: `${job.number} · ${money(over)} over budget`,
      meta: `+${percent(share)}`,
      href: links.job(job.id),
    }));
}

function staleEstimateItems({ estimates, customerName, links, now }: AttentionInput): AttentionItem[] {
  return estimates
    .flatMap((estimate) => {
      if ((estimate.status !== "sent" && estimate.status !== "viewed") || !estimate.sentAt) return [];
      const waited = differenceInCalendarDays(now, new Date(estimate.sentAt));
      return waited >= STALE_ESTIMATE_DAYS ? [{ estimate, waited }] : [];
    })
    .toSorted((a, b) => b.waited - a.waited)
    .map(({ estimate, waited }) => ({
      id: `estimate-${estimate.id}`,
      kind: "estimate" as const,
      tone: "neutral" as const,
      title: customerName(estimate.customerId),
      detail: `${estimate.number} · ${moneyCompact(estimateTotals(estimate).total)} · ${estimate.status === "viewed" ? "viewed" : "not opened"}`,
      meta: `${waited}d waiting`,
      href: links.estimate(estimate.id),
    }));
}

function followUpItems({ leads, customerName, links, now }: AttentionInput): AttentionItem[] {
  return leads
    .flatMap((lead) => {
      if (lead.stage === "won" || lead.stage === "lost" || !lead.nextAction) return [];
      const due = Date.parse(lead.nextAction.dueAt);
      return Number.isFinite(due) && due < now ? [{ lead, label: lead.nextAction.label, due }] : [];
    })
    .toSorted((a, b) => a.due - b.due)
    .map(({ lead, label, due }) => {
      const late = differenceInCalendarDays(now, new Date(due));
      return {
        id: `lead-${lead.id}`,
        kind: "followUp" as const,
        tone: "neutral" as const,
        title: customerName(lead.customerId),
        detail: `${label} · ${lead.title}`,
        meta: late === 0 ? "Due today" : `${late}d overdue`,
        href: links.lead(lead.id),
      };
    });
}

/** Everything that needs a person, most pressing kind first. */
export function selectAttention(input: AttentionInput): AttentionSummary {
  const sync = syncItems(input);
  const jobs = overBudgetItems(input);
  const estimates = staleEstimateItems(input);
  const followUps = followUpItems(input);
  return {
    items: [...sync, ...jobs, ...estimates, ...followUps],
    counts: { sync: sync.length, job: jobs.length, estimate: estimates.length, followUp: followUps.length },
  };
}

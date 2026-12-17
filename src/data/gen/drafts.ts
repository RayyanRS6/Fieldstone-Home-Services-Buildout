/**
 * Working shapes the generator passes between its steps. A draft wraps the
 * final record (which the steps keep filling in) with the facts later steps
 * need: the trade it belongs to, real timestamps as numbers, and links to
 * other drafts as objects rather than ids.
 */
import type { Appointment, Customer, Estimate, Job, Lead } from "@/types";
import type { JobTypeRef, TradeModule } from "./catalog";
import type { Volumes } from "./context";
import { clamp } from "./rng";
import type { PlannedTask } from "./tasks";

/** The sales visit behind a lead. */
export interface VisitPlan {
  /** Day offset the visit is planned for; the schedule may move it to a nearby day with room. */
  day: number;
  /** Set once the schedule has booked it. Visits older than the calendar window never get one. */
  appointment?: Appointment;
}

export type JobHint = "scheduled" | "in_progress" | "on_hold" | "done";

export interface LeadDraft {
  lead: Lead;
  trade: TradeModule;
  /** The job type the lead is for. Calculator leads carry the closest one. */
  ref: JobTypeRef;
  /** What copy is matched against: the job title. */
  subject: string;
  customer: Customer;
  createdMs: number;
  stageMs: number;
  updatedMs: number;
  estimate?: Estimate;
  visit?: VisitPlan;
  /** Won leads: where the resulting job stands. */
  jobHint?: JobHint;
  /** New and untouched for under a few hours. */
  fresh: boolean;
  /** Sitting in its stage well past the usual time. */
  stale: boolean;
}

export interface JobDraft {
  job: Job;
  trade: TradeModule;
  ref: JobTypeRef;
  subject: string;
  customer: Customer;
  estimate?: Estimate;
  lead?: LeadDraft;
  /** The workflow tasks this kind of job works through (see tasks.ts); the schedule's day checklists come from it. */
  plan: PlannedTask[];
  /** Planned on-site days as day offsets, in order. */
  workdays: number[];
  /** Crew hours on site for each of those days. */
  dayHours: number[];
  /** When the crew starts each of those days, in minutes past midnight. The schedule settles these. */
  dayStarts: number[];
  /** How many of the on-site days are behind us (in-progress and on-hold jobs). */
  doneDays: number;
  /** When the job was booked. */
  createdMs: number;
  /** Job-day appointments the schedule created, in day order. */
  appointments: Appointment[];
  /** Paused jobs: why, in the note's words and as a clause for a text to the customer, and since when. */
  hold?: { note: string; sms: string; atMs: number };
}

/** How many jobs sit in each state. */
export interface JobMix {
  inProgress: number;
  scheduled: number;
  onHold: number;
  done: number;
}

/**
 * Split the job count across states. In-progress jobs never outnumber the
 * technicians, because each one has a crew on site today.
 */
export function planJobMix(volumes: Volumes, technicians: number): JobMix {
  const total = volumes.jobs;
  if (total === 0) return { inProgress: 0, scheduled: 0, onHold: 0, done: 0 };
  const crews = Math.max(1, technicians);
  const inProgress = clamp(Math.round(2 + 3 * volumes.scale), 1, Math.min(crews, Math.max(1, Math.floor(total / 4))));
  const scheduled = clamp(Math.round(3 + 4 * volumes.scale), 1, Math.max(1, Math.floor(total / 4)));
  const onHold = total >= 24 ? 2 : total >= 8 ? 1 : 0;
  return { inProgress, scheduled, onHold, done: Math.max(0, total - inProgress - scheduled - onHold) };
}

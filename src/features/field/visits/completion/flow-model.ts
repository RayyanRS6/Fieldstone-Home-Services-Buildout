/**
 * The "Complete visit" flow as data: its steps, the technician's draft, the
 * next-step choices and how the draft becomes the visit's outcome.
 */
import { addDays } from "date-fns";
import {
  CalendarPlusIcon,
  CircleCheckIcon,
  HourglassIcon,
  type LucideIcon,
  SendIcon,
} from "lucide-react";
import type { PhotoKind } from "@/components/shared/photo-tile";
import type { Appointment, Lead, VisitOutcome } from "@/types";

/* ── steps ─────────────────────────────────────────────────────────────── */

export const STEPS = [
  { id: "checklist", title: "Checklist", intro: "Confirm what you covered. Anything left unticked is flagged for the office." },
  { id: "findings", title: "Findings", intro: "What you found, in a line or two, plus the numbers the office needs to price it." },
  { id: "photos", title: "Photos", intro: "Existing conditions, nameplates, problem spots — photos save the office a second trip." },
  { id: "next", title: "Next step", intro: "What should happen next? The office picks it up from here." },
  { id: "review", title: "Review", intro: "Check it over, then submit. It saves to the customer's record and syncs right away." },
] as const;

export type StepId = (typeof STEPS)[number]["id"];

export function stepIndex(id: StepId): number {
  return STEPS.findIndex((step) => step.id === id);
}

/* ── the draft ─────────────────────────────────────────────────────────── */

export interface FindingRow {
  id: string;
  label: string;
  value: string;
  /** The technician typed the label (otherwise it is one of the trade's presets). */
  custom: boolean;
  /** Placeholder for the value, from the preset. */
  example?: string;
}

export interface DraftPhoto {
  id: string;
  /** 0–360 — the prototype paints photos from a hue. */
  hue: number;
  kind: PhotoKind;
  caption: string;
}

export type NextStepId = "send_estimate" | "follow_up_visit" | "deciding" | "no_work";

export interface VisitDraft {
  summary: string;
  findings: FindingRow[];
  photos: DraftPhoto[];
  nextStep: NextStepId | undefined;
  officeNote: string;
}

/** A site visit is almost always followed by an estimate; anything else is the technician's call. */
export function emptyDraft(stop: Pick<Appointment, "type">): VisitDraft {
  return {
    summary: "",
    findings: [],
    photos: [],
    nextStep: stop.type === "site_visit" ? "send_estimate" : undefined,
    officeNote: "",
  };
}

let draftIds = 0;
/** Ids for rows and photos that exist only in the draft. */
export function draftId(prefix: string): string {
  draftIds += 1;
  return `${prefix}_${Date.now().toString(36)}_${draftIds}`;
}

/* ── next steps ────────────────────────────────────────────────────────── */

export interface NextStepChoice {
  id: NextStepId;
  label: string;
  description: string;
  icon: LucideIcon;
  /** The lead's next action in the office once the visit is in. */
  leadAction: string;
  /** Days until that action is due. */
  dueInDays: number;
}

export const NEXT_STEPS: readonly NextStepChoice[] = [
  {
    id: "send_estimate",
    label: "Send estimate",
    description: "The office prices it and sends it to the customer.",
    icon: SendIcon,
    leadAction: "Send estimate",
    dueInDays: 1,
  },
  {
    id: "follow_up_visit",
    label: "Schedule a follow-up visit",
    description: "It needs a second look, a measurement or the other decision-maker.",
    icon: CalendarPlusIcon,
    leadAction: "Book follow-up visit",
    dueInDays: 2,
  },
  {
    id: "deciding",
    label: "Customer is deciding",
    description: "They have what they need; check back in a few days.",
    icon: HourglassIcon,
    leadAction: "Check in with customer",
    dueInDays: 3,
  },
  {
    id: "no_work",
    label: "No work needed",
    description: "Nothing to fix or quote right now.",
    icon: CircleCheckIcon,
    leadAction: "Close out — no work needed",
    dueInDays: 1,
  },
];

export function nextStepChoice(id: NextStepId | undefined): NextStepChoice | undefined {
  return NEXT_STEPS.find((choice) => choice.id === id);
}

/** The lead's next action `completeVisit` sets when it is given none. */
export const STORE_LEAD_ACTION = "Send estimate";

export function leadNextAction(choice: NextStepChoice, now: Date): NonNullable<Lead["nextAction"]> {
  return { label: choice.leadAction, dueAt: addDays(now, choice.dueInDays).toISOString() };
}

/* ── checks ────────────────────────────────────────────────────────────── */

export interface DraftProblems {
  summary?: string;
  nextStep?: string;
}

export function draftProblems(draft: VisitDraft): DraftProblems {
  return {
    summary: draft.summary.trim() ? undefined : "Add a line or two for the office.",
    nextStep: draft.nextStep ? undefined : "Choose what should happen next.",
  };
}

/** Findings worth keeping: both halves filled in. */
export function filledFindings(rows: readonly FindingRow[]): FindingRow[] {
  return rows.filter((row) => row.label.trim() && row.value.trim());
}

/* ── the outcome ───────────────────────────────────────────────────────── */

/**
 * The draft as `completeVisit` takes it. Findings become "Label: value"
 * lines and the photos go along. (The checklist is not copied: the store keeps
 * the ticks as the technician left them, so the office sees what was skipped.)
 */
export function buildOutcome(draft: VisitDraft): Omit<VisitOutcome, "completedAt"> {
  const choice = nextStepChoice(draft.nextStep);
  const note = draft.officeNote.trim();
  const step = choice?.label ?? "";
  return {
    summary: draft.summary.trim(),
    findings: filledFindings(draft.findings).map((row) => `${row.label.trim()}: ${row.value.trim()}`),
    photosCount: draft.photos.length,
    photos: draft.photos.map(({ hue, kind, caption }) => ({ hue, kind, caption })),
    recommendedNextStep: note ? (step ? `${step} — ${note}` : note) : step,
  };
}

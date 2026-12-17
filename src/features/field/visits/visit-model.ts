/**
 * How a visit reads on the technician's screen: the live hint next to its
 * status, its checklist progress and the text drafted for the customer.
 */
import { differenceInCalendarDays } from "date-fns";
import { stopTiming } from "@/features/field/lib/appointments";
import { firstName, time } from "@/lib/format";
import type { Appointment } from "@/types";

export interface VisitHint {
  /** "Starts in 25 min" · "Starting now" · "Running 10 min late" · "35 min left" · "15 min over" */
  label: string;
  /** live = counting down (brand), late = behind schedule (warning). */
  tone: "live" | "late";
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * The relative hint beside a visit's status. Only today's open visits count
 * down — other days already say when in their date line, and a closed visit
 * says when it closed in its summary.
 */
export function visitHint(stop: Appointment, now: number): VisitHint | undefined {
  const days = differenceInCalendarDays(new Date(stop.start), new Date(now));
  if (days < 0 && (stop.status === "scheduled" || stop.status === "confirmed")) {
    return { label: "Still open from an earlier day", tone: "late" };
  }
  if (days !== 0) return undefined;
  const timing = stopTiming(stop, now);
  if (!timing) return undefined;
  const label = timing.label.startsWith("in ")
    ? `Starts ${timing.label}`
    : timing.label === "now"
      ? "Starting now"
      : capitalize(timing.label);
  return { label, tone: timing.late ? "late" : "live" };
}

export interface ChecklistProgress {
  done: number;
  total: number;
}

export function checklistProgress(checklist: readonly Appointment["checklist"][number][]): ChecklistProgress {
  return { done: checklist.filter((item) => item.done).length, total: checklist.length };
}

/* ── texting the customer ──────────────────────────────────────────────── */

/** A drafted text for the Text tile: "Hi Dana, it's Linh from Summit Home Services. I'm on my way now." */
export function draftText(stop: Appointment, customerName: string, techName: string, companyName: string): string {
  const hello = `Hi ${firstName(customerName)}, it's ${firstName(techName)} from ${companyName}.`;
  if (stop.status === "en_route") return `${hello} I'm on my way now.`;
  if (stop.status === "in_progress" || stop.status === "completed") return hello;
  return `${hello} Just confirming our visit at ${time(stop.start)}.`;
}

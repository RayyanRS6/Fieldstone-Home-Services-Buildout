/**
 * Wording shared by the team screens: a day's load, where someone is right
 * now, and stats that read "—" until there is something to show.
 */
import { differenceInCalendarDays, format } from "date-fns";
import { APPOINTMENT_STATUS, type Tone } from "@/data/labels";
import { duration, percent, plural, time } from "@/lib/format";
import type { Appointment } from "@/types";
import type { MemberDay } from "./selectors";

/** "4 stops · 6h 30m" · "No stops" */
export function loadLabel(count: number, minutes: number): string {
  return count === 0 ? "No stops" : `${plural(count, "stop")} · ${duration(minutes)}`;
}

export interface DayLine {
  /** "On site" · "Next 2:30 PM" · "Done for the day" · "No stops today" */
  lead: string;
  /** The stop it is about. */
  detail?: string;
  tone: Tone;
}

/** "tomorrow 8:00 AM" · "Fri 8:00 AM" — a stop later in the week. */
function laterLabel(iso: string): string {
  const date = new Date(iso);
  return `${differenceInCalendarDays(date, new Date()) === 1 ? "tomorrow" : format(date, "EEE")} ${time(date)}`;
}

/**
 * Where someone's day stands: the stop they are on, the next one today, the
 * next one this week once today is through, or that the week is open.
 */
export function dayLine(day: MemberDay, upcoming?: Appointment): DayLine {
  if (day.current) {
    return {
      lead: day.current.status === "en_route" ? "En route" : "On site",
      detail: day.current.title,
      tone: APPOINTMENT_STATUS[day.current.status].tone,
    };
  }
  if (day.next) return { lead: `Next ${time(day.next.start)}`, detail: day.next.title, tone: "neutral" };
  if (upcoming) {
    return {
      lead: `${day.count > 0 ? "Done · next" : "Next"} ${laterLabel(upcoming.start)}`,
      detail: upcoming.title,
      tone: day.count > 0 ? "success" : "neutral",
    };
  }
  if (day.count > 0) return { lead: "Done for the day", tone: "success" };
  return { lead: "Nothing booked this week", tone: "neutral" };
}

/** A 0–5 rating, or "—" before the first review. */
export function ratingLabel(rating: number): string {
  return rating > 0 ? rating.toFixed(1) : "—";
}

/** A 0–1 share, or "—" while there is nothing to measure yet (never "0%" for a new hire). */
export function shareLabel(ratio: number): string {
  return ratio > 0 ? percent(ratio) : "—";
}

/** Minutes as hours for cells and tooltips: 390 → "6.5h", 0 → "0h". */
export function hoursLabel(minutes: number): string {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours}h`;
}

import { differenceInCalendarDays, format, isSameDay, isSameMonth, isSameYear, parseISO, startOfDay } from "date-fns";
import type { Job } from "@/types";
import { isActive } from "./job-math";

/**
 * A job's schedule in as few characters as reads well:
 * "Dec 9" · "Dec 2 – 7" · "Nov 28 – Dec 3" · "Dec 29, 2026 – Jan 4, 2027".
 */
export function dateSpan(startIso: string, endIso: string): string {
  const start = parseISO(startIso);
  const end = parseISO(endIso);
  const now = new Date();
  if (isSameDay(start, end)) return format(start, isSameYear(start, now) ? "MMM d" : "MMM d, yyyy");
  if (!isSameYear(start, end) || !isSameYear(start, now)) {
    return `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")}`;
  }
  if (isSameMonth(start, end)) return `${format(start, "MMM d")} – ${format(end, "d")}`;
  return `${format(start, "MMM d")} – ${format(end, "MMM d")}`;
}

/**
 * A picked day as a full timestamp at the current time of day: an expense logged today reads "just now" in the
 * feeds, and — unlike a date-only "2026-12-04", which parses as UTC midnight — no US time zone shows it a day early.
 */
export function stampOnDay(day: Date, now: Date = new Date()): string {
  const at = new Date(day);
  at.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), 0);
  return at.toISOString();
}

/** Whole days an open job has run past its scheduled end (0 when it has not). */
export function daysOverdue(job: Job, now: Date = new Date()): number {
  if (!isActive(job.status)) return 0;
  return Math.max(0, differenceInCalendarDays(startOfDay(now), parseISO(job.scheduledEnd)));
}

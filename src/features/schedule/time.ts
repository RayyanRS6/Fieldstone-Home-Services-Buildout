/**
 * Time and geometry of the schedule: date keys for the URL, the board's time
 * axis, and the pixel scale every view shares.
 */
import { addDays, differenceInMinutes, format, isValid, parse, startOfDay, startOfWeek } from "date-fns";
import type { Appointment } from "@/types";

/** One row of the day board. */
export const SLOT_MINUTES = 30;
/** Drags land on a quarter hour. */
const SNAP_MINUTES = 15;
/** Height of a 30-minute row, in px. */
export const SLOT_HEIGHT = 32;
export const PX_PER_MINUTE = SLOT_HEIGHT / SLOT_MINUTES;
const DAY_MINUTES = 24 * 60;

/* ── dates ─────────────────────────────────────────────────────────────── */

/** "2026-12-03" — the `?date=` value. */
export function dateKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Midnight of a `?date=` value; undefined when missing or malformed. */
export function parseDateKey(value: string | null): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = parse(value, "yyyy-MM-dd", new Date());
  return isValid(parsed) ? startOfDay(parsed) : undefined;
}

/** Monday to Sunday of the week holding `date`. */
export function weekOf(date: Date): Date[] {
  const monday = startOfWeek(date, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** Minutes past local midnight. */
export function minutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** The local time `minutes` past midnight of `day`. */
export function atMinutes(day: Date, minutes: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
}

/** Start and end of an appointment in minutes past midnight of its own day (an end past midnight is capped). */
export function span(appointment: Pick<Appointment, "start" | "end">): { start: number; end: number } {
  const start = new Date(appointment.start);
  const end = new Date(appointment.end);
  const from = minutesOfDay(start);
  const to = Math.min(DAY_MINUTES, from + Math.max(SNAP_MINUTES, differenceInMinutes(end, start)));
  return { start: from, end: to };
}

export function snap(minutes: number, step: number = SNAP_MINUTES): number {
  return Math.round(minutes / step) * step;
}

/* ── the board's axis ──────────────────────────────────────────────────── */

export interface TimeAxis {
  /** Minutes past midnight of the first row (a whole hour). */
  start: number;
  /** Minutes past midnight of the end of the last row (a whole hour). */
  end: number;
}

/**
 * Business hours, widened to whole hours around anything booked outside them,
 * so an early start or a late call never falls off the board.
 */
export function timeAxis(hours: { start: number; end: number }, appointments: readonly Appointment[]): TimeAxis {
  let start = hours.start * 60;
  let end = hours.end * 60;
  for (const appointment of appointments) {
    const range = span(appointment);
    start = Math.min(start, Math.floor(range.start / 60) * 60);
    end = Math.max(end, Math.ceil(range.end / 60) * 60);
  }
  return { start, end: Math.max(end, start + 60) };
}

export function axisHeight(axis: TimeAxis): number {
  return (axis.end - axis.start) * PX_PER_MINUTE;
}

/** Whole hours on the axis, for the gutter labels. */
export function axisHours(axis: TimeAxis): number[] {
  const hours: number[] = [];
  for (let minutes = axis.start; minutes < axis.end; minutes += 60) hours.push(minutes);
  return hours;
}

/** 420 → "7 AM" · 780 → "1 PM" */
export function hourLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24;
  return `${hours % 12 === 0 ? 12 : hours % 12} ${hours < 12 ? "AM" : "PM"}`;
}

/** 870 → "2:30" (no period) — the board's compact clock. */
export function clockLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24;
  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Booked time at a glance: 45 → "45m" · 450 → "7.5h" · 480 → "8h" (to the half hour). */
export function hoursLabel(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = Math.round(minutes / 30) / 2;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}

/** 870, 960 → "2:30 – 4:00 PM" · 690, 780 → "11:30 AM – 1:00 PM" */
export function rangeLabel(start: number, end: number): string {
  const period = (minutes: number): string => (Math.floor(minutes / 60) % 24 < 12 ? "AM" : "PM");
  const same = period(start) === period(end);
  return `${clockLabel(start)}${same ? "" : ` ${period(start)}`} – ${clockLabel(end)} ${period(end)}`;
}

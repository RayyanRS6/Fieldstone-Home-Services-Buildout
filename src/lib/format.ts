/**
 * Formatting helpers. Use these everywhere so money, dates and counts read the
 * same on every screen.
 */
import {
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  isSameDay,
  isSameYear,
  parseISO,
} from "date-fns";
import type { Address } from "@/types";

const usd0 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const usd2 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** The true minus sign (U+2212). Every formatter here prints negatives with it, never with a hyphen. */
export const MINUS = "−";

/** $12,480 (or $12,480.50 with `cents`). Negatives read −$450. */
export function money(value: number, options: { cents?: boolean } = {}): string {
  return (options.cents ? usd2 : usd0).format(value).replace("-", MINUS);
}

/** $1.2K · $34.1K · $1.25M — for tight spots like chart axes and stat tiles. */
export function moneyCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? MINUS : "";
  if (abs >= 1_000_000) return `${sign}$${trim(abs / 1_000_000, 2)}M`;
  if (abs >= 10_000) return `${sign}$${trim(abs / 1_000, 1)}K`;
  if (abs >= 1_000) return `${sign}$${trim(abs / 1_000, 1)}K`;
  return `${sign}$${int.format(abs)}`;
}

/** 1,284 */
export function number(value: number): string {
  return int.format(value).replace("-", MINUS);
}

/** 1.2K · 34K · 1.3M */
export function compact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? MINUS : "";
  if (abs >= 1_000_000) return `${sign}${trim(abs / 1_000_000, 1)}M`;
  if (abs >= 1_000) return `${sign}${trim(abs / 1_000, 1)}K`;
  return `${sign}${int.format(abs)}`;
}

/** 0.482 → "48%" (digits = 1 → "48.2%") */
export function percent(ratio: number, digits = 0): string {
  return `${(ratio * 100).toFixed(digits)}%`.replace("-", MINUS);
}

/** 0.104 → "+10.4%", -0.02 → "−2.0%" */
export function signedPercent(ratio: number, digits = 1): string {
  const v = ratio * 100;
  const text = Math.abs(v).toFixed(digits);
  // A change that rounds to zero carries no sign: "0.0%", never "−0.0%".
  if (Number(text) === 0) return `${text}%`;
  return `${v > 0 ? "+" : MINUS}${text}%`;
}

/** Relative change between two values as a ratio. Returns 0 when there is no baseline. */
export function change(current: number, previous: number): number {
  if (!previous) return 0;
  return (current - previous) / Math.abs(previous);
}

function trim(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  return `${int.format(count)} ${count === 1 ? singular : (pluralForm ?? `${singular}s`)}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/* ── Dates ─────────────────────────────────────────────────────────────── */

type DateInput = string | Date;
const toDate = (d: DateInput): Date => (typeof d === "string" ? parseISO(d) : d);

/** "Dec 3" (adds the year when it is not the current one). */
export function shortDate(d: DateInput): string {
  const date = toDate(d);
  return format(date, isSameYear(date, new Date()) ? "MMM d" : "MMM d, yyyy");
}

/** "Wed, Dec 3" */
export function longDate(d: DateInput): string {
  const date = toDate(d);
  return format(date, isSameYear(date, new Date()) ? "EEE, MMM d" : "EEE, MMM d, yyyy");
}

/** "December 3, 2026" */
export function fullDate(d: DateInput): string {
  return format(toDate(d), "MMMM d, yyyy");
}

/** "2:30 PM" */
export function time(d: DateInput): string {
  return format(toDate(d), "h:mm a");
}

/** "2:30 – 4:00 PM" */
export function timeRange(start: DateInput, end: DateInput): string {
  const s = toDate(start);
  const e = toDate(end);
  const samePeriod = format(s, "a") === format(e, "a");
  return `${format(s, samePeriod ? "h:mm" : "h:mm a")} – ${format(e, "h:mm a")}`;
}

/** "Today" · "Tomorrow" · "Yesterday" · "Wed, Dec 3" */
export function dayLabel(d: DateInput): string {
  const date = toDate(d);
  const diff = differenceInCalendarDays(date, new Date());
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return longDate(date);
}

/** "Today, 2:30 PM" · "Wed, Dec 3, 2:30 PM" */
export function dateTime(d: DateInput): string {
  return `${dayLabel(d)}, ${time(d)}`;
}

/** "just now" · "4m ago" · "3h ago" · "Yesterday" · "5d ago" · "Nov 12" — also handles the future: "in 2h". */
export function relativeTime(d: DateInput): string {
  const date = toDate(d);
  const now = new Date();
  const mins = differenceInMinutes(now, date);
  if (mins < 0) {
    const ahead = -mins;
    if (ahead < 60) return `in ${Math.max(1, ahead)}m`;
    if (ahead < 60 * 24 && isSameDay(date, now)) return `in ${Math.round(ahead / 60)}h`;
    const days = differenceInCalendarDays(date, now);
    if (days === 1) return "Tomorrow";
    if (days < 7) return `in ${days}d`;
    return shortDate(date);
  }
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 60 * 24 && isSameDay(date, now)) return `${Math.floor(mins / 60)}h ago`;
  const days = differenceInCalendarDays(now, date);
  if (days <= 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return shortDate(date);
}

/** 95 → "1h 35m", 45 → "45m", 120 → "2h" */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

/** Whole days between now and a date (positive = in the past). */
export function daysAgo(d: DateInput): number {
  return differenceInCalendarDays(new Date(), toDate(d));
}

/* ── Addresses ─────────────────────────────────────────────────────────── */

/** "418 Juniper Ln, Austin, TX 78704" */
export function fullAddress(a: Address): string {
  return `${a.line1}${a.line2 ? `, ${a.line2}` : ""}, ${a.city}, ${a.state} ${a.zip}`;
}

/** "418 Juniper Ln · Austin" */
export function shortAddress(a: Address): string {
  return `${a.line1} · ${a.city}`;
}

/* ── Labels ────────────────────────────────────────────────────────────── */

/** "estimate_sent" → "Estimate sent" */
export function humanize(value: string): string {
  const s = value.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

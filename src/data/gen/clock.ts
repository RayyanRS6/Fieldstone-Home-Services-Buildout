/**
 * Time helpers for the generator. Every date in a workspace is derived from
 * one "now", in the viewer's local time, so the demo is always current:
 * today's schedule is today, "3 days ago" is three days ago. Holidays are the
 * business calendar's (`@/lib/calendar`), the same one the screens read.
 */
import { isHolidayDate } from "@/lib/calendar";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** A daily span, in minutes past local midnight, during which something plausibly happens. */
export interface ActiveWindow {
  start: number;
  end: number;
}

/** When the office works: staff replies, estimates going out, records being edited. */
export const OFFICE_HOURS: ActiveWindow = { start: 7 * 60 + 10, end: 18 * 60 + 20 };
/** When customers text, fill in web forms and open estimates. */
export const WAKING_HOURS: ActiveWindow = { start: 7 * 60, end: 22 * 60 + 10 };

/** Business hours used for the schedule (matches WorkspaceSettings.businessHours 7–18). */
export const BUSINESS_HOURS = { start: 7, end: 18 } as const;

export interface Clock {
  nowMs: number;
  /** Minutes past local midnight right now. */
  nowMinutes: number;
  /** Local timestamp `dayOffset` days from today at `minutes` past midnight. */
  at: (dayOffset: number, minutes: number) => number;
  /** Calendar-day offset of a timestamp from today (0 = today, -1 = yesterday). */
  dayOf: (ms: number) => number;
  /** Minutes past local midnight of a timestamp. */
  minutesOf: (ms: number) => number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: (dayOffset: number) => number;
  /** A holiday the office and the crews take off (see `isHolidayDate`). */
  isHoliday: (dayOffset: number) => boolean;
  /** Monday to Friday except holidays — and always today, so the demo never opens on an empty day. */
  isWorkday: (dayOffset: number) => boolean;
  /** Move `count` workdays from `dayOffset` (negative = back). `count` 0 snaps back to the nearest workday. */
  shiftWorkdays: (dayOffset: number, count: number) => number;
  /** The moment `minutes` of active time ago: nights outside the window are skipped. */
  activeAgo: (minutes: number, window?: ActiveWindow) => number;
  /** The latest moment at or before `ms` that is inside the window and already in the past. */
  settle: (ms: number, window?: ActiveWindow) => number;
  /** First local midnight of the month `offset` months from the current one. */
  monthStart: (offset: number) => number;
  iso: (ms: number) => string;
}

/*
 * Date labels. The generator writes a few hundred of them per company at app
 * start, so they are put together by hand instead of going through a general
 * formatter. US English, local time — the same output as date-fns `format`.
 */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const two = (value: number): string => (value < 10 ? `0${value}` : String(value));

export const label = {
  /** "December" */
  month: (ms: number): string => MONTHS[new Date(ms).getMonth()],
  /** "Dec" */
  monthShort: (ms: number): string => MONTHS[new Date(ms).getMonth()].slice(0, 3),
  /** "2026-12" */
  monthKey: (ms: number): string => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}`;
  },
  /** "2026-12-03" */
  dateKey: (ms: number): string => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  },
  /** "Dec 3" */
  date: (ms: number): string => {
    const d = new Date(ms);
    return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
  },
  /** "December 3" */
  dateLong: (ms: number): string => {
    const d = new Date(ms);
    return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  },
  /** "Thursday" */
  weekday: (ms: number): string => WEEKDAYS[new Date(ms).getDay()],
  /** "Thu, Dec 3" */
  day: (ms: number): string => {
    const d = new Date(ms);
    return `${WEEKDAYS[d.getDay()].slice(0, 3)}, ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
  },
  /** "2:30 PM" */
  time: (ms: number): string => {
    const d = new Date(ms);
    const hours = d.getHours();
    return `${hours % 12 === 0 ? 12 : hours % 12}:${two(d.getMinutes())} ${hours < 12 ? "AM" : "PM"}`;
  },
};

/** "2026-12-03T" for each UTC day, worked out once: a workspace writes thousands of timestamps on a few hundred days. */
const isoDays = new Map<number, string>();

/** The same string as `new Date(ms).toISOString()`, without building a date for every timestamp. */
export function isoOf(ms: number): string {
  const t = Math.trunc(ms);
  const time = ((t % DAY) + DAY) % DAY;
  const day = t - time;
  let prefix = isoDays.get(day);
  if (prefix === undefined) {
    prefix = new Date(day).toISOString().slice(0, 11);
    isoDays.set(day, prefix);
  }
  const milli = time % 1000;
  const seconds = Math.floor(time / 1000);
  return `${prefix}${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}.${milli < 10 ? "00" : milli < 100 ? "0" : ""}${milli}Z`;
}

/** Build the clock for one generation run. */
export function createClock(now: Date): Clock {
  const nowMs = now.getTime();
  const year = now.getFullYear();
  const month = now.getMonth();
  const date = now.getDate();
  const todayUtc = Date.UTC(year, month, date);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Built from local date parts (not by adding milliseconds) so daylight-saving changes cannot shift a time of day.
  const at = (dayOffset: number, minutes: number): number =>
    new Date(year, month, date + dayOffset, 0, 0, Math.round(minutes * 60)).getTime();

  const dayOf = (ms: number): number => {
    const d = new Date(ms);
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - todayUtc) / DAY);
  };

  const minutesOf = (ms: number): number => {
    const d = new Date(ms);
    return d.getHours() * 60 + d.getMinutes();
  };

  // Asked thousands of times per workspace about the same few dozen days.
  const weekdays = new Map<number, number>();
  const holidays = new Map<number, boolean>();
  const weekday = (dayOffset: number): number => {
    let day = weekdays.get(dayOffset);
    if (day === undefined) {
      day = new Date(year, month, date + dayOffset).getDay();
      weekdays.set(dayOffset, day);
    }
    return day;
  };
  const isHoliday = (dayOffset: number): boolean => {
    let holiday = holidays.get(dayOffset);
    if (holiday === undefined) {
      holiday = isHolidayDate(new Date(year, month, date + dayOffset));
      holidays.set(dayOffset, holiday);
    }
    return holiday;
  };

  const isWorkday = (dayOffset: number): boolean => {
    if (dayOffset === 0) return true;
    const day = weekday(dayOffset);
    return day !== 0 && day !== 6 && !isHoliday(dayOffset);
  };

  const shiftWorkdays = (dayOffset: number, count: number): number => {
    const step = count < 0 ? -1 : 1;
    let day = dayOffset;
    while (!isWorkday(day)) day -= 1;
    for (let left = Math.abs(count); left > 0; left -= 1) {
      day += step;
      while (!isWorkday(day)) day += step;
    }
    return day;
  };

  const activeAgo = (minutes: number, window: ActiveWindow = WAKING_HOURS): number => {
    let day = 0;
    let cursor = Math.min(nowMinutes, window.end);
    if (nowMinutes < window.start) {
      day = -1;
      cursor = window.end;
    }
    let left = Math.max(0, minutes);
    for (;;) {
      const room = cursor - window.start;
      if (left <= room) return Math.min(at(day, cursor - left), nowMs - MINUTE);
      left -= room;
      day -= 1;
      cursor = window.end;
    }
  };

  const settle = (ms: number, window: ActiveWindow = WAKING_HOURS): number => {
    const t = Math.min(ms, nowMs - MINUTE);
    const day = dayOf(t);
    const minutes = minutesOf(t);
    if (minutes > window.end) return at(day, window.end);
    if (minutes < window.start) return at(day - 1, window.end);
    return t;
  };

  return {
    nowMs,
    nowMinutes,
    at,
    dayOf,
    minutesOf,
    weekday,
    isHoliday,
    isWorkday,
    shiftWorkdays,
    activeAgo,
    settle,
    monthStart: (offset) => new Date(year, month + offset, 1).getTime(),
    iso: isoOf,
  };
}

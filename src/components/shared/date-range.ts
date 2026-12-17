import {
  endOfDay,
  format,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfYear,
  subDays,
  subMonths,
  subQuarters,
  subWeeks,
  subYears,
} from "date-fns";

/** The standard reporting periods. Every period runs to the end of today. */
export type DateRangePreset = "today" | "7d" | "30d" | "month" | "quarter" | "year";

export interface ResolvedDateRange {
  start: Date;
  end: Date;
  /**
   * The comparison period of the same length that ends just before `start` (to date for month / quarter / year).
   * Today compares with the same weekday a week earlier, up to the same time of day.
   */
  previousStart: Date;
  previousEnd: Date;
  /** "Last 30 days" */
  label: string;
  /** "vs previous 30 days", "vs last Thursday" — ready for a stat card's delta label. */
  comparisonLabel: string;
}

export const DATE_RANGE_PRESETS: ReadonlyArray<{ value: DateRangePreset; label: string }> = [
  { label: "Today", value: "today" },
  { label: "Last 7 days", value: "7d" },
  { label: "Last 30 days", value: "30d" },
  { label: "This month", value: "month" },
  { label: "This quarter", value: "quarter" },
  { label: "This year", value: "year" },
];

/** Same span one period back, ending at the same point in that period (month / quarter / year to date). */
function periodToDate(
  label: string,
  comparisonLabel: string,
  start: Date,
  now: Date,
  back: (date: Date) => Date,
): ResolvedDateRange {
  return {
    comparisonLabel,
    end: endOfDay(now),
    label,
    previousEnd: endOfDay(back(now)),
    previousStart: back(start),
    start,
  };
}

/**
 * Today so far against the same weekday a week earlier, up to the same time of day: a Monday
 * compared with the Sunday before it would read +500%, and a morning with a whole day.
 */
function today(now: Date): ResolvedDateRange {
  const weekAgo = subWeeks(now, 1);
  return {
    comparisonLabel: `vs last ${format(weekAgo, "EEEE")}`,
    end: endOfDay(now),
    label: "Today",
    previousEnd: weekAgo,
    previousStart: startOfDay(weekAgo),
    start: startOfDay(now),
  };
}

/** The trailing `days` days including today, against the `days` days before them. */
function trailing(days: number, label: string, comparisonLabel: string, now: Date): ResolvedDateRange {
  const start = startOfDay(subDays(now, days - 1));
  return {
    comparisonLabel,
    end: endOfDay(now),
    label,
    previousEnd: endOfDay(subDays(start, 1)),
    previousStart: subDays(start, days),
    start,
  };
}

/**
 * Turns a period preset into concrete dates plus the comparison period.
 * Pure: pass `now` to pin it in tests.
 *
 * @example
 * const range = resolveDateRange("30d");
 * const current = sum(jobs.filter((j) => within(j.completedAt, range.start, range.end)));
 * const previous = sum(jobs.filter((j) => within(j.completedAt, range.previousStart, range.previousEnd)));
 * <StatCard label="Revenue" value={money(current)} delta={change(current, previous)} deltaLabel={range.comparisonLabel} />
 */
export function resolveDateRange(preset: DateRangePreset, now: Date = new Date()): ResolvedDateRange {
  switch (preset) {
    case "today":
      return today(now);
    case "7d":
      return trailing(7, "Last 7 days", "vs previous 7 days", now);
    case "30d":
      return trailing(30, "Last 30 days", "vs previous 30 days", now);
    case "month":
      return periodToDate("This month", "vs last month", startOfMonth(now), now, (date) => subMonths(date, 1));
    case "quarter":
      return periodToDate("This quarter", "vs last quarter", startOfQuarter(now), now, (date) => subQuarters(date, 1));
    case "year":
      return periodToDate("This year", "vs last year", startOfYear(now), now, (date) => subYears(date, 1));
  }
}

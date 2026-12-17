/**
 * The business calendar every company in the demo keeps — the one the seed
 * generator schedules by and the screens read (empty holidays in Reports'
 * utilization strips, for example). Pure; local time.
 */

/**
 * The days a home-services company closes: New Year's Day, Memorial Day, the Fourth of July, Labor Day, Thanksgiving
 * and Christmas Day. Nobody books a design consultation on Thanksgiving morning.
 */
export function isHolidayDate(date: Date): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  const weekday = date.getDay();
  if ((month === 0 && day === 1) || (month === 6 && day === 4) || (month === 11 && day === 25)) return true;
  if (month === 4) return weekday === 1 && day > 24; // the last Monday of May
  if (month === 8) return weekday === 1 && day <= 7; // the first Monday of September
  return month === 10 && weekday === 4 && day >= 22 && day <= 28; // the fourth Thursday of November
}

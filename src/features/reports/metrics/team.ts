/**
 * Team: technicians' own numbers (career jobs and visits, revenue this month,
 * rating, on-time arrival, utilization) and the sales side's pipeline.
 */
import { format, startOfDay, subDays } from "date-fns";
import type { HeatStripCell } from "@/components/charts";
import { isHolidayDate } from "@/lib/calendar";
import { OPEN_STAGE_IDS } from "@/data/pipeline";
import type { Appointment, Job, Lead, TeamMember } from "@/types";

const HOUR = 3_600_000;

/** Technicians by revenue this month, then by jobs. */
export function rankTechnicians(technicians: readonly TeamMember[]): TeamMember[] {
  return technicians.toSorted(
    (a, b) =>
      b.stats.revenueMtd - a.stats.revenueMtd ||
      b.stats.jobsCompleted - a.stats.jobsCompleted ||
      a.name.localeCompare(b.name),
  );
}

export interface UtilizationRow {
  member: TeamMember;
  cells: HeatStripCell[];
  /** Mean over the days worked, 0–100. */
  average: number;
}

/** Hours of [start, end) that fall inside [from, to). */
function overlapHours(start: number, end: number, from: number, to: number): number {
  return Math.max(0, Math.min(end, to) - Math.max(start, from)) / HOUR;
}

/** A crew day on a job the schedule holds no appointment for. */
const CREW_DAY_HOURS = 8;

/**
 * Hours a technician is booked inside one working day: the appointments they
 * are assigned to; on a day without any, a crew day on a job they lead or crew
 * that the schedule holds no crew days for. A job's span runs from its first
 * morning to its last afternoon, nights included, so it would otherwise book
 * every business hour in between — and a job with crew days on the schedule
 * is off on the days between them (a weekend, a holiday, the inspector's day).
 */
function bookedHours(
  member: TeamMember,
  appointments: readonly Appointment[],
  jobs: readonly Job[],
  scheduledJobs: ReadonlySet<string>,
  from: number,
  to: number,
): number {
  let visits = 0;
  for (const appointment of appointments) {
    if (appointment.status === "cancelled" || appointment.status === "no_show") continue;
    if (!appointment.assigneeIds.includes(member.id)) continue;
    visits += overlapHours(Date.parse(appointment.start), Date.parse(appointment.end), from, to);
  }
  let work = 0;
  for (const job of jobs) {
    if (job.status === "cancelled" || (job.leadTechId !== member.id && !job.crewIds.includes(member.id))) continue;
    if (scheduledJobs.has(job.id)) continue;
    work += overlapHours(Date.parse(job.scheduledStart), Date.parse(job.completedAt ?? job.scheduledEnd), from, to);
  }
  return visits > 0 ? visits : Math.min(work, CREW_DAY_HOURS);
}

/** Appointments per weekday (Sunday first), cancelled ones aside. */
function weekdayCounts(appointments: readonly Appointment[]): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const appointment of appointments) {
    if (appointment.status !== "cancelled") counts[new Date(appointment.start).getDay()] += 1;
  }
  return counts;
}

/** A week before anything is booked: weekdays full, Saturday light, Sunday off. */
const DEFAULT_WEEK = [0, 1, 1, 1, 1, 1, 0.3];
/** How many appointments' worth of the company's rhythm a technician's own schedule starts from. */
const PRIOR = 6;

/** The mean of the days with anything on them. */
function workedAverage(values: readonly number[]): number {
  const worked = values.filter((value) => value > 0);
  return worked.length > 0 ? worked.reduce((sum, value) => sum + value, 0) / worked.length : 0;
}

/**
 * Daily utilization over the last `days` days, in percent — an estimate, since
 * hours are not tracked day by day. Each technician's stats give the level
 * (their utilization), their own appointments the weekly rhythm (the
 * company's fills in where they have few), and holidays and days with nothing
 * booked stay empty. Hours actually booked on the schedule count in full, and
 * a row averages out at the technician's own rate over the days worked.
 */
export function utilizationRows(
  technicians: readonly TeamMember[],
  records: { appointments: readonly Appointment[]; jobs: readonly Job[] },
  hours: { start: number; end: number },
  now: number,
  days = 14,
): UtilizationRow[] {
  const today = startOfDay(now);
  const dates = Array.from({ length: days }, (_, index) => subDays(today, days - 1 - index));
  const dayHours = Math.max(1, hours.end - hours.start);
  const company = weekdayCounts(records.appointments);
  const companyTotal = company.reduce((sum, count) => sum + count, 0);
  const scheduledJobs = new Set(
    records.appointments.flatMap((appointment) =>
      appointment.jobId && appointment.status !== "cancelled" ? [appointment.jobId] : [],
    ),
  );
  const defaultTotal = DEFAULT_WEEK.reduce((sum, weight) => sum + weight, 0);
  const companyShare =
    companyTotal > 0 ? company.map((count) => count / companyTotal) : DEFAULT_WEEK.map((weight) => weight / defaultTotal);

  return technicians.map((member) => {
    const own = weekdayCounts(records.appointments.filter((appointment) => appointment.assigneeIds.includes(member.id)));
    const ownTotal = own.reduce((sum, count) => sum + count, 0);
    const rhythm = own.map((count, weekday) => (count + PRIOR * companyShare[weekday]) / (ownTotal + PRIOR));
    const open = dates.map((date) => !isHolidayDate(date) && rhythm[date.getDay()] > 0);
    const openDays = open.filter(Boolean).length;
    const typical =
      openDays > 0 ? dates.reduce((sum, date, index) => sum + (open[index] ? rhythm[date.getDay()] : 0), 0) / openDays : 0;

    const load = dates.map((date, index) =>
      open[index] && typical > 0 ? (member.stats.utilization * rhythm[date.getDay()]) / typical : 0,
    );
    // Closed days (holidays, a weekday nobody works) stay empty.
    const booked = dates.map((date, index) => {
      if (!open[index]) return 0;
      const from = date.getTime() + hours.start * HOUR;
      return bookedHours(member, records.appointments, records.jobs, scheduledJobs, from, from + dayHours * HOUR) / dayHours;
    });
    const shares = (scale: number): number[] =>
      load.map((value, index) => Math.min(1, Math.max(value * scale, booked[index])));
    // The cap at 100% and the hours actually booked pull the plain estimate off the technician's own rate
    // (84% would average 68%); scale it until the days worked average out at that rate, as the leaderboard says.
    let low = 0;
    let high = 4;
    for (let step = 0; step < 24; step += 1) {
      const middle = (low + high) / 2;
      if (workedAverage(shares(middle)) < member.stats.utilization) low = middle;
      else high = middle;
    }
    const cells = shares(high).map((share, index) => ({
      label: index === days - 1 ? "Today" : format(dates[index], "EEE, MMM d"),
      value: Math.round(share * 100),
    }));
    return { member, cells, average: workedAverage(cells.map((cell) => cell.value)) };
  });
}

export interface SellerRow {
  member: TeamMember;
  /** Leads on record they own. */
  leads: number;
  won: number;
  wonValue: number;
  open: number;
  openValue: number;
}

/** Owners and salespeople with the leads they own on record. */
export function sellerRows(team: readonly TeamMember[], leads: readonly Lead[]): SellerRow[] {
  return team
    .filter((member) => member.role === "sales" || member.role === "owner")
    .map((member) => {
      const own = leads.filter((lead) => lead.ownerId === member.id);
      const won = own.filter((lead) => lead.stage === "won");
      const open = own.filter((lead) => OPEN_STAGE_IDS.includes(lead.stage));
      return {
        member,
        leads: own.length,
        won: won.length,
        wonValue: won.reduce((sum, lead) => sum + lead.value, 0),
        open: open.length,
        openValue: open.reduce((sum, lead) => sum + lead.value, 0),
      };
    })
    .toSorted((a, b) => b.wonValue - a.wonValue || b.openValue - a.openValue || a.member.name.localeCompare(b.member.name));
}

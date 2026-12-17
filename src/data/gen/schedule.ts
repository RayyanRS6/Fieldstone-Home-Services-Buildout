/**
 * The calendar: two weeks back, two weeks ahead. Jobs put their crews on site
 * day by day, leads get their sales visits, and maintenance visits and
 * follow-ups fill the gaps. Nobody is ever double-booked, everything sits
 * inside business hours, and today always has a full, well-spread day whose
 * statuses follow the clock.
 */
import { paths } from "@/app/paths";
import type { Appointment, AppointmentStatus, AppointmentType, Customer, MemberStatus, TeamMember, VisitOutcome, WorkflowStage } from "@/types";
import type { AutomationBook } from "./automations";
import type { TradeModule } from "./catalog";
import { BUSINESS_HOURS, HOUR, MINUTE, OFFICE_HOURS } from "./clock";
import type { GenContext } from "./context";
import type { CustomerBook } from "./customers";
import type { JobDraft, LeadDraft } from "./drafts";
import { numberJobs } from "./jobs";
import { fitsSubject, type Phrasebook, type Pool } from "./phrases";
import { clamp } from "./rng";
import { siteStages, stagesForDay } from "./tasks";
import type { Team } from "./team";
import { ACCESS_NOTES, BUSINESS_ACCESS_NOTES, fitLeadNoteToVisit, fitNoteToVisit, fitsVisit, HOME_LIFE, type MaintenanceOutcome } from "./trades";

const OPEN = BUSINESS_HOURS.start * 60;
const CLOSE = BUSINESS_HOURS.end * 60;
const WINDOW_DAYS = 14;
/** Minutes kept free between two appointments of the same person, for the drive. */
const TRAVEL = 30;
/** A crew block this long takes the person's day. */
const FULL_DAY = 300;
/** Longest the field app's technician stays on a running job in a day, so the rest of the day has room for visits. */
const HERO_JOB_HOURS = 4.5;
const EN_ROUTE_LEAD = 40;

/** Same five steps the app gives a newly booked visit. */
const VISIT_CHECKLIST = [
  "Confirm scope with the customer",
  "Take measurements",
  "Photograph existing conditions",
  "Note access, parking and hazards",
  "Discuss budget and timeline",
];

const FOLLOW_UP_CHECKLIST = [
  "Review the completed work with the customer",
  "Check for leaks, noise or defects",
  "Confirm warranty paperwork is on file",
  "Ask about a review or referral",
];

/** How a check on finished work goes. */
const FOLLOW_UP_OUTCOMES: MaintenanceOutcome[] = [
  {
    summary: "Walked the finished work with the customer. Everything is working as it should.",
    findings: ["No leaks, noise or defects found", "Left the warranty paperwork and care instructions"],
    next: "No further action needed",
  },
  {
    summary: "Checked the work and found nothing to correct. Customer is happy with the result.",
    findings: ["Customer had two questions about care and upkeep; both answered", "Warranty registration is on file"],
    next: "Ask for a review next week",
  },
  {
    summary: "Went through the open items with the customer and closed out the last of them.",
    findings: ["One small touch-up done on the spot", "Customer signed off on the punch list"],
    next: "No further action needed",
  },
  {
    summary: "Everything checked out, and the customer is thinking about more work.",
    findings: ["No defects found in the completed work", "Customer described a second project and asked what it would cost"],
    next: "Send a quote for the additional work they mentioned",
  },
];

/** How sitting down with a customer over an estimate goes. */
const REVIEW_OUTCOMES: MaintenanceOutcome[] = [
  {
    summary: "Went through the estimate line by line and answered their questions.",
    findings: ["Their main question was the timeline, not the price", "Both decision-makers were present"],
    next: "Call back Friday for a decision",
  },
  {
    summary: "Reviewed the options in person. They want one change priced before deciding.",
    findings: ["They are comparing one other quote", "The optional items were the sticking point"],
    next: "Send a revised estimate with the change we discussed",
  },
];

/** A plan visit in a trade that has not described its own. */
const ROUTINE_OUTCOME: MaintenanceOutcome = {
  summary: "Maintenance visit complete. Nothing needs attention.",
  findings: ["Everything on the checklist checked out", "Reviewed the visit with the customer"],
  next: "No action needed. Next visit as scheduled",
};

/** What a crew ticks off on a job that is done in one visit. */
const ONE_VISIT_JOB_CHECKLIST = [
  "Go over the work order with the customer",
  "Protect floors and the work area",
  "Complete the work on the order",
  "Test the work and photograph it",
  "Clean up and collect the sign-off",
];

/**
 * What a crew works through on on-site day `index` (0-based) of a job that takes `days`: the job's own tasks of the
 * stages that day covers (tasks.ts) — the same days the job ticks them off on — and the stages by name. Steps that
 * come before a crew (assessment, design, permits, ordering) are never on a crew's checklist.
 */
function workOn(job: JobDraft, index: number, days: number): { labels: string[]; stages: WorkflowStage[] } {
  const covered = stagesForDay(siteStages(job.plan), index, days);
  const labels = job.plan.filter((task) => covered.includes(task.stage) && task.stage >= job.trade.siteStage).map((task) => task.label);
  return { labels, stages: covered.map((stage) => job.trade.workflow[stage]) };
}

/** Workdays a one-visit job still ahead may slide by, nearest first, when nobody of its trade has room on its day. */
const AHEAD_STEPS = Array.from({ length: 20 }, (_, i) => i + 1);

const VISIT_SLOTS = [8 * 60, 10 * 60, 13 * 60, 15 * 60, 9 * 60, 11 * 60, 14 * 60, 16 * 60];
const FILLER_SLOTS = [8 * 60, 9 * 60 + 30, 11 * 60, 13 * 60, 14 * 60 + 30, 16 * 60];

interface Booking {
  type: AppointmentType;
  title: string;
  customer: Customer;
  trade: TradeModule;
  /** Job title that copy is matched against. */
  subject: string;
  assignees: string[];
  day: number;
  /** Minutes past midnight. */
  start: number;
  end: number;
  /** When it went on the calendar. */
  bookedMs: number;
  lead?: LeadDraft;
  job?: JobDraft;
  /** For job blocks: which on-site day this is (0-based). */
  jobDay?: number;
  /** For follow-ups: what the visit is about. */
  about?: "job" | "estimate";
  forced?: "cancelled" | "no_show";
}

export interface ScheduleInputs {
  ctx: GenContext;
  team: Team;
  customers: CustomerBook;
  leads: LeadDraft[];
  jobs: JobDraft[];
  phrases: Phrasebook;
  automations: AutomationBook;
}

/**
 * Build the calendar. Side effects, by design: jobs get their lead technician
 * and crew, their final dates and (from those) their numbers; leads and jobs
 * get links to their appointments; and every team member's status is set from
 * where today's schedule puts them right now.
 */
export function buildSchedule({ ctx, team, customers, leads, jobs, phrases, automations }: ScheduleInputs): Appointment[] {
  const { clock, trades } = ctx;
  const rng = ctx.rng("schedule");
  if (trades.length === 0) return [];

  const techs = team.techs.length > 0 ? team.techs : [team.owner];
  const hero = team.hero ?? team.owner;
  const dispatcher = team.dispatchers[0] ?? team.office[0] ?? team.owner;
  // Who booked a visit that is not a lead's site visit: the dispatcher, or — about one in three each — an office admin.
  // Its own stream, so the rest of the schedule draws as before.
  const admins = team.office.filter((member) => member.role === "admin" && member !== dispatcher);
  const bookers = [dispatcher, ...admins];
  const bookerRng = ctx.rng("schedule/booker");
  const booker = (): TeamMember => bookerRng.weighted(bookers, (_, i) => (i === 0 ? Math.max(1, 3 - admins.length) : 1));
  const bookings: Booking[] = [];
  const diary = new Map<string, Map<number, Booking[]>>();

  /* ── who works when ── */

  const off = new Map<string, Set<number>>();
  const markOff = (memberId: string, day: number): void => {
    off.set(memberId, (off.get(memberId) ?? new Set()).add(day));
  };
  team.members.forEach((member) => {
    const techIndex = techs.indexOf(member);
    for (let day = -WINDOW_DAYS; day <= WINDOW_DAYS; day += 1) {
      if (day === 0) continue;
      const weekday = clock.weekday(day);
      // Nobody works Sundays or holidays; Saturdays run on a one-in-three rotation of technicians.
      if (weekday === 0 || clock.isHoliday(day)) markOff(member.id, day);
      else if (weekday === 6 && (techIndex < 0 || (techIndex + Math.floor((day + 700) / 7)) % 3 !== 0)) markOff(member.id, day);
    }
  });
  // In a bigger team someone always has the day off.
  const todayIsWeekday = clock.weekday(0) !== 0 && clock.weekday(0) !== 6;
  if (todayIsWeekday && team.techs.length >= 8) markOff(team.techs[team.techs.length - 1].id, 0);

  const works = (memberId: string, day: number): boolean => !off.get(memberId)?.has(day);
  const dayOf = (memberId: string, day: number): Booking[] => diary.get(memberId)?.get(day) ?? [];
  const free = (memberId: string, day: number, start: number, end: number): boolean =>
    works(memberId, day) && dayOf(memberId, day).every((b) => end + TRAVEL <= b.start || start >= b.end + TRAVEL);

  /** First start at or after `from` (then before it) where everyone is free for `minutes`. */
  const findStart = (memberIds: string[], day: number, minutes: number, from = 8 * 60): number | undefined => {
    const fits = (start: number): boolean => memberIds.every((id) => free(id, day, start, start + minutes));
    const first = clamp(from, OPEN + 30, CLOSE - minutes);
    for (let start = first; start + minutes <= CLOSE; start += 30) if (fits(start)) return start;
    for (let start = first - 30; start >= OPEN + 30; start -= 30) if (fits(start)) return start;
    return undefined;
  };

  /** Take the people's time without putting anything on the calendar (crew days outside the calendar's window). */
  const reserve = (booking: Booking): void => {
    for (const id of booking.assignees) {
      const days = diary.get(id) ?? new Map<number, Booking[]>();
      days.set(booking.day, [...(days.get(booking.day) ?? []), booking]);
      diary.set(id, days);
    }
  };
  const place = (booking: Booking): Booking => {
    bookings.push(booking);
    reserve(booking);
    return booking;
  };

  const inWindow = (day: number): boolean => day >= -WINDOW_DAYS && day <= WINDOW_DAYS;
  const countOn = (day: number): number => bookings.filter((b) => b.day === day).length;
  const countFor = (memberId: string, day: number): number => dayOf(memberId, day).length;

  /* ── 1. crews on jobs ── */

  const jobLoad = new Map<string, number>();
  const skilled = (trade: TradeModule): TeamMember[] => {
    const match = techs.filter((t) => t.skills.includes(trade.id));
    return match.length > 0 ? match : techs;
  };
  /** The on-site days of a job that actually happen (a paused job stops after the days already worked). */
  const liveDays = (draft: JobDraft): number[] =>
    draft.job.status === "on_hold" ? draft.workdays.slice(0, draft.doneDays) : draft.workdays;

  const inProgress = jobs.filter((d) => d.job.status === "in_progress");
  // The field app's default technician leads one live job in half-day blocks, so their day still has room for visits.
  const heroJob = inProgress
    .filter((d) => hero.skills.includes(d.trade.id) || techs.length === 1)
    .sort((a, b) => a.dayHours[0] * a.workdays.length - b.dayHours[0] * b.workdays.length)[0];
  if (heroJob) heroJob.dayHours = heroJob.dayHours.map((h) => Math.min(h, HERO_JOB_HOURS));

  /** Every job's days on site, calendar or not, so nobody leads two jobs at the same time. */
  const jobBlocks = new Map<JobDraft, Booking[]>();
  const fullDayCrews = new Map<number, number>();
  /** Technicians who are on a job in progress. */
  const onRunningJobs = new Set<string>();

  // Running jobs first (they need someone on site today), the field app's own job before the others.
  // Then the rest, longest days first: a full day has to be placed before the short visits that can go around it.
  const ordered = [
    ...inProgress.filter((d) => d === heroJob),
    ...inProgress.filter((d) => d !== heroJob),
    ...jobs.filter((d) => d.job.status !== "in_progress").sort((a, b) => b.dayHours[0] - a.dayHours[0]),
  ];
  for (const draft of ordered) {
    const { job, trade } = draft;
    const days = liveDays(draft).map((day, index) => ({ day, index }));
    let minutes = Math.round(draft.dayHours[0] * 60);
    const candidates = skilled(trade);
    const onSiteToday = job.status === "in_progress" && days.some(({ day }) => day === 0);
    const fits = (member: TeamMember, day: number, length = minutes): boolean =>
      length >= FULL_DAY ? free(member.id, day, 8 * 60, 8 * 60 + length) : findStart([member.id], day, length) !== undefined;
    /** Whether the person can be there today. The field app's technician only ever gives a job half of today. */
    const fitsToday = (member: TeamMember): boolean =>
      fits(member, 0, member === hero && techs.length > 1 ? Math.min(minutes, HERO_JOB_HOURS * 60) : minutes);
    /**
     * Who should take the job: someone who can be on site today if the job is running, then people of
     * the trade before anyone else, then (for a full day today) anyone but the field app's technician,
     * then whoever is free on most of its days and carries the least.
     */
    const byFit = (members: TeamMember[]): TeamMember[] =>
      members
        .map((member) => ({
          member,
          away: onSiteToday && !fitsToday(member) ? 1 : 0,
          outside: candidates.includes(member) ? 0 : 1,
          spared: onSiteToday && member === hero && minutes >= FULL_DAY && techs.length > 1 ? 1 : 0,
          conflicts: days.filter(({ day }) => !fits(member, day)).length,
          load: jobLoad.get(member.id) ?? 0,
        }))
        .sort((a, b) => a.away - b.away || a.outside - b.outside || a.spared - b.spared || a.conflicts - b.conflicts || a.load - b.load)
        .map((entry) => entry.member);

    let lead = draft === heroJob ? hero : byFit(techs)[0];
    // A running job the field app's technician leads takes half of their day, today and on its other days.
    const heroLed = lead === hero && onSiteToday && techs.length > 1;
    if (heroLed) {
      draft.dayHours = draft.dayHours.map((h) => Math.min(h, HERO_JOB_HOURS));
      minutes = Math.round(draft.dayHours[0] * 60);
    }
    const crewSize = heroLed || draft === heroJob ? 1 : draft.ref.kind === "project" ? rng.int(trade.profile.crew[0], trade.profile.crew[1]) : trade.profile.crew[0] >= 3 ? 2 : 1;
    // Helpers come from the trade; a job is short-handed before it borrows someone from another one. A running job
    // also leaves one technician of the trade off the long jobs, because someone has to take the service calls.
    const running = job.status === "in_progress";
    const available = candidates.filter((t) => t !== lead && t !== hero && !(running && onRunningJobs.has(t.id)));
    const spare = running ? candidates.filter((t) => t !== lead && !onRunningJobs.has(t.id)).length - 1 : available.length;
    const helpers = byFit(available).slice(0, clamp(crewSize - 1, 0, Math.max(0, spare)));
    job.leadTechId = lead.id;
    job.crewIds = [lead.id, ...helpers.map((h) => h.id)];
    for (const member of [lead, ...helpers]) {
      jobLoad.set(member.id, (jobLoad.get(member.id) ?? 0) + days.length);
      if (running) onRunningJobs.add(member.id);
    }

    /** When `who` (the lead, unless said otherwise) can start on `day`, if at all. */
    const startOn = (day: number, index: number, who: TeamMember = lead): number | undefined => {
      if (minutes >= FULL_DAY) {
        // The first crew out each morning leaves at 7:30, the rest at 8.
        const early = (fullDayCrews.get(day) ?? 0) % 2 === 0 ? 7 * 60 + 30 : 8 * 60;
        return free(who.id, day, early, early + minutes) ? early : undefined;
      }
      const hasMorningJob = dayOf(who.id, day).some((b) => b.type === "job" && b.start < 12 * 60);
      return findStart([who.id], day, minutes, heroLed && day === 0 && !hasMorningJob ? 12 * 60 + 30 : index % 2 === 0 ? 8 * 60 : 13 * 60);
    };

    const blocks: Booking[] = [];
    for (const planned of days) {
      const { index } = planned;
      let { day } = planned;
      let start = startOn(day, index);
      if (start === undefined && draft.workdays.length === 1) {
        // The lead's day is full. Someone else of the trade who is free takes the job; failing that, a one-visit job
        // moves to the nearest workday that has room: later for work still ahead (up to four weeks, when long projects
        // hold the whole crew), either way for work already done. It never moves to before it was booked, unless the
        // booking is free to move with it (a service call that nothing else — no quote, no lead — is dated from).
        const others = candidates.filter((member) => member !== lead);
        const takerOn = (on: number): TeamMember | undefined =>
          startOn(on, index) !== undefined ? lead : others.find((member) => startOn(on, index, member) !== undefined);
        const booked = clock.dayOf(draft.createdMs);
        const loose = draft.estimate === undefined && draft.lead === undefined;
        let taker = takerOn(day);
        if (!taker) {
          for (const step of day > 0 ? AHEAD_STEPS : [1, -1, 2, -2, 3, -3, -4, -5]) {
            const other = clock.shiftWorkdays(day, step);
            const allowed = day > 0 ? other >= 1 : other <= -1 && (other > booked || loose);
            taker = allowed ? takerOn(other) : undefined;
            if (!taker) continue;
            if (other <= booked) draft.createdMs = clock.at(clock.shiftWorkdays(other - (day - booked), 0), clock.minutesOf(draft.createdMs));
            day = other;
            draft.workdays[0] = other;
            break;
          }
        }
        if (taker && taker !== lead) {
          // The job changes hands: the new lead runs it with whoever of the crew is left.
          jobLoad.set(lead.id, (jobLoad.get(lead.id) ?? 0) - days.length);
          jobLoad.set(taker.id, (jobLoad.get(taker.id) ?? 0) + days.length);
          const handedOver = lead;
          lead = taker;
          job.leadTechId = lead.id;
          job.crewIds = [lead.id, ...job.crewIds.filter((id) => id !== lead.id && id !== handedOver.id)];
        }
        if (taker) start = startOn(day, index);
      }
      if (start === undefined) continue;
      if (minutes >= FULL_DAY) fullDayCrews.set(day, (fullDayCrews.get(day) ?? 0) + 1);
      const end = start + minutes;
      draft.dayStarts[index] = start;
      const crew = helpers.filter((h) => h !== lead && job.crewIds.includes(h.id) && free(h.id, day, start, end));
      const block: Booking = {
        type: "job",
        // The day count is always true; the trade's stage names are written for its main kind of job and do not fit every other.
        title: draft.workdays.length > 1 ? `${job.title} — Day ${index + 1} of ${draft.workdays.length}` : job.title,
        customer: draft.customer,
        trade,
        subject: draft.subject,
        assignees: [lead.id, ...crew.map((c) => c.id)],
        day,
        start,
        end,
        bookedMs: draft.createdMs + 20 * MINUTE,
        job: draft,
        jobDay: index,
      };
      blocks.push(block);
      // Only the days inside the window become appointments; the rest just keep the crew's time taken.
      if (inWindow(day)) place(block);
      else reserve(block);
    }
    jobBlocks.set(draft, blocks);
  }

  // Jobs take their dates from where their crews ended up, and their numbers from the order they start in.
  jobs.forEach((draft, index) => {
    const blocks = jobBlocks.get(draft) ?? [];
    if (blocks.length === 0) return;
    const first = blocks[0];
    const last = blocks[blocks.length - 1];
    if (first.jobDay === 0) draft.job.scheduledStart = clock.iso(clock.at(first.day, first.start));
    if (last.jobDay === draft.workdays.length - 1) {
      draft.job.scheduledEnd = clock.iso(clock.at(last.day, last.end));
      // Marked complete as the crew packs up, a few minutes before the block ends.
      if (draft.job.completedAt !== undefined) draft.job.completedAt = clock.iso(clock.at(last.day, last.end) - (2 + ((index * 7) % 13)) * MINUTE);
    }
  });
  numberJobs(ctx, jobs);

  // A technician takes the odd weekday off — on a day no job needs them.
  for (const tech of techs) {
    for (let day = -WINDOW_DAYS; day <= WINDOW_DAYS; day += 1) {
      const weekday = clock.weekday(day);
      const takesOff = rng.chance(0.04);
      if (takesOff && day !== 0 && weekday !== 0 && weekday !== 6 && dayOf(tech.id, day).length === 0) markOff(tech.id, day);
    }
  }

  /* ── 2. sales visits ── */

  let heroTurn = true;
  const visitors = (lead: LeadDraft): string[] => {
    const trade = lead.trade;
    const owner = team.byId.get(lead.lead.ownerId);
    const sales = team.sales.filter((s) => s.skills.includes(trade.id));
    const seniors = team.techs.filter((t) => t !== hero && t.skills.includes(trade.id) && (team.rank.get(t.id) ?? 9) === 0);
    const heroCan = hero.skills.includes(trade.id) || techs.length === 1;
    const pool = [
      ...(heroCan && heroTurn ? [hero] : []),
      ...(owner && (owner.role === "sales" || owner.role === "owner") ? [owner] : []),
      ...sales,
      ...(heroCan ? [hero] : []),
      ...seniors,
      team.owner,
    ];
    heroTurn = !heroTurn;
    return [...new Set(pool.map((m) => m.id))];
  };

  const visits = leads
    .filter((draft): draft is LeadDraft & { visit: NonNullable<LeadDraft["visit"]> } => draft.visit !== undefined && inWindow(draft.visit.day))
    .sort((a, b) => Math.abs(a.visit.day) - Math.abs(b.visit.day) || a.visit.day - b.visit.day);

  const visitBookings = new Map<LeadDraft, Booking>();
  for (const draft of visits) {
    const minutes = draft.trade.profile.visitMinutes;
    const people = visitors(draft);
    // A visit that must already have happened can only slide earlier; an upcoming one only later.
    const direction = draft.visit.day < 0 ? -1 : 1;
    let day = draft.visit.day;
    for (let attempt = 0; attempt < 4 && inWindow(day); attempt += 1) {
      const from = VISIT_SLOTS[bookings.filter((b) => b.day === day && b.type === "site_visit").length % VISIT_SLOTS.length];
      let booked: Booking | undefined;
      for (const person of people) {
        const start = findStart([person], day, minutes, from);
        if (start === undefined) continue;
        booked = place({
          type: "site_visit",
          title: `${draft.trade.profile.visitNoun} — ${draft.lead.title}`,
          customer: draft.customer,
          trade: draft.trade,
          subject: draft.subject,
          assignees: [person],
          day,
          start,
          end: start + minutes,
          // Booked when the lead moved to "Site visit" (or, for older leads, a few days ahead of the visit).
          bookedMs: draft.lead.stage === "visit_scheduled" ? draft.stageMs : clock.at(day - rng.int(1, 4), rng.int(9 * 60, 16 * 60)),
          lead: draft,
        });
        break;
      }
      if (booked) {
        visitBookings.set(draft, booked);
        draft.visit.day = day;
        // What the customer said about when they can be seen is what the dispatcher booked.
        draft.lead.notes = fitLeadNoteToVisit(draft.lead.notes, { start: booked.start, end: booked.end, weekday: clock.weekday(day) });
        break;
      }
      if (day === 0) break;
      day = clock.shiftWorkdays(day, direction);
    }
  }

  // One upcoming visit is a second try: the customer was not home the first time.
  const retry = visits.find((draft) => draft.lead.stage === "visit_scheduled" && draft.visit.day >= 2 && visitBookings.has(draft));
  if (retry && visits.length >= 5) {
    const first = visitBookings.get(retry) as Booking;
    const day = clock.shiftWorkdays(0, -rng.int(2, 4));
    const start = findStart(first.assignees, day, first.end - first.start, 14 * 60);
    if (start !== undefined && clock.at(day, 0) > retry.stageMs) {
      place({ ...first, day, start, end: start + (first.end - first.start), bookedMs: retry.stageMs, forced: "no_show" });
      // The new date was agreed after the missed one.
      first.bookedMs = clock.settle(clock.at(day, start + rng.int(90, 240)), OFFICE_HOURS);
    }
  }

  /* ── 3. maintenance visits and follow-ups ── */

  interface Filler {
    type: "maintenance" | "follow_up";
    title: string;
    customer: Customer;
    trade: TradeModule;
    subject: string;
    minutes: number;
    /** Who can run this visit, best choice first. */
    people: string[];
    job?: JobDraft;
    lead?: LeadDraft;
    about?: "job" | "estimate";
    /** First day this visit makes sense on (a post-job check cannot precede the job). */
    notBefore?: number;
    /** The earliest it can have been booked: an estimate review is set up once the estimate is out. */
    bookableFrom?: number;
  }

  // Customers with a crew at their house are not also booked for a tune-up.
  const busyCustomers = new Set(jobs.filter((d) => d.job.status === "in_progress" || d.job.status === "scheduled" || d.job.status === "on_hold").map((d) => d.customer));
  const maintenanceTrades = trades.filter((t) => t.maintenance !== undefined);
  const season = ctx.coldSeason ? "heating" : "cooling";
  const members = new Set(customers.members);
  const prospects = new Set(leads.map((d) => d.customer));
  // Plan members come first; after them, past customers who book a one-off visit.
  const oneOffs = customers.list.filter((customer) => !members.has(customer) && !prospects.has(customer) && customer.type === "residential");
  const maintenance: Filler[] = [...rng.shuffle(customers.members), ...rng.shuffle(oneOffs)]
    .filter((customer) => !busyCustomers.has(customer))
    .flatMap((customer, index): Filler[] => {
      const trade = maintenanceTrades[index % Math.max(1, maintenanceTrades.length)];
      const plan = trade?.maintenance;
      if (!trade || !plan) return [];
      // Heating work in the cold months, cooling in the warm ones; plan visits only for people on the plan.
      const offered = plan.titles.filter(
        (title) => (ctx.coldSeason ? !/\bac\b|cooling/i.test(title) : !/furnace|heating/i.test(title)) && (members.has(customer) || !/club|plan\b|member/i.test(title)),
      );
      if (offered.length === 0) return [];
      const title = rng.pick(offered);
      return [{ type: "maintenance", title, customer, trade, subject: `${title} ${season}`, minutes: rng.pick([60, 60, 90]), people: skilled(trade).map((t) => t.id) }];
    });

  const followUps: Filler[] = [];
  for (const draft of jobs) {
    if (draft.job.status !== "completed" && draft.job.status !== "invoiced") continue;
    const finishedDay = draft.workdays[draft.workdays.length - 1];
    // Soon after a job it is a walkthrough or an inspection; weeks later it is a warranty visit or a check-in.
    const late = finishedDay < -14;
    const suited = draft.trade.profile.followUps.filter((line) => !line.fits || fitsSubject(line, draft.subject)).map((line) => line.value);
    const fitting = suited.filter((title) => late === /warranty|check-in|touch-up|post-storm/i.test(title));
    const titles = fitting.length > 0 ? fitting : suited.length > 0 ? suited : ["Follow-up visit"];
    followUps.push({
      type: "follow_up",
      title: `${titles[followUps.length % titles.length]} — ${draft.job.title}`,
      customer: draft.customer,
      trade: draft.trade,
      subject: draft.subject,
      minutes: 60,
      // The crew lead who did the work, then anyone in the trade, then the people who sold it.
      people: [...new Set([draft.job.leadTechId, ...skilled(draft.trade).map((t) => t.id), ...team.sales.filter((s) => s.skills.includes(draft.trade.id)).map((s) => s.id), team.owner.id])],
      job: draft,
      about: "job",
      notBefore: finishedDay + 1,
    });
  }
  for (const draft of leads) {
    const sentAt = draft.estimate?.sentAt;
    if ((draft.lead.stage !== "estimate_sent" && draft.lead.stage !== "negotiation") || draft.lead.value < 6000 || !sentAt || !rng.chance(0.4)) continue;
    const sentDay = clock.dayOf(Date.parse(sentAt));
    followUps.push({
      type: "follow_up",
      title: `Estimate review — ${draft.lead.title}`,
      customer: draft.customer,
      trade: draft.trade,
      subject: draft.subject,
      minutes: 60,
      // The person who wrote the estimate walks the customer through it.
      people: [...new Set([draft.lead.ownerId, team.owner.id])],
      lead: draft,
      about: "estimate",
      // The day after it was sent. An estimate sent in the last day counts as sent today, whichever side of midnight that was.
      notBefore: sentDay >= -1 ? 1 : sentDay + 1,
      bookableFrom: Date.parse(sentAt) + 30 * MINUTE,
    });
  }
  const followUpQueue = rng.shuffle(followUps);

  const fillerUsed = new Set<Filler>();
  /** Unused visits that can sit on `day`, the wanted kind first. Today, whose shape matters most, may use any of them. */
  const fillersFor = (day: number, wantMaintenance: boolean): Filler[] => {
    const fits = (f: Filler): boolean => !fillerUsed.has(f) && (f.notBefore === undefined || day >= f.notBefore);
    const first = (wantMaintenance ? maintenance : followUpQueue).filter(fits);
    const second = (wantMaintenance ? followUpQueue : maintenance).filter(fits);
    return day === 0 ? [...first, ...second] : [...first.slice(0, 4), ...second.slice(0, 4)];
  };

  /**
   * Put one more maintenance visit or follow-up on `day`.
   * @param options.at     a fixed start time; otherwise the person's next sensible slot
   * @param options.prefer people to try first (they still need the skill for the visit)
   */
  const bookFiller = (day: number, options: { at?: number; minutes?: number; prefer?: string[] } = {}): Booking | undefined => {
    const wantMaintenance = maintenance.length > 0 && (followUpQueue.length === 0 || rng.chance(0.62));
    for (const filler of fillersFor(day, wantMaintenance)) {
      const minutes = options.minutes ?? filler.minutes;
      const able = filler.people.filter((id) => works(id, day));
      const preferred = (options.prefer ?? []).filter((id) => able.includes(id));
      // After the preferred people, whoever has the lightest day.
      const order = [...preferred, ...able.filter((id) => !preferred.includes(id)).sort((a, b) => countFor(a, day) - countFor(b, day))];
      for (const person of order) {
        const start =
          options.at !== undefined
            ? free(person, day, options.at, options.at + minutes) ? options.at : undefined
            : findStart([person], day, minutes, FILLER_SLOTS[(countFor(person, day) + countOn(day)) % FILLER_SLOTS.length]);
        if (start === undefined) continue;
        fillerUsed.add(filler);
        // Booked some days before the visit, and at least two days ago: like every other date in the history
        // it is a fixed one, so a reload never finds a pile of visits "booked a minute ago".
        const bookedDay = clock.shiftWorkdays(Math.min(day - rng.int(2, 9), -2 - rng.int(0, 5)), 0);
        const bookedMs = clock.at(bookedDay, rng.int(9 * 60, 16 * 60));
        return place({
          type: filler.type,
          title: filler.title,
          customer: filler.customer,
          trade: filler.trade,
          subject: filler.subject,
          assignees: [person],
          day,
          start,
          end: start + minutes,
          bookedMs: filler.bookableFrom === undefined ? bookedMs : Math.min(clock.nowMs - MINUTE, Math.max(bookedMs, filler.bookableFrom)),
          job: filler.job,
          lead: filler.lead,
          about: filler.about,
        });
      }
    }
    return undefined;
  };

  /* ── today first: a full day with someone on site at every hour ── */

  const target = ctx.volumes.today;
  const covered = (minute: number): boolean => bookings.some((b) => b.day === 0 && b.start <= minute && minute < b.end);
  // Someone is still on site at closing time…
  if (!bookings.some((b) => b.day === 0 && b.end >= CLOSE - 30)) {
    if (!bookFiller(0, { at: CLOSE - 60, minutes: 60, prefer: [hero.id] })) bookFiller(0, { at: CLOSE - 90, minutes: 90 });
  }
  // …someone heads out late in the afternoon, so until four there is always a visit still ahead…
  if (!bookings.some((b) => b.day === 0 && b.start >= 16 * 60)) {
    if (!bookFiller(0, { at: 16 * 60, minutes: 60 })) bookFiller(0, { at: 16 * 60 + 30, minutes: 60 });
  }
  // …and someone starts the day early.
  if (!bookings.some((b) => b.day === 0 && b.start <= OPEN + 30)) bookFiller(0, { at: OPEN + 30, minutes: 60 });
  // Something short first thing, so by mid-morning the day already has a completed visit.
  if (!bookings.some((b) => b.day === 0 && b.end <= 10 * 60 + 30)) {
    if (!bookFiller(0, { at: 8 * 60, prefer: [hero.id] })) bookFiller(0, { at: 8 * 60 + 30, prefer: [hero.id] });
  }
  // The field app's technician has a proper day of their own.
  for (let i = countFor(hero.id, 0); i < Math.min(4, Math.ceil(target / 2)); i += 1) {
    if (!bookFiller(0, { prefer: [hero.id] })) break;
  }
  for (let minute = OPEN + 30; minute < CLOSE - 30; minute += 30) {
    if (!covered(minute)) bookFiller(0, { at: minute });
  }
  for (let guard = 0; countOn(0) < target && guard < target * 2; guard += 1) {
    if (!bookFiller(0)) break;
  }

  /* ── the other days, nearest first, thinning out with distance ── */

  const dayTarget = (day: number): number => {
    const weekday = clock.weekday(day);
    if (weekday === 0 || (day !== 0 && clock.isHoliday(day))) return 0;
    const distance = Math.abs(day);
    const share = day < 0 ? (distance <= 1 ? 0.9 : distance <= 3 ? 0.8 : distance <= 7 ? 0.7 : 0.6) : distance <= 1 ? 0.9 : distance <= 3 ? 0.75 : distance <= 7 ? 0.6 : distance <= 10 ? 0.45 : 0.35;
    return Math.round(target * share * (weekday === 6 ? 0.3 : 1));
  };
  // Two passes, nearest days first each time: every day gets half its load before any day is topped up,
  // so the visits there are to hand out are not all spent on this week.
  for (const share of [0.5, 1]) {
    for (let distance = 1; distance <= WINDOW_DAYS; distance += 1) {
      for (const day of [-distance, distance]) {
        const wanted = Math.round(dayTarget(day) * share);
        for (let guard = 0; countOn(day) < wanted && guard < wanted * 2; guard += 1) {
          if (!bookFiller(day)) break;
        }
      }
    }
  }

  /* ── statuses, outcomes, records ── */

  bookings.sort((a, b) => a.day - b.day || a.start - b.start || a.end - b.end);
  const now = clock.nowMinutes;
  let enRoute = 0;
  const memberStatus = new Map<string, MemberStatus>();
  const appointments: Appointment[] = [];

  bookings.forEach((booking, index) => {
    const { trade, customer, lead, job } = booking;
    const startMs = clock.at(booking.day, booking.start);
    const endMs = clock.at(booking.day, booking.end);
    const isLeadVisit = booking.type === "site_visit";
    // Each appointment draws from its own stream, and draws the same things whatever its status turns out to be:
    // as the day goes on statuses change, but nothing else about the calendar does.
    const own = ctx.rng(`schedule/appointment/${index}`);
    const roll = own.next();
    const timing = { left: own.int(15, 35), started: own.int(0, 6), wrapped: own.int(0, 10), confirmed: own.int(3, 95), missed: own.int(15, 30), cancelled: own.int(3, 26) };
    const confirmsByText = own.chance(0.55);

    let status: AppointmentStatus;
    if (booking.forced) status = booking.forced;
    else if (booking.day < 0) {
      // A visit a lead's stage depends on did happen; a few other past visits fell through.
      const fell = booking.type === "job" || isLeadVisit ? 1 : roll;
      status = fell < 0.05 ? "cancelled" : fell < 0.08 ? "no_show" : "completed";
    } else if (booking.day > 0) status = roll < (booking.day <= 2 ? 0.85 : 0.55) ? "confirmed" : "scheduled";
    else if (booking.end <= now) status = "completed";
    else if (booking.start <= now) status = "in_progress";
    else if (booking.start - now <= EN_ROUTE_LEAD && enRoute < 2) {
      status = "en_route";
      enRoute += 1;
    } else status = roll < 0.85 ? "confirmed" : "scheduled";

    // Where each person is right now.
    if (booking.day === 0) {
      for (const id of booking.assignees) {
        if (status === "in_progress") memberStatus.set(id, "on_job");
        else if (status === "en_route" && memberStatus.get(id) !== "on_job") memberStatus.set(id, "en_route");
      }
    }

    /* checklist */
    const work = job && booking.jobDay !== undefined ? workOn(job, booking.jobDay, job.workdays.length) : undefined;
    const labels =
      booking.type === "job"
        ? work && work.labels.length > 0
          ? work.labels
          : ONE_VISIT_JOB_CHECKLIST
        : booking.type === "maintenance"
          ? (trade.maintenance?.checklist.filter((line) => !line.fits || fitsSubject(line, booking.subject)).map((line) => line.value) ?? FOLLOW_UP_CHECKLIST)
          : booking.type === "follow_up"
            ? booking.about === "estimate" ? ["Walk through the estimate line by line", "Answer questions about scope and timing", "Agree on the next step"] : FOLLOW_UP_CHECKLIST
            : VISIT_CHECKLIST;
    const elapsed = status === "completed" ? 1 : status === "in_progress" ? clamp((now - booking.start) / (booking.end - booking.start), 0.1, 0.9) : 0;
    const doneItems = status === "completed" ? labels.length : Math.floor(labels.length * elapsed);

    /* notes, the way a dispatcher writes them */
    // A business gets business directions; sitting down over an estimate needs the way to the door, not to the water shut-off.
    // And each kind of visit gets notes about itself: a dumpster permit is no news at a design consultation.
    const notePool = (
      customer.type === "commercial" ? BUSINESS_ACCESS_NOTES : booking.about === "estimate" ? ACCESS_NOTES : [...trade.profile.dispatchNotes, ...ACCESS_NOTES]
    ).filter((line) => fitsVisit(line.value, booking.type));
    const picked = (own.chance(booking.type === "job" ? 0.45 : 0.9) ? phrases.pick(notePool, booking.subject) : undefined) ?? "";
    // A time in the note agrees with the visit: a 5 o'clock visit is not one the manager approved "between 9 and 12".
    const notes = fitNoteToVisit(picked, { start: booking.start, end: booking.end, weekday: clock.weekday(booking.day) });

    /* outcome: written for every appointment, attached once it is completed */
    const completedAt = clock.iso(Math.min(clock.nowMs - 30_000, endMs - timing.wrapped * MINUTE));
    let report: VisitOutcome;
    if (isLeadVisit) {
      // At a business nobody is a homeowner, and nobody lives in the house during the work.
      const onSite = (pool: Pool): Pool => (customer.type === "commercial" ? pool.filter((line) => !HOME_LIFE.test(line.value)) : pool);
      report = {
        summary: phrases.pick(onSite(trade.profile.visitSummaries), booking.subject) ?? "Visit completed.",
        findings: phrases.take(onSite(trade.profile.findings), booking.subject, own.int(2, 4)),
        photosCount: own.int(6, 18),
        recommendedNextStep: phrases.pick(onSite(trade.profile.nextSteps), booking.subject) ?? "Send the estimate",
        completedAt,
      };
    } else if (booking.type === "job" && job && booking.jobDay !== undefined) {
      const days = job.workdays.length;
      const last = booking.jobDay === days - 1;
      // A job that is still open after its last planned day has a punch list left, whatever the calendar says.
      const closed = job.job.status === "completed" || job.job.status === "invoiced";
      const today = work?.stages[work.stages.length - 1];
      const nextStage = last ? undefined : workOn(job, booking.jobDay + 1, days).stages[0];
      report = {
        summary: !last
          ? `${today?.name ?? "Work"} is on track. The crew finished what was planned for today.`
          : !closed
            ? "Last planned day on site is done. A short punch list is left before the job is closed out."
            : days === 1
              ? "Work is complete and tested, and the customer has been walked through it."
              : "Final day on site. Work is complete and the customer has been walked through it.",
        findings: labels.slice(0, own.int(2, 3)).map((item) => `Done: ${item.charAt(0).toLowerCase()}${item.slice(1)}`),
        photosCount: own.int(2, 9),
        recommendedNextStep: !last
          ? `Back on site next for ${(nextStage?.name ?? "the next stage").toLowerCase()}`
          : closed
            ? "Send the final invoice"
            : "Finish the punch list and close out the job",
        completedAt,
      };
    } else {
      // The summary, the findings and the next step are written together, so a visit never contradicts itself.
      const found =
        booking.type === "maintenance"
          ? (phrases.pick(trade.maintenance?.outcomes ?? [], booking.subject) ?? ROUTINE_OUTCOME)
          : own.pick(booking.about === "estimate" ? REVIEW_OUTCOMES : FOLLOW_UP_OUTCOMES);
      report = {
        summary: found.summary,
        findings: found.findings,
        photosCount: booking.type === "maintenance" ? own.int(2, 6) : own.int(0, 4),
        recommendedNextStep: found.next,
        completedAt,
      };
    }
    const outcome = status === "completed" ? report : undefined;

    const appointment: Appointment = {
      id: `apt_${ctx.tag}_${String(index + 1).padStart(4, "0")}`,
      companyId: ctx.company.id,
      type: booking.type,
      title: booking.title,
      customerId: customer.id,
      leadId: lead?.lead.id,
      jobId: job?.job.id,
      moduleId: trade.id,
      assigneeIds: booking.assignees,
      start: clock.iso(startMs),
      end: clock.iso(endMs),
      status,
      address: customer.address,
      notes,
      checklist: labels.map((label, i) => ({ id: `chk_${i}`, label, done: i < doneItems })),
      outcome,
      bookedAt: clock.iso(booking.bookedMs),
      ghlAppointmentId: own.ghlId(),
    };
    appointments.push(appointment);

    if (isLeadVisit && lead && lead.visit && status !== "no_show") lead.visit.appointment = appointment;
    if (booking.type === "job" && job) job.appointments.push(appointment);

    /* ── history ── */
    const who = customer.name;
    const first = booking.assignees[0];
    const detail = `PUT /calendars/events/appointments/${appointment.ghlAppointmentId} · 200`;
    const href = paths.app.appointment(appointment.id);

    if (booking.type !== "job") {
      customers.touch(customer.id, booking.bookedMs);
      ctx.record({
        at: booking.bookedMs,
        sync: { direction: "push", entity: "appointment", action: "Appointment booked", summary: `${booking.title} booked for ${who}`, detail: "POST /calendars/events/appointments · 201", recordId: appointment.id },
        activity: { kind: "appointment", actorId: isLeadVisit && lead ? lead.lead.ownerId : booker().id, text: `scheduled ${booking.title} for ${who}`, href },
      });
      automations.fire("appointment_booked", booking.bookedMs + MINUTE, who);
    }
    const reminderMs = clock.settle(startMs - 24 * HOUR);
    if (startMs - 24 * HOUR <= clock.nowMs && reminderMs > booking.bookedMs && status !== "cancelled") {
      automations.fire("appointment_reminder", reminderMs, who);
      // Many customers confirm straight from the reminder text; GoHighLevel sends that back.
      if ((status === "confirmed" || status === "completed" || status === "in_progress" || status === "en_route") && confirmsByText) {
        ctx.record({
          at: clock.settle(reminderMs + timing.confirmed * MINUTE),
          sync: { direction: "pull", entity: "appointment", action: "Appointment confirmed", summary: `${who} confirmed ${booking.title}`, detail: "WEBHOOK AppointmentUpdate · 200", recordId: appointment.id },
        });
      }
    }
    if (booking.day === 0 && (status === "en_route" || status === "in_progress" || status === "completed")) {
      const leftMs = Math.min(clock.nowMs - 45_000, startMs - timing.left * MINUTE);
      ctx.record({
        at: leftMs,
        sync: { direction: "push", entity: "appointment", action: "Status updated", summary: `${booking.title} marked en route`, detail, recordId: appointment.id },
        activity: booking.type === "job" ? undefined : { kind: "appointment", actorId: first, text: `marked ${booking.title} as en route`, href },
      });
    }
    if (status === "in_progress" || (status === "completed" && booking.day === 0)) {
      ctx.record({
        at: Math.min(clock.nowMs - 40_000, startMs + timing.started * MINUTE),
        sync: { direction: "push", entity: "appointment", action: "Status updated", summary: `${booking.title} marked in progress`, detail, recordId: appointment.id },
      });
    }
    if (status === "completed" && outcome) {
      const doneMs = Date.parse(outcome.completedAt);
      customers.touch(customer.id, doneMs);
      if (isLeadVisit && lead) {
        ctx.record({
          at: doneMs,
          sync: { direction: "push", entity: "appointment", action: "Visit completed", summary: `Site visit for ${who} completed`, detail, recordId: appointment.id, key: true },
          activity: { kind: "appointment", actorId: first, text: `completed the site visit for ${who}`, href: paths.app.lead(lead.lead.id) },
          notify: booking.day >= -1
            ? { kind: "appointment", title: "Site visit completed", body: `${who} · ${outcome.recommendedNextStep}`, href: paths.app.lead(lead.lead.id) }
            : undefined,
        });
        ctx.record({
          at: doneMs + 20_000,
          sync: { direction: "push", entity: "note", action: "Note added", summary: `Visit summary saved to ${who}'s contact`, detail: "POST /contacts/:id/notes · 201", recordId: customer.id },
        });
        automations.fire("site_visit_completed", doneMs + 30_000, who);
      } else {
        ctx.record({
          at: doneMs,
          sync: { direction: "push", entity: "appointment", action: "Status updated", summary: `${booking.title} marked completed`, detail, recordId: appointment.id },
          activity: booking.type === "job" ? undefined : { kind: "appointment", actorId: first, text: `marked ${booking.title} as completed`, href },
        });
      }
    }
    if (status === "no_show" || status === "cancelled") {
      const label = status === "no_show" ? "no show" : "cancelled";
      ctx.record({
        at: status === "no_show" ? startMs + timing.missed * MINUTE : clock.settle(startMs - timing.cancelled * HOUR, OFFICE_HOURS),
        sync: { direction: "push", entity: "appointment", action: "Status updated", summary: `${booking.title} marked ${label}`, detail, recordId: appointment.id },
        activity: { kind: "appointment", actorId: status === "no_show" ? first : dispatcher.id, text: `marked ${booking.title} as ${label}`, href },
      });
    }
  });

  /* ── where everyone is right now ── */

  const open = now >= OPEN && now < CLOSE;
  for (const member of team.members) {
    const working = works(member.id, 0);
    if (!working) member.status = "off_duty";
    else if (open) member.status = memberStatus.get(member.id) ?? "available";
    // After hours the owner and whoever is on call stay reachable.
    else member.status = member === team.owner || member === techs[1 % techs.length] ? "available" : "off_duty";
  }

  return appointments;
}

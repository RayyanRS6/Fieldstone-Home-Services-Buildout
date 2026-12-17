/**
 * Jobs: the won leads on the board become jobs, and established customers
 * account for the rest — quoted projects and smaller service work. `buildJobs`
 * plans each job's days on site; once the schedule has put crews on them,
 * `finishJobs` fills in tasks, notes, photos and money.
 */
import { paths } from "@/app/paths";
import { friendlyRound } from "@/lib/calculator";
import { estimateTotals, lineCost } from "@/lib/estimate";
import { money } from "@/lib/format";
import type { Customer, Estimate, Job, JobCosts, JobNote, JobPhoto, JobStatus, JobTask, LineItemKind } from "@/types";
import type { AutomationBook } from "./automations";
import type { JobTypeRef, TradeModule } from "./catalog";
import { HOUR, MINUTE, OFFICE_HOURS } from "./clock";
import type { GenContext } from "./context";
import type { CustomerBook } from "./customers";
import type { JobDraft, JobHint, JobMix, LeadDraft } from "./drafts";
import type { EstimateBook } from "./estimates";
import { composeForJobType } from "./estimating";
import { estimateLinkArrived, ghlReach } from "./ghl";
import { builtRange } from "./homes";
import { fitsSubject, type Phrasebook, type Pool } from "./phrases";
import { clamp, type Rng } from "./rng";
import { dueDays, planTasks } from "./tasks";
import type { Team } from "./team";
import { ACCESS_NOTES, BUSINESS_ACCESS_NOTES, fitsVisit, HOME_ONLY, seasonalDemand } from "./trades";

/** Workdays ahead that scheduled jobs start on, soonest first. A repair is booked for this week; a project waits its turn. */
const SERVICE_STARTS = [1, 2, 3, 1, 4, 2, 5, 3, 6];
const PROJECT_STARTS = [2, 4, 6, 8, 3, 10, 12, 15, 18];

/** Work that is done the day it is asked for. */
const URGENT = /emergency/i;

/** Upkeep that is sold rather than worked: a plan membership is never a job of its own. */
const PLAN_SALE = /membership|club|\bplan\b/i;
/** How much likelier a tune-up or an inspection is than any one repair, among the one-visit jobs. */
const UPKEEP_DEMAND = 1.6;

/** Estimates left for the quotes that never became jobs (see addLooseEstimates): one for each status other than accepted. */
const ESTIMATE_HEADROOM = 5;

/** A crew update that leaves work for later. It cannot be the note from a job's last day. */
const UNFINISHED = /tomorrow|overnight|\btonight\b(?!'s)|in the morning|after lunch|\bnext\b|half done|goes in after/i;

/** How a lead technician signs a job off. */
const CLOSING_NOTES = [
  "Walkthrough done and the customer signed off. Work area is clean and the job is ready to invoice.",
  "Job complete. Walked the customer through everything and left the paperwork. Ready to invoice.",
  "All done here. Customer checked the work and is happy with it. Cleaned up and loaded out.",
  "Finished and tested. Showed the customer what was done and got the sign-off.",
  "Complete. Final photos are uploaded and the customer signed the completion form.",
  "Wrapped up. Customer walked it with me and had nothing for a punch list.",
];

/** Why a job cost more than planned, when the trade has no line of its own for that kind of work. */
const OVERRUN_REASONS = [
  "Ran about two hours over. Access was tighter than the photos showed and we needed a second trip for materials.",
  "More had to be replaced than the estimate allowed for once we opened it up. Customer saw photos before we went further.",
  "Labor ran over: the old work fought us coming out and the cleanup took longer than planned.",
  "First attempt did not pass our own test, so we redid the connection. Extra hours and a few more parts.",
];

const OVERRUN_CLOSING_NOTES = [
  "Job is complete. It ran over on labor and materials; details are in the issue note. Customer signed off on the walkthrough.",
  "Finished, but over budget: the issue note has what we ran into. Customer has signed off.",
  "Complete. The extra work in the issue note pushed us past the budget. Walkthrough done and signed.",
];

export interface JobInputs {
  ctx: GenContext;
  team: Team;
  customers: CustomerBook;
  estimates: EstimateBook;
  leads: LeadDraft[];
  /** Customers who have been with the company a while — they own the jobs that did not come off the board. */
  established: Customer[];
  /** Those of them with a new lead on the board: each gets a finished job first, which is what makes them "repeat". */
  returning: Customer[];
  mix: JobMix;
}

const sumCosts = (costs: JobCosts): number => costs.labor + costs.materials + costs.subcontractors + costs.other;

/**
 * Budgeted costs for a job, bucketed the way job costing reports them. Only projects call in subcontractors:
 * a repair or a tune-up is the company's own technician's work from start to finish.
 */
function budgetFor(trade: TradeModule, ref: JobTypeRef, estimate: Estimate | undefined, revenue: number, rng: Rng): JobCosts {
  const mix = trade.profile.costMix;
  const subShare = ref.kind === "project" ? trade.profile.subShare : 0;
  const split = (total: number): JobCosts => {
    const labor = Math.round(total * (mix.labor + (subShare > 0 ? 0 : mix.subcontractors)));
    const materials = Math.round(total * mix.materials);
    const subcontractors = subShare > 0 ? Math.round(total * mix.subcontractors) : 0;
    return { labor, materials, subcontractors, other: Math.max(0, Math.round(total) - labor - materials - subcontractors) };
  };
  if (!estimate) return split(revenue * (1 - rng.float(trade.profile.margin[0], trade.profile.margin[1])));
  // A customer-built estimate has no labor / material split to read, so its cost is spread the way the trade usually runs.
  if (estimate.origin === "calculator") return split(estimateTotals(estimate).cost);
  const cost = (kinds: LineItemKind[]): number =>
    Math.round(estimate.lineItems.filter((line) => !line.optional && kinds.includes(line.kind)).reduce((sum, line) => sum + lineCost(line), 0));
  const labor = cost(["labor"]);
  const subcontractors = Math.round(labor * subShare);
  return { labor: labor - subcontractors, materials: cost(["material", "equipment"]), subcontractors, other: cost(["permit", "other"]) };
}

/** Plan every job: who it is for, what it is, and which days the crew is on site. */
export function buildJobs({ ctx, team, customers, estimates, leads, established, returning, mix }: JobInputs): JobDraft[] {
  const { clock, trades, metro } = ctx;
  const rng = ctx.rng("jobs");
  const reach = ghlReach(ctx.company, clock.nowMs);
  if (trades.length === 0 || ctx.volumes.jobs === 0) return [];

  const drafts: JobDraft[] = [];
  const refUses = new Map<JobTypeRef, number>();
  const serviceStarts = [...SERVICE_STARTS];
  const projectStarts = [...PROJECT_STARTS];
  // Taken from the end: returning customers first, then the rest in random order.
  const fresh = [...rng.shuffle(established.filter((customer) => !returning.includes(customer))), ...returning];
  const served: Customer[] = [];

  const nextWorkday = (day: number): number => {
    let d = day;
    while (!clock.isWorkday(d)) d += 1;
    return d;
  };
  /** `count` consecutive workdays starting at `start`. */
  const run = (start: number, count: number): number[] => {
    const days = [nextWorkday(start)];
    while (days.length < count) days.push(clock.shiftWorkdays(days[days.length - 1], 1));
    return days;
  };
  const workdaysBetween = (from: number, to: number): number => {
    let count = 0;
    for (let d = from; d <= to; d += 1) if (clock.isWorkday(d)) count += 1;
    return count;
  };

  /**
   * The job types a job of a trade in `slot` can be, and those of them that are not on the board yet. One-visit work
   * includes the tune-ups and inspections people book on their own; a plan membership is sold, not worked.
   */
  const optionsFor = (trade: TradeModule, kind: "project" | "service", slot: JobHint): { sized: JobTypeRef[]; other: JobTypeRef[] } => {
    const ofKind = trade.jobTypes.filter((ref) => ref.kind === kind || (kind === "service" && ref.kind === "maintenance" && !PLAN_SALE.test(ref.type.name)));
    // Work that is running or paused across days is work that takes more than one.
    const long = ofKind.filter((ref) => ref.type.typicalHours > 8);
    const sized = (slot === "in_progress" || slot === "on_hold") && long.length > 0 ? long : ofKind.length > 0 ? ofKind : trade.jobTypes;
    // The jobs still on the board are different kinds of work, as long as there is other work to choose from —
    // and an emergency is never something booked for next week.
    const onBoard = new Set(drafts.filter((d) => d.job.status !== "completed" && d.job.status !== "invoiced").map((d) => d.ref));
    return { sized, other: sized.filter((candidate) => !onBoard.has(candidate) && !(slot === "scheduled" && URGENT.test(candidate.type.name))) };
  };

  /** @param day roughly when the work happens: furnaces are what fail in the winter, ACs in the summer (`seasonalDemand`) */
  const chooseRef = (trade: TradeModule, kind: "project" | "service", slot: JobHint, day: number): JobTypeRef => {
    const { sized, other } = optionsFor(trade, kind, slot);
    const pool = slot !== "done" && other.length > 0 ? other : sized;
    const month = new Date(clock.at(day, 12 * 60)).getMonth();
    const ref = rng.weighted(pool, (candidate) => {
      const templated = kind === "project" && candidate.template ? 1.5 : 1;
      // Tune-ups and inspections are the commonest one-visit work there is.
      const upkeep = candidate.kind === "maintenance" ? UPKEEP_DEMAND : 1;
      const season = seasonalDemand(trade.profile, candidate.title, month, metro.climate);
      return (templated * upkeep * candidate.demand * season) / (1 + 1.6 * (refUses.get(candidate) ?? 0));
    });
    refUses.set(ref, (refUses.get(ref) ?? 0) + 1);
    return ref;
  };

  /** Technicians of a trade who are not already leading a running job in it: a job in progress needs someone to lead it today. */
  const freeLeads = (trade: TradeModule): number => {
    const skilled = team.techs.filter((tech) => tech.skills.includes(trade.id)).length;
    return Math.max(1, skilled) - drafts.filter((d) => d.trade === trade && d.job.status === "in_progress").length;
  };

  /** Jobs still to be made in each state. */
  const open: Record<JobHint, number> = { in_progress: mix.inProgress, scheduled: mix.scheduled, on_hold: mix.onHold, done: mix.done };
  /** How many days ago each directly booked finished job ended; dealt out once the won leads have their jobs. */
  let finishedAgo: number[] = [];
  /** On-site days already planned for each customer. */
  const visited = new Map<Customer, number[]>();
  /** Days between `day` and the customer's nearest other work. */
  const gap = (customer: Customer, day: number): number =>
    (visited.get(customer) ?? []).reduce((nearest, other) => Math.min(nearest, Math.abs(other - day)), Number.POSITIVE_INFINITY);
  /** The years each customer's house can have been built in, from their leads and the jobs planned for them so far. */
  const year = new Date(clock.nowMs).getFullYear();
  const yearsOf = new Map<string, readonly [number, number]>();
  const yearsFor = (text: string): readonly [number, number] => {
    const known = yearsOf.get(text);
    if (known) return known;
    const range = builtRange(text, year);
    yearsOf.set(text, range);
    return range;
  };
  const houses = new Map<Customer, readonly [number, number]>();
  const record = (customer: Customer, text: string): void => {
    const [from, to] = houses.get(customer) ?? [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
    const [min, max] = yearsFor(text);
    houses.set(customer, [Math.max(from, min), Math.min(to, max)]);
  };
  for (const draft of leads) record(draft.customer, `${draft.subject}. ${draft.lead.notes}`);
  /**
   * Whether the customer could be having this kind of work done: a business does not get its basement finished, and
   * a 1920s house with knob-and-tube wiring has no 1970s aluminum wiring to remediate.
   */
  const suits = (customer: Customer, ref: JobTypeRef): boolean => {
    if (customer.type !== "residential" && HOME_ONLY.test(ref.title)) return false;
    const house = houses.get(customer);
    const [min, max] = yearsFor(ref.title);
    return house === undefined || Math.max(house[0], min) <= Math.min(house[1], max);
  };
  /** Someone who has had work done and is not having any within three weeks of `day`: people come back, but not the same week. */
  const comesBack = (day: number, ref: JobTypeRef): Customer | undefined =>
    rng.shuffle(served).find((customer) => gap(customer, day) >= 21 && suits(customer, ref));
  /** When everyone has had work recently: whoever's other work is furthest away — among those the work suits, if any. */
  const leastRecent = (day: number, ref: JobTypeRef): Customer | undefined => {
    const suited = served.filter((customer) => suits(customer, ref));
    return (suited.length > 0 ? suited : served).reduce<Customer | undefined>(
      (best, customer) => (best === undefined || gap(customer, day) > gap(best, day) ? customer : best),
      undefined,
    );
  };
  /** The next customer in line for a first job. Returning customers are at the end of the line and so go first. */
  const nextInLine = (ref: JobTypeRef): Customer | undefined => {
    for (let i = fresh.length - 1; i >= 0; i -= 1) {
      if (suits(fresh[i], ref)) return fresh.splice(i, 1)[0];
    }
    return fresh.pop();
  };
  /** The next customer without any work yet. Returning customers are left for their own turn, which dates their first job well back. */
  const firstTimer = (ref: JobTypeRef): Customer | undefined => {
    for (let i = fresh.length - 1; i >= 0; i -= 1) {
      if (!returning.includes(fresh[i]) && suits(fresh[i], ref)) return fresh.splice(i, 1)[0];
    }
    return undefined;
  };

  const make = (slot: JobHint, lead?: LeadDraft): void => {
    // Work that spans days is a project; one-visit service calls are either still ahead or already done.
    const multiDay = slot === "in_progress" || slot === "on_hold";
    // A quoted project adds an estimate, and the estimate list has a size to keep to. Once it is nearly full —
    // counting the running jobs still to come, which are always quoted, and room for one quote in every status
    // the list may still lack — the rest is service work.
    const room = estimates.list.length + open.in_progress + open.on_hold + ESTIMATE_HEADROOM < ctx.volumes.estimates;
    // A running job goes to a trade with someone free to lead it, and a long one to a trade with a kind of long work not
    // already under way. Without room for another quote, one-visit work goes to a trade that has some: a bathroom
    // studio's every job is a quoted project.
    const trade =
      lead?.trade ??
      rng.weighted(
        trades,
        (t) =>
          t.weight *
          (slot === "in_progress" ? Math.max(0.02, freeLeads(t)) : 1) *
          (multiDay && optionsFor(t, "project", slot).other.length === 0 ? 0.02 : 1) *
          (!multiDay && !room && !t.jobTypes.some((ref) => ref.kind !== "project") ? 0.02 : 1),
      );
    const likesProject = rng.chance(slot === "scheduled" ? 0.4 : 0.22);
    const wantsProject = multiDay || (likesProject && room);
    // About when the work happens, for its season: a finished job takes the next date from the spread below.
    const around = slot === "done" ? -(finishedAgo[0] ?? 30) : slot === "scheduled" ? 5 : 0;
    const ref = lead?.ref ?? chooseRef(trade, wantsProject ? "project" : "service", slot, around);
    const decidedDay = lead ? clock.dayOf(lead.stageMs) : undefined;
    // Who the job is for is settled before its dates when it is a first job: a returning customer's earlier job has to be well in the past.
    const reuse = !lead && served.length > 0 && (fresh.length === 0 || rng.chance(0.18));
    const first = lead?.customer ?? (reuse ? undefined : nextInLine(ref));
    const isReturning = first !== undefined && !lead && returning.includes(first);

    /* ── days on site ── */
    const hours = ref.type.typicalHours * rng.float(0.9, 1.15);
    let days = clamp(Math.ceil(hours / 8), 1, 22);
    let doneDays = 0;
    let workdays: number[];
    if (slot === "in_progress") {
      days = Math.max(2, days);
      // Started after the deal was won, and recently enough to still be going.
      const room = decidedDay === undefined ? 9 : Math.max(1, workdaysBetween(decidedDay + 2, -1));
      doneDays = rng.int(1, Math.max(1, Math.min(days - 1, room, 9)));
      workdays = run(clock.shiftWorkdays(0, -doneDays), days);
    } else if (slot === "scheduled") {
      const spread = rng.int(3, 12);
      const ahead = (ref.kind === "project" ? projectStarts : serviceStarts).shift() ?? spread;
      workdays = run(clock.shiftWorkdays(0, ahead), days);
    } else if (slot === "on_hold") {
      days = Math.max(2, days);
      doneDays = rng.int(1, Math.min(3, days - 1));
      let start = clock.shiftWorkdays(0, -(doneDays + rng.int(2, 8)));
      if (decidedDay !== undefined && start <= decidedDay + 1) start = nextWorkday(decidedDay + 2);
      workdays = run(start, days);
      doneDays = Math.min(doneDays, Math.max(1, workdays.filter((d) => d < 0).length));
    } else if (decidedDay !== undefined) {
      // Booked a few days out, except for emergencies: those are done the next morning.
      const wait = rng.int(3, 9);
      const start = nextWorkday(decidedDay + (URGENT.test(ref.type.name) ? 1 : wait));
      days = Math.max(1, Math.min(days, workdaysBetween(start, -1)));
      workdays = run(Math.min(start, clock.shiftWorkdays(0, -days)), days);
      doneDays = days;
    } else {
      const ago = isReturning ? rng.int(58, 100) : (finishedAgo.shift() ?? rng.int(1, 100));
      workdays = run(clock.shiftWorkdays(clock.shiftWorkdays(-ago, 0), -(days - 1)), days);
      doneDays = days;
    }
    const perDay = clamp(Math.round((hours / days) * 2) / 2, 1.5, 8);
    const dayHours = workdays.map(() => perDay);
    const startDay = workdays[0];
    const lastDay = workdays[workdays.length - 1];

    /* ── who and what for ── */
    const customer =
      first ??
      (reuse ? comesBack(startDay, ref) : undefined) ??
      firstTimer(ref) ??
      leastRecent(startDay, ref) ??
      customers.create({ createdMs: clock.at(startDay - rng.int(20, 400), rng.int(9 * 60, 16 * 60)), source: "referral", trade });
    if (!lead && !served.includes(customer)) served.push(customer);
    visited.set(customer, [...(visited.get(customer) ?? []), ...workdays]);
    if (!lead) record(customer, ref.title);

    let estimate = lead?.estimate;
    // Booked a while before the work starts, on a working day, and always at least two days ago:
    // a project's accepted estimate is dated from this, and nothing fixed is dated yesterday (see leads.ts).
    const bookedDay = clock.shiftWorkdays(Math.min(startDay - (ref.kind === "project" ? rng.int(3, 12) : rng.int(1, 4)), -2 - rng.int(0, 4)), 0);
    const createdMs = lead ? lead.stageMs : clock.at(bookedDay, rng.int(8 * 60 + 30, 17 * 60));
    if (!lead && ref.kind === "project") {
      // An established customer's project: quoted and accepted without a card on the board.
      const seller = rng.weighted(team.sellers, (s) => s.weight).member;
      const decidedMs = createdMs;
      const sentDay = clock.shiftWorkdays(bookedDay - rng.int(1, 8), 0);
      const sentMinutes = rng.int(9 * 60, 16 * 60 + 30);
      const sentMs = clock.at(sentDay, sentMinutes);
      // Opened from the GoHighLevel link — or, when it never arrived, signed in person on the day the job was booked.
      const opened = estimateLinkArrived(reach, sentMs);
      estimate = estimates.create({
        composed: composeForJobType(trade, ref, metro.taxRate, rng),
        origin: "manual",
        status: "accepted",
        customer,
        trade,
        createdById: seller.id,
        createdMs: clock.at(sentDay, sentMinutes - rng.int(15, 110)),
        sentMs,
        viewedMs: opened ? Math.min(sentMs + rng.int(20, 1400) * MINUTE, decidedMs - 10 * MINUTE) : undefined,
        decidedMs,
      });
    }

    const totals = estimate ? estimateTotals(estimate) : undefined;
    const revenue = totals
      ? Math.round(totals.subtotal - totals.discount)
      : clamp(friendlyRound(ref.type.priceFrom + (ref.type.priceTo - ref.type.priceFrom) * rng.float(0.15, 0.85)), ref.type.priceFrom, ref.type.priceTo);

    const completedMs = slot === "done" ? clock.at(lastDay, Math.min(8 * 60 + perDay * 60 + rng.int(0, 40), 17 * 60 + 30)) : undefined;
    const completedAgo = completedMs === undefined ? 0 : -clock.dayOf(completedMs);
    const status: JobStatus =
      slot === "done" ? (completedAgo > 9 && rng.chance(0.58) ? "invoiced" : "completed") : slot;

    // Quoted work runs on a 50% deposit; small service work is paid when it is done.
    const deposit = estimate !== undefined && revenue >= 1000 ? Math.round(revenue * 0.5) : 0;
    let invoiced = deposit;
    let paid = deposit;
    if (status === "scheduled" && startDay > 10 && rng.chance(0.3)) paid = 0;
    if (status === "in_progress" && days >= 8 && doneDays / days > 0.5 && deposit > 0) invoiced = Math.round(revenue * 0.75);
    if (status === "invoiced") {
      invoiced = revenue;
      paid = rng.chance(0.72) ? revenue : deposit;
    }

    // A customer-built quote keeps the flow's name ("Remodel my bathroom"); the job the crew does is the work itself.
    const title = lead?.lead.source === "calculator" ? ref.title : (lead?.lead.title ?? estimate?.title ?? ref.title);
    // A permit is pulled when the estimate carries one; a customer-built estimate prices the work the trade permits anyway.
    const permit = estimate
      ? estimate.lineItems.some((line) => !line.optional && (line.kind === "permit" || /permit/i.test(line.name))) ||
        (estimate.origin === "calculator" && trade.profile.permitted.test(ref.title))
      : trade.profile.permitted.test(ref.title);
    const job: Job = {
      id: "",
      companyId: ctx.company.id,
      number: "",
      title,
      customerId: customer.id,
      leadId: lead?.lead.id,
      moduleId: trade.id,
      serviceCategory: lead?.lead.serviceCategory ?? ref.category.name,
      status,
      priority: lead?.lead.priority ?? rng.weighted(["medium", "high", "low"] as const, (_, i) => [7, 1.5, 1.5][i]),
      stageIndex: 0,
      progress: 0,
      leadTechId: "",
      crewIds: [],
      scheduledStart: clock.iso(clock.at(startDay, 8 * 60)),
      scheduledEnd: clock.iso(clock.at(lastDay, 8 * 60 + perDay * 60)),
      completedAt: completedMs === undefined ? undefined : clock.iso(completedMs),
      address: customer.address,
      revenue,
      invoiced,
      paid,
      budget: budgetFor(trade, ref, estimate, revenue, rng),
      costs: { labor: 0, materials: 0, subcontractors: 0, other: 0 },
      tasks: [],
      notes: [],
      photos: [],
      ghlOpportunityId: lead?.lead.ghlOpportunityId ?? rng.ghlId(),
    };
    drafts.push({
      job,
      trade,
      ref,
      subject: lead?.subject ?? ref.title,
      customer,
      estimate,
      lead,
      plan: planTasks(trade, ref, permit),
      workdays,
      dayHours,
      dayStarts: workdays.map(() => 8 * 60),
      doneDays,
      createdMs,
      appointments: [],
    });
  };

  /* ── won leads first, then fill the remaining slots ── */
  for (const lead of leads) {
    if (lead.lead.stage !== "won") continue;
    const hint = lead.jobHint ?? "done";
    open[hint] = Math.max(0, open[hint] - 1);
    make(hint, lead);
  }
  // The other finished work goes back a hundred days: more of it in the recent weeks, and spread out so no month sits empty.
  // Returning customers' first jobs are dated two to three months back on their own, so they take no share of the spread.
  const spread = Math.max(1, open.done - returning.length);
  finishedAgo = rng.shuffle(Array.from({ length: spread }, (_, i) => 1 + Math.floor(99 * ((i + rng.next()) / spread) ** 1.4)));
  // Finished jobs first, so returning customers get their history before anyone gets current work.
  for (const slot of ["done", "in_progress", "on_hold", "scheduled"] as const) {
    while (open[slot] > 0) {
      open[slot] -= 1;
      make(slot);
    }
  }

  // In the order the work is planned to start; the schedule numbers them once every start is settled.
  return drafts.sort((a, b) => a.job.scheduledStart.localeCompare(b.job.scheduledStart));
}

/**
 * Number the jobs JOB-2001… in the order the work starts. The schedule calls this once crews are
 * placed, because that is when each job's start is final — and before anything refers to a job by id.
 */
export function numberJobs(ctx: GenContext, drafts: JobDraft[]): void {
  const byStart = [...drafts].sort((a, b) => a.job.scheduledStart.localeCompare(b.job.scheduledStart));
  byStart.forEach((draft, index) => {
    const n = 2001 + index;
    draft.job.number = `JOB-${n}`;
    draft.job.id = `job_${ctx.tag}_${n}`;
  });
}

/* ── After the schedule ────────────────────────────────────────────────── */

export interface FinishJobInputs {
  ctx: GenContext;
  drafts: JobDraft[];
  team: Team;
  customers: CustomerBook;
  phrases: Phrasebook;
  automations: AutomationBook;
}

/** Fill in everything that needed a crew: tasks, notes, photos, actual costs, and the job's recent history. */
export function finishJobs({ ctx, drafts, team, customers, phrases, automations }: FinishJobInputs): Job[] {
  const { clock } = ctx;
  const office = team.dispatchers[0] ?? team.office[0] ?? team.owner;
  // Invoices go out from the office manager's desk; without one, from the dispatcher's (or the owner's).
  const billing = team.office.find((member) => member.role === "admin" && member.title === "Office Manager") ?? office;
  // The updates of each trade that can stand as the last word on a day's work.
  const finalDayPools = new Map<TradeModule, Pool>();
  const sameDayUpdates = (trade: TradeModule): Pool => {
    const pool = finalDayPools.get(trade) ?? trade.profile.jobUpdates.filter((line) => !UNFINISHED.test(line.value));
    finalDayPools.set(trade, pool);
    return pool;
  };
  // Dealt round-robin, so the same sign-off does not sit on two jobs in a row.
  const wording = ctx.rng("jobs/wording");
  const closing = wording.deck(CLOSING_NOTES);
  const overrunClosing = wording.deck(OVERRUN_CLOSING_NOTES);
  const overrunReason = wording.deck(OVERRUN_REASONS);
  // A couple of finished jobs ran over budget; the rest came in at or under it.
  const finished = drafts.filter((d) => d.job.status === "completed" || d.job.status === "invoiced");
  const overruns = new Set(ctx.rng("jobs/overruns").sample(finished, finished.length >= 12 ? 3 : finished.length >= 4 ? 2 : finished.length >= 2 ? 1 : 0));

  for (const draft of drafts) {
    const { job, trade, customer, estimate, lead } = draft;
    // One stream per job: what is written about one job never depends on another.
    const rng = ctx.rng(`jobs/finish/${job.id}`);
    if (estimate) job.estimateId = estimate.id;
    if (lead) job.leadId = lead.lead.id;

    const crew = job.crewIds.length > 0 ? job.crewIds : [job.leadTechId || team.owner.id];
    const leadTech = job.leadTechId || team.owner.id;
    const days = draft.workdays.length;
    const worked = draft.workdays.slice(0, draft.doneDays);
    const done = job.status === "completed" || job.status === "invoiced";
    const active = job.status === "in_progress" || job.status === "on_hold";
    const share = done ? 1 : active ? clamp((draft.doneDays + (job.status === "in_progress" ? 0.4 : 0)) / days, 0.08, 0.92) : 0;
    /** A moment during on-site day `i` (0-based), `at` of the way through it. Only used for days already worked. */
    const during = (i: number, at: number): number => {
      const day = clamp(i, 0, days - 1);
      return clock.at(draft.workdays[day], draft.dayStarts[day] + Math.round(draft.dayHours[0] * 60 * at));
    };

    /* ── tasks, progress, stage ── */
    // The job's own tasks (tasks.ts). Each on-site task is due on the day the schedule works its stage, and is ticked
    // off by the end of that day; everything before the crew (assessment, permits, ordering) is done once work starts.
    const { plan } = draft;
    const due = dueDays(plan, days);
    const daysDone = done ? days : active ? draft.doneDays : 0;
    const isDone = (index: number): boolean => done || (active && (plan[index].upFront || due[index] < daysDone));
    const upFront = plan.filter((task) => task.upFront).length;
    const firstStartMs = during(0, 0);
    const planner = estimate?.createdById ?? office.id;
    job.tasks = plan.map((task, index): JobTask => {
      const finished = isDone(index);
      const ticker = rng.chance(0.7) ? leadTech : rng.pick(crew);
      let doneMs: number;
      if (task.upFront) {
        // Spread over the lead-up, between booking the job and the crew's first morning.
        doneMs = clock.settle(draft.createdMs + ((index + 1) / (upFront + 1)) * Math.max(0, firstStartMs - draft.createdMs), OFFICE_HOURS);
      } else {
        // Ticked off in order through the day the task is due.
        const sameDay = plan.filter((_, other) => !plan[other].upFront && due[other] === due[index]);
        const position = plan.slice(0, index).filter((_, other) => !plan[other].upFront && due[other] === due[index]).length;
        doneMs = during(due[index], 0.12 + (0.8 * (position + 1)) / (sameDay.length + 1));
      }
      return {
        id: `${job.id}_t${index + 1}`,
        label: task.label,
        stageId: task.stageId,
        done: finished,
        doneAt: finished ? clock.iso(doneMs) : undefined,
        doneById: finished ? (task.upFront ? planner : ticker) : undefined,
      };
    });
    const doneCount = job.tasks.filter((task) => task.done).length;
    job.progress = plan.length > 0 ? Math.round((doneCount / plan.length) * 100) : Math.round(share * 100);
    /** Share of the on-site work done by the end of on-site day `dayIndex`: what a crew update or a photo can report. */
    const siteTotal = due.filter((day) => day >= 0).length;
    const reachedBy = (dayIndex: number): number => (siteTotal === 0 ? share : due.filter((day) => day >= 0 && day <= dayIndex).length / siteTotal);
    const firstOpen = trade.workflow.findIndex((stage) => job.tasks.some((task) => task.stageId === stage.id && !task.done));
    job.stageIndex = firstOpen === -1 ? Math.max(0, trade.workflow.length - 1) : firstOpen;

    /* ── actual costs ── */
    const over = overruns.has(draft);
    const spend = (bucket: keyof JobCosts): number => {
      const planned = job.budget[bucket];
      if (planned === 0) return 0;
      if (done) return Math.round(planned * (over && bucket !== "other" ? rng.float(1.1, 1.24) : rng.float(0.87, 0.995)));
      if (job.status === "scheduled") {
        // Equipment for a job starting this week is already bought.
        return bucket === "materials" && draft.workdays[0] <= 3 && rng.chance(0.5) ? Math.round(planned * rng.float(0.3, 0.6)) : 0;
      }
      if (bucket === "labor") return Math.round(planned * share * rng.float(0.9, 1.1));
      if (bucket === "materials") return Math.round(planned * clamp(share * 1.3 + 0.25, 0, 1) * rng.float(0.92, 1.02));
      if (bucket === "subcontractors") return share > 0.4 ? Math.round(planned * rng.float(0.3, 0.7)) : 0;
      return Math.round(planned * rng.float(0.6, 1));
    };
    job.costs = { labor: spend("labor"), materials: spend("materials"), subcontractors: spend("subcontractors"), other: spend("other") };

    /* ── notes (newest first) ── */
    const notes: JobNote[] = [];
    const note = (at: number, authorId: string, kind: JobNote["kind"], body: string): void => {
      if (at <= clock.nowMs) notes.push({ id: "", authorId, at: clock.iso(at), body, kind });
    };
    if (rng.chance(job.status === "scheduled" ? 0.6 : 0.45)) {
      const notes = customer.type === "commercial" ? BUSINESS_ACCESS_NOTES : [...trade.profile.dispatchNotes, ...ACCESS_NOTES];
      const access = phrases.pick(notes.filter((line) => fitsVisit(line.value, "job")), draft.subject);
      if (access) note(clock.settle(draft.createdMs + rng.int(10, 240) * MINUTE, OFFICE_HOURS), office.id, "note", access);
    }
    if (worked.length > 0) {
      // A finished job gets its closing note on the last day, so its progress updates sit on the days before when there are any.
      const slots = done ? Math.min(Math.max(1, worked.length - 1), rng.int(1, 2)) : Math.min(worked.length, 3);
      const firstSlot = done ? Math.max(0, worked.length - 1 - slots) : worked.length - slots;
      const said = new Set<string>();
      const ownUpdates = trade.profile.jobUpdates.filter((line) => fitsSubject(line, draft.subject));
      for (let i = 0; i < slots; i += 1) {
        const dayIndex = Math.min(firstSlot + i, worked.length - 1);
        const pool = (dayIndex === days - 1 ? sameDayUpdates(trade) : trade.profile.jobUpdates).filter((line) => !said.has(line.value));
        let body: string | undefined;
        if (days >= 3) {
          // A long job's updates follow the work. The lines are written in job order, so a day reports the last milestone its
          // tasks have reached ("demo is done" once demolition is ticked off); a day with nothing new gets a plain end-of-day note.
          const milestone = ownUpdates[Math.floor(reachedBy(dayIndex) * ownUpdates.length) - 1];
          body = milestone && pool.includes(milestone) ? milestone.value : phrases.take(pool.filter((line) => !line.fits), draft.subject, 1)[0];
        } else {
          [body] = phrases.take(pool, draft.subject, 1);
        }
        if (!body) continue;
        said.add(body);
        note(during(dayIndex, rng.float(0.82, 0.98)), leadTech, "update", body);
      }
      const issueAt = during(Math.max(0, worked.length - 2), rng.float(0.35, 0.6));
      if (over) {
        // What the job ran into, in the trade's words when it has some for this kind of work.
        const known = trade.profile.jobIssues.filter((line) => line.fits !== undefined && (days > 1 || !UNFINISHED.test(line.value)));
        note(issueAt, leadTech, "issue", phrases.pick(known, draft.subject) ?? overrunReason());
      } else if (job.status === "in_progress" && rng.chance(0.35)) {
        const issue = phrases.pick(trade.profile.jobIssues, draft.subject);
        if (issue) note(issueAt, leadTech, "issue", issue);
      }
    }
    let holdMs: number | undefined;
    if (job.status === "on_hold") {
      const reason = phrases.pick(trade.profile.holdReasons, draft.subject);
      holdMs = clock.settle(during(worked.length - 1, 0.95) + rng.int(30, 180) * MINUTE, { start: 7 * 60, end: 18 * 60 + 30 });
      if (reason) {
        note(holdMs, leadTech, "issue", reason.note);
        draft.hold = { ...reason, atMs: holdMs };
      }
    }
    if (done && job.completedAt) {
      note(Date.parse(job.completedAt) + rng.int(5, 40) * MINUTE, leadTech, "update", over ? overrunClosing() : closing());
    }
    job.notes = notes
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((entry, index, all) => ({ ...entry, id: `${job.id}_n${all.length - index}` }));

    /* ── photos (newest first) ── */
    const photos: JobPhoto[] = [];
    const shoot = (kind: JobPhoto["kind"], count: number, dayIndex: number, at: number): void => {
      const pool = trade.profile.photos[kind];
      let captions: string[];
      if (kind === "progress" && !done && days >= 3) {
        // A long job still under way only has pictures of the stages it has reached; captions are in work order.
        const own = pool.filter((line) => fitsSubject(line, draft.subject));
        captions = own.slice(0, Math.max(1, Math.ceil(own.length * reachedBy(dayIndex)))).slice(-count).map((line) => line.value);
        if (captions.length < count) captions.push(...phrases.take(pool.filter((line) => !line.fits), draft.subject, count - captions.length));
      } else {
        captions = phrases.take(pool, draft.subject, count);
      }
      captions.forEach((caption, i) => {
        // Photos are only taken on days already worked, so these moments are always in the past.
        const taken = during(dayIndex, at) + i * 2 * MINUTE;
        photos.push({ id: "", authorId: rng.chance(0.75) ? leadTech : rng.pick(crew), at: clock.iso(taken), caption, kind, hue: rng.int(0, 359) });
      });
    };
    if (worked.length > 0) {
      shoot("before", rng.int(1, 2), 0, 0.04);
      shoot("progress", done ? rng.int(1, 3) : rng.int(2, 3), Math.floor((worked.length - 1) / 2), 0.6);
      if (done) shoot("after", rng.int(2, 3), worked.length - 1, 0.97);
    }
    job.photos = photos
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((entry, index, all) => ({ ...entry, id: `${job.id}_p${all.length - index}` }));

    /* ── recent history ── */
    const href = paths.app.job(job.id);
    const startMs = Date.parse(job.scheduledStart);
    customers.touch(customer.id, draft.createdMs);
    ctx.record({
      at: draft.createdMs + 4 * MINUTE,
      sync: { direction: "push", entity: "opportunity", action: "Job created", summary: `Job ${job.number} created for ${customer.name}`, detail: "PUT /opportunities/:id · 200", recordId: job.id, key: true },
      activity: {
        kind: "job",
        actorId: estimate?.createdById ?? office.id,
        text: estimate ? `created job ${job.number} from estimate ${estimate.number}` : `created job ${job.number} for ${customer.name}`,
        href,
      },
    });
    automations.fire("job_scheduled", draft.createdMs + 5 * MINUTE, customer.name);

    if (job.status !== "scheduled") {
      customers.touch(customer.id, startMs);
      ctx.record({
        at: startMs + rng.int(2, 25) * MINUTE,
        sync: { direction: "push", entity: "opportunity", action: "Job status updated", summary: `Job ${job.number} marked in progress`, detail: `PUT /opportunities/${job.ghlOpportunityId} · 200`, recordId: job.id },
        activity: { kind: "job", actorId: leadTech, text: `marked job ${job.number} as in progress`, href },
      });
      automations.fire("job_status_changed", startMs + rng.int(3, 26) * MINUTE, customer.name, { jobStatus: "in_progress" });
    }
    if (holdMs !== undefined) {
      customers.touch(customer.id, holdMs);
      ctx.record({
        at: holdMs,
        sync: { direction: "push", entity: "opportunity", action: "Job status updated", summary: `Job ${job.number} marked on hold`, detail: `PUT /opportunities/${job.ghlOpportunityId} · 200`, recordId: job.id, key: true },
        activity: { kind: "job", actorId: leadTech, text: `flagged an issue on job ${job.number}`, href },
        notify: { kind: "job", title: `Job ${job.number} is on hold`, body: `${customer.name} · ${job.title}`, href },
      });
      automations.fire("job_status_changed", holdMs + MINUTE, customer.name, { jobStatus: "on_hold" });
    }
    if (done && job.completedAt) {
      const completedMs = Date.parse(job.completedAt);
      customers.touch(customer.id, completedMs);
      ctx.record({
        at: completedMs,
        sync: { direction: "push", entity: "opportunity", action: "Job status updated", summary: `Job ${job.number} marked completed`, detail: `PUT /opportunities/${job.ghlOpportunityId} · 200`, recordId: job.id, key: true },
        activity: { kind: "job", actorId: leadTech, text: `marked job ${job.number} as completed`, href },
        notify: { kind: "job", title: `Job ${job.number} completed`, body: `${customer.name} · ${job.title} · ${money(job.revenue)}`, href },
      });
      automations.fire("job_completed", completedMs + MINUTE, customer.name);
      if (job.status === "invoiced") {
        const invoicedMs = clock.settle(completedMs + rng.int(20, 70) * HOUR, { start: 8 * 60, end: 17 * 60 + 30 });
        ctx.record({
          at: invoicedMs,
          sync: { direction: "push", entity: "opportunity", action: "Job status updated", summary: `Job ${job.number} marked invoiced`, detail: `PUT /opportunities/${job.ghlOpportunityId} · 200`, recordId: job.id },
          activity: { kind: "job", actorId: billing.id, text: `marked job ${job.number} as invoiced`, href },
        });
        // A balance still open two weeks after the invoice went out gets the reminder workflow.
        if (job.paid < job.invoiced && clock.nowMs - invoicedMs > 14 * 24 * HOUR) {
          automations.fire("invoice_overdue", invoicedMs + 14 * 24 * HOUR + rng.int(1, 5) * HOUR, customer.name);
        }
      }
    }
    // Notes and photos reach the contact's timeline in GoHighLevel.
    const holdNoteAt = holdMs === undefined ? undefined : clock.iso(holdMs);
    for (const entry of job.notes) {
      // Plain notes stay out of the feed, and the hold already has its own entry.
      const quiet = entry.kind === "note" || entry.at === holdNoteAt;
      ctx.record({
        at: Date.parse(entry.at),
        sync: { direction: "push", entity: "note", action: "Note added", summary: `Note added to job ${job.number}`, detail: "POST /contacts/:id/notes · 201", recordId: job.id },
        activity: quiet
          ? undefined
          : { kind: "job", actorId: entry.authorId, text: `${entry.kind === "issue" ? "flagged an issue on" : "posted an update on"} job ${job.number}`, href },
      });
    }
    if (job.photos.length > 0) {
      ctx.record({
        at: Date.parse(job.photos[0].at),
        sync: { direction: "push", entity: "note", action: "Photo uploaded", summary: `${job.photos.length} photos added to job ${job.number}`, detail: "POST /medias/upload-file · 201", recordId: job.id },
      });
    }
  }

  return drafts.map((draft) => draft.job).sort((a, b) => b.number.localeCompare(a.number));
}

/** Total actual cost of a job. */
export function jobCost(job: Job): number {
  return sumCosts(job.costs);
}

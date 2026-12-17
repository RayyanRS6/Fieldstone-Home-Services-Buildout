/**
 * The sales pipeline. Each lead gets a believable history for the stage it is
 * in — when it came in, when it was contacted, visited and quoted — and the
 * estimate that stage implies. Visits are only planned here; the schedule
 * books them, after which `finishLeads` settles next actions and ordering.
 */
import { paths } from "@/app/paths";
import { STAGE_BY_ID } from "@/data/pipeline";
import { friendlyRound } from "@/lib/calculator";
import { estimateTotals } from "@/lib/estimate";
import { money } from "@/lib/format";
import type { Customer, EstimateStatus, Lead, LeadSource, LeadStageId, Priority } from "@/types";
import type { AutomationBook } from "./automations";
import { GENERIC_WORDS, type JobTypeRef, SERVICE_WORDS, similarity, tokens, type TradeModule } from "./catalog";
import { HOUR, MINUTE, OFFICE_HOURS, WAKING_HOURS } from "./clock";
import type { GenContext } from "./context";
import type { CustomerBook } from "./customers";
import type { JobHint, JobMix, LeadDraft } from "./drafts";
import type { EstimateBook } from "./estimates";
import { type CalculatorRun, composeForJobType, composeLikeCalculator, runCalculator } from "./estimating";
import { DELIVERED_BY_GHL, estimateLinkArrived, ghlReach, takenDownAs } from "./ghl";
import { forSelling, type Phrasebook } from "./phrases";
import { apportion, clamp } from "./rng";
import type { Team } from "./team";
import { BUSINESS_LEAD_NOTES, COMMON_LEAD_NOTES, COMMON_LEAD_TAGS, HOME_LIFE, HOME_ONLY, LEAD_NOTE_TAILS, LOST_REASONS, seasonalDemand } from "./trades";

const STAGE_SHARES: [LeadStageId, number][] = [
  ["new", 0.22],
  ["contacted", 0.18],
  ["visit_scheduled", 0.16],
  ["estimate_sent", 0.14],
  ["negotiation", 0.08],
  ["won", 0.13],
  ["lost", 0.09],
];

const SOURCE_SHARES: [LeadSource, number][] = [
  ["calculator", 0.24],
  ["google_ads", 0.19],
  ["website", 0.15],
  ["referral", 0.14],
  ["phone", 0.13],
  ["facebook", 0.08],
  ["repeat", 0.07],
];

/** Workdays ahead for upcoming site visits, nearest first. */
const UPCOMING_VISIT_DAYS = [1, 2, 3, 5, 1, 7, 4, 9, 2, 6];

/** A calculator flow whose cheapest estimate is below this is a service call: it is booked, not quoted. */
const QUOTED_FROM = 500;

const DUE_SLOTS = [9 * 60 + 30, 11 * 60, 14 * 60, 16 * 60 + 30];

/** Notes that say the request came through the website's form. */
const WEB_FORM = /web form/i;

/** Tags a lead's notes imply. */
const NOTE_TAGS: [RegExp, string][] = [
  [/second opinion/i, "Second opinion"],
  [/landlord|rental|tenant/i, "Landlord"],
  [/insurance (is|company|claim)|insurer|adjuster/i, "Insurance claim"],
  [/financ/i, "Financing"],
  [/\bhoa\b/i, "HOA approval"],
  [/three quotes|three contractors|other quotes|written quote|interviewing/i, "Price shopping"],
];

interface Quote {
  status: EstimateStatus;
  /** When a manually built estimate was written. Calculator estimates are created with the lead. */
  createdMs?: number;
  sentMs?: number;
  viewedMs?: number;
  decidedMs?: number;
}

interface History {
  createdMs: number;
  stageMs: number;
  updatedMs: number;
  visitDay?: number;
  quote?: Quote;
  hint?: JobHint;
  lostReason?: string;
  fresh: boolean;
  stale: boolean;
}

export interface LeadInputs {
  ctx: GenContext;
  team: Team;
  customers: CustomerBook;
  estimates: EstimateBook;
  phrases: Phrasebook;
  /** Established customers who can come back as "repeat" leads. Used up from the end. */
  returning: Customer[];
  mix: JobMix;
}

/** Days on site a job type takes (same rule the job planner uses). */
export function crewDays(ref: JobTypeRef): number {
  return clamp(Math.ceil(ref.type.typicalHours / 8), 1, 22);
}

/** What customers call something, and what the catalog calls it. */
const SAYS: Record<string, string> = { propane: "gas", conditioner: "ac", conditioning: "ac" };
/** A request for new work: a repair, a tune-up or an inspection is not what it is asking for. */
const NEW_WORK = /\b(replace|install|new|add|upgrade)/i;
/** Answers that leave something as it is, or say nothing: "Keep the tub or shower as it is" is not a tub-to-shower job. */
const LEAVES_IT = /^(keep|leave|no\b|none\b|not sure|i'm not sure|i don't know)/i;

/**
 * The job type a calculator request is, so durations, ranges and copy have something to stand on. It is always
 * one of the service's own category, and one the price could buy: a basement finish with an egress window is
 * not an egress-window job, and $4,500 of grab bars is not a tub-to-shower conversion. What the customer picked
 * decides first — answers to the first questions (where a flow asks what kind of job it is) count fully, later
 * ones (add-ons, timing) half and only toward a job something else already points to, an answer that leaves
 * things as they are not at all, and a word the service's name already says tells less than one only an answer
 * says. The service's name decides next, then the price.
 * A request for new work is never filed as a repair or a tune-up it did not ask for.
 */
export function refForService(trade: TradeModule, run: CalculatorRun, price: number): JobTypeRef {
  const category = trade.services.find((entry) => entry.service === run.service)?.category;
  const inCategory = trade.jobTypes.filter((ref) => ref.category === category);
  const heard = (text: string): string[] => tokens(text).flatMap((word) => (SAYS[word] ? [word, SAYS[word]] : [word]));
  const answers = run.choices.filter((answer) => !LEAVES_IT.test(answer)).map(heard);
  const named = heard(run.service.name);
  const asked = [...named, ...answers.flat()];
  const says = (text: readonly string[], word: string): boolean => similarity([word], text) > 0;
  const narrow = (refs: JobTypeRef[], keep: (ref: JobTypeRef) => boolean): JobTypeRef[] => (refs.some(keep) ? refs.filter(keep) : refs);
  const newWork = NEW_WORK.test(run.service.name);
  const pool = narrow(
    narrow(inCategory.length > 0 ? inCategory : trade.jobTypes, (ref) => !newWork || tokens(ref.type.name).every((word) => !SERVICE_WORDS.has(word) || says(asked, word))),
    (ref) => price >= ref.type.priceFrom * 0.8 && price <= ref.type.priceTo * 1.75,
  );

  const rated = pool.map((ref) => {
    const words = tokens(ref.type.name).filter((word) => !GENERIC_WORDS.has(word));
    const weights = words.map((word) => (says(named, word) ? 0.5 : 1));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const pickedIn = (early: boolean): number =>
      words.reduce((sum, word, i) => {
        const first = answers.findIndex((answer) => says(answer, word));
        return first === -1 || first < 2 !== early ? sum : sum + weights[i] * (early ? 1 : 0.5);
      }, 0);
    const fromName = words.length > 0 ? similarity(words, named) / words.length : 0;
    // An add-on only adds to a job the first answers or the service's name already point to: a fold-down shower
    // seat is not a tub-to-shower conversion.
    const early = pickedIn(true);
    const picked = early > 0 || fromName > 0 ? early + pickedIn(false) : 0;
    return {
      ref,
      likeness: (total > 0 ? (2.5 * picked) / total : 0) + fromName,
      distance: price < ref.type.priceFrom ? ref.type.priceFrom - price : price > ref.type.priceTo ? price - ref.type.priceTo : 0,
    };
  });
  return rated.reduce((best, entry) => (entry.likeness > best.likeness || (entry.likeness === best.likeness && entry.distance < best.distance) ? entry : best)).ref;
}

/** Leads per stage, in STAGE_SHARES order. Every stage gets at least one lead once there are enough to go round. */
function countStages(total: number): number[] {
  const counts = apportion(total, STAGE_SHARES.map(([, share]) => share));
  if (total >= STAGE_SHARES.length) {
    for (let i = 0; i < counts.length; i += 1) {
      if (counts[i] > 0) continue;
      counts[counts.indexOf(Math.max(...counts))] -= 1;
      counts[i] += 1;
    }
  }
  return counts;
}

const countSources = (total: number): number[] => apportion(total, SOURCE_SHARES.map(([, share]) => share));

/** How many of `total` leads come from returning customers. */
export function repeatLeadCount(total: number): number {
  return countSources(total)[SOURCE_SHARES.findIndex(([source]) => source === "repeat")] ?? 0;
}

/** How many of `total` leads sit in Won (each of them has a job). */
export function wonLeadCount(total: number): number {
  return countStages(total)[STAGE_SHARES.findIndex(([stage]) => stage === "won")] ?? 0;
}

/** Generate every lead on the board, with its estimate where the stage implies one. */
export function buildLeads({ ctx, team, customers, estimates, phrases, returning, mix }: LeadInputs): LeadDraft[] {
  const { clock, trades, volumes, metro } = ctx;
  const rng = ctx.rng("leads");
  const total = volumes.leads;
  if (total === 0 || trades.length === 0) return [];
  // Web forms, ad leads and estimate links all travel through GoHighLevel (see ghl.ts): until when it carried them.
  const reach = ghlReach(ctx.company, clock.nowMs);

  /* ── how many of what ── */

  const stageCounts = countStages(total);
  const sourceCounts = countSources(total);
  const sources = rng.shuffle(SOURCE_SHARES.flatMap(([source], i) => Array.from({ length: sourceCounts[i] }, () => source)));
  // A billing suspension paused the online estimator at the cut along with GoHighLevel: nobody has built an estimate in
  // it since. (A company that is only disconnected keeps its estimator — it is our own page.)
  const estimatorPaused = ctx.company.status === "suspended";
  // The newest lead on the board came through the price calculator: it is the product's own front door.
  const firstCalculator = sources.indexOf("calculator");
  if (!estimatorPaused && firstCalculator > 0) [sources[0], sources[firstCalculator]] = [sources[firstCalculator], sources[0]];

  const wonCount = stageCounts[STAGE_SHARES.findIndex(([stage]) => stage === "won")];
  const hints: JobHint[] = [];
  const hintCount = (share: number, cap: number): number => Math.min(cap, Math.ceil(wonCount * share));
  for (let i = hintCount(0.25, mix.scheduled); i > 0; i -= 1) hints.push("scheduled");
  for (let i = hintCount(0.25, mix.inProgress); i > 0; i -= 1) hints.push("in_progress");
  if (wonCount >= 6 && mix.onHold > 0) hints.push("on_hold");
  while (hints.length < wonCount) hints.push("done");
  hints.length = wonCount;
  // Deals whose job is finished are spread evenly over the last three months, each in its own stretch of it:
  // with only three or four of them, independent draws can put every one in the oldest weeks.
  const doneCount = hints.filter((hint) => hint === "done").length;
  const doneSpread = rng.shuffle(Array.from({ length: doneCount }, (_, i) => (i + rng.next()) / doneCount));
  const spansDays = (hint: JobHint): boolean => hint === "in_progress" || hint === "on_hold";
  /**
   * The state of the job a won lead turned into. A job that is running or paused is one that takes
   * days, so those states only go to work that size; any left over are filled by other customers' jobs.
   */
  const running = new Set<string>();
  /** @param title what the job will be called: the job type's plain name, whether the lead came by phone or through the calculator */
  const takeHint = (ref: JobTypeRef, title: string): JobHint => {
    // An emergency was dealt with the day it came in.
    if (/emergency/i.test(ref.type.name)) {
      const done = hints.indexOf("done");
      if (done !== -1) hints.splice(done, 1);
      return "done";
    }
    // One running job per kind of work: two crews are rarely on the same thing at once.
    let index = crewDays(ref) >= 2 && !running.has(title) ? hints.findIndex(spansDays) : -1;
    if (index === -1) index = hints.findIndex((hint) => !spansDays(hint));
    if (index === -1) return "done";
    const [hint] = hints.splice(index, 1);
    if (spansDays(hint)) running.add(title);
    return hint;
  };

  /*
   * ── time helpers ──
   * Two kinds of timestamp, kept strictly apart:
   *   sliding  "so many active minutes ago" — the last day or so of activity
   *   fixed    a time of day on a calendar day at least two days back
   * Nothing is pinned to yesterday or today. A sliding time is therefore always
   * later than a fixed one, whatever the time of day, so the order of records —
   * and with it every estimate number — does not change between a morning and
   * an afternoon reload.
   */

  const web = (day: number): number => clock.at(day, rng.int(7 * 60 + 20, 21 * 60 + 40));
  const office = (day: number): number => clock.at(day, rng.int(8 * 60, 17 * 60 + 15));
  /**
   * The working day on or before `day`. Web forms come in and estimates are accepted on any day of the week;
   * what the office does — taking calls, moving cards, sending estimates — is dated Monday to Friday.
   */
  const workday = (day: number): number => clock.shiftWorkdays(day, 0);
  const cameIn = (source: LeadSource, day: number): number =>
    source === "phone" || source === "referral" || source === "repeat" ? office(workday(day)) : web(day);
  /**
   * A lead that came in `min`–`max` active minutes ago. Every sliding time counts
   * its minutes in the same window (office hours), which is what keeps recent
   * leads and estimates in one fixed order through the day.
   */
  const cameInRecently = (min: number, max: number): number => clock.activeAgo(rng.int(min, max), OFFICE_HOURS);
  /** A moment after `ms` that is still in the past. */
  const after = (ms: number, minMinutes: number, maxMinutes: number): number =>
    Math.min(clock.nowMs - MINUTE, Math.max(ms + MINUTE, clock.settle(ms + rng.int(minMinutes, maxMinutes) * MINUTE, WAKING_HOURS)));

  /** An estimate sent on a fixed day (the working day on or before `day`), written earlier that day. */
  const sentOn = (day: number): { sentMs: number; writtenMs: number } => {
    const minutes = rng.int(8 * 60 + 30, 17 * 60 + 15);
    const sent = workday(day);
    return { sentMs: clock.at(sent, minutes), writtenMs: clock.at(sent, Math.max(7 * 60 + 15, minutes - rng.int(12, 200))) };
  };
  /** An estimate sent `min`–`max` office minutes ago, written shortly before. */
  const sentRecently = (min: number, max: number): { sentMs: number; writtenMs: number } => {
    const ago = rng.int(min, max);
    return { sentMs: clock.activeAgo(ago, OFFICE_HOURS), writtenMs: clock.activeAgo(ago + rng.int(12, 60), OFFICE_HOURS) };
  };
  /** The first contact that led up to a visit on `visitDay` (two or more days back). */
  const leadUp = (visitDay: number, source: LeadSource): { visitDay: number; createdMs: number } => {
    const bookedDay = visitDay - rng.int(1, 5);
    return { visitDay, createdMs: cameIn(source, bookedDay - rng.int(0, 5)) };
  };
  /** Whether the customer could open an estimate sent at `sentMs`: it arrives as a link in a GoHighLevel text or email. */
  const opens = (sentMs: number): boolean => estimateLinkArrived(reach, sentMs);
  /**
   * A web or ad lead GoHighLevel could not have delivered was taken down by the office instead, so it is dated when the
   * office was open: as it came in, or else on the working day before. Only fixed dates move — a lead from the last day
   * or so already keeps office hours — and the earlier slot is drawn either way, so the stream never follows the hour.
   */
  const takenDown = (h: History): History => {
    const day = clock.dayOf(h.createdMs);
    const minutes = clock.minutesOf(h.createdMs);
    const earlier = office(workday(day - 1));
    if (day > -2 || (clock.isWorkday(day) && minutes >= 8 * 60 && minutes <= 17 * 60 + 15)) return h;
    const moved = (ms: number): number => (ms === h.createdMs ? earlier : ms);
    return { ...h, createdMs: earlier, stageMs: moved(h.stageMs), updatedMs: moved(h.updatedMs) };
  };

  const history = (stage: LeadStageId, index: number, count: number, source: LeadSource, ref: JobTypeRef, title: string): History => {
    switch (stage) {
      case "new": {
        const recent: [number, number][] = [[4, 22], [45, 130], [170, 400], [450, 600]];
        const stale = index >= recent.length && index >= count - (count >= 7 ? 2 : count >= 5 ? 1 : 0);
        const createdMs =
          index < recent.length ? cameInRecently(recent[index][0], recent[index][1]) : cameIn(source, -(stale ? rng.int(5, 9) : rng.int(2, 4)));
        return { createdMs, stageMs: createdMs, updatedMs: createdMs, fresh: index < 3, stale };
      }
      case "contacted": {
        const stale = count >= 4 && index >= count - (count >= 8 ? 2 : 1);
        if (index < 2) {
          const ago = index === 0 ? rng.int(25, 200) : rng.int(240, 540);
          const stageMs = clock.activeAgo(ago, OFFICE_HOURS);
          return { createdMs: clock.activeAgo(ago + rng.int(15, 60), OFFICE_HOURS), stageMs, updatedMs: stageMs, fresh: false, stale: false };
        }
        const day = workday(-(stale ? rng.int(11, 19) : rng.int(2, 7)));
        const minutes = rng.int(8 * 60, 17 * 60 + 15);
        const stageMs = clock.at(day, minutes);
        // Reached the same day the request came in, or a day or two later.
        const sameDay = clock.at(day, Math.max(7 * 60 + 5, minutes - rng.int(20, 240)));
        const earlier = cameIn(source, day - rng.int(1, 3));
        const createdMs = rng.chance(0.5) ? sameDay : earlier;
        const updatedMs = stale || rng.chance(0.6) ? stageMs : after(stageMs, 60, 60 * 30);
        return { createdMs, stageMs, updatedMs, fresh: false, stale };
      }
      case "visit_scheduled": {
        const todayCount = Math.max(1, Math.round(count * 0.28));
        const doneCount = count >= 2 ? Math.max(1, Math.round(count * 0.25)) : 0;
        const visitDay =
          index < todayCount
            ? 0
            : index < todayCount + doneCount
              ? clock.shiftWorkdays(0, -rng.int(1, 4))
              : clock.shiftWorkdays(0, UPCOMING_VISIT_DAYS[(index - todayCount - doneCount) % UPCOMING_VISIT_DAYS.length]);
        let stageMs: number;
        let createdMs: number;
        if (visitDay > 0 && rng.chance(0.4)) {
          // Booked in the last day for a visit later this week.
          const ago = rng.int(30, 540);
          stageMs = clock.activeAgo(ago, OFFICE_HOURS);
          createdMs = rng.chance(0.5) ? clock.activeAgo(ago + rng.int(20, 60), OFFICE_HOURS) : cameIn(source, -rng.int(2, 6));
        } else {
          const bookedDay = workday(Math.min(visitDay, 0) - rng.int(2, 6));
          stageMs = office(bookedDay);
          createdMs = cameIn(source, bookedDay - rng.int(1, 5));
        }
        // Most leads visited a couple of days ago already have an estimate being drafted, started that evening.
        const quote: Quote | undefined =
          visitDay <= -2 && rng.chance(0.6) ? { status: "draft", createdMs: clock.at(visitDay, 18 * 60 + rng.int(2, 18)) } : undefined;
        return { createdMs, stageMs, updatedMs: stageMs, visitDay, quote, fresh: false, stale: false };
      }
      case "estimate_sent": {
        const stale = count >= 3 && index === count - 1;
        const daysAgo = stale ? rng.int(14, 21) : rng.int(1, 11);
        const recent = index === 0 || (!stale && daysAgo === 1);
        const { sentMs, writtenMs } = recent ? sentRecently(index === 0 ? 35 : 300, index === 0 ? 260 : 540) : sentOn(-daysAgo);
        const visitDay = clock.shiftWorkdays(recent ? 0 : -daysAgo, -rng.int(recent ? 2 : 1, recent ? 5 : 4));
        const viewed = rng.chance(index === 0 ? 0.35 : stale ? 0.4 : 0.72) && opens(sentMs);
        const viewedMs = viewed ? after(sentMs, 12, 60 * 30) : undefined;
        const quote: Quote = { status: viewed ? "viewed" : "sent", createdMs: writtenMs, sentMs, viewedMs };
        return { ...leadUp(visitDay, source), stageMs: sentMs, updatedMs: viewedMs ?? sentMs, quote, fresh: false, stale };
      }
      case "negotiation": {
        const recent = index === 0;
        const stageDay = workday(-rng.int(2, 9));
        const stageMs = recent ? clock.activeAgo(rng.int(60, 560), OFFICE_HOURS) : office(stageDay);
        const sentDay = (recent ? -1 : stageDay) - rng.int(2, 10);
        const { sentMs, writtenMs } = sentOn(sentDay);
        // Talked over in person or by phone when the link never reached them.
        const opened = opens(sentMs);
        const viewedMs = opened ? Math.min(after(sentMs, 20, 60 * 20), stageMs - 10 * MINUTE) : undefined;
        const quote: Quote = { status: opened ? "viewed" : "sent", createdMs: writtenMs, sentMs, viewedMs };
        const updatedMs = rng.chance(0.5) ? stageMs : after(stageMs, 30, 60 * 40);
        return { ...leadUp(clock.shiftWorkdays(sentDay, -rng.int(1, 4)), source), stageMs, updatedMs, quote, fresh: false, stale: false };
      }
      case "won": {
        const hint = takeHint(ref, title);
        // A finished job needs room for its lead time and its days on site.
        const earliestDone = Math.max(20, Math.ceil(crewDays(ref) * 1.45) + 8);
        const ago =
          hint === "scheduled"
            ? rng.int(1, 8)
            : hint === "in_progress"
              ? rng.int(7, 22)
              : hint === "on_hold"
                ? rng.int(14, 34)
                : earliestDone + Math.round((Math.max(earliestDone, 86) - earliestDone) * (doneSpread.pop() ?? rng.next()));
        const acceptedMs = web(-ago);
        const sentDay = -ago - rng.int(1, 9);
        const { sentMs, writtenMs } = sentOn(sentDay);
        // Accepted from the link, or — when it never reached them — signed in person with the salesperson on a working day.
        const opened = opens(sentMs);
        const viewedMs = opened ? Math.min(after(sentMs, 20, 60 * 20), acceptedMs - 15 * MINUTE) : undefined;
        const decidedMs = opened ? acceptedMs : Math.max(sentMs + 30 * MINUTE, office(workday(-ago)));
        const quote: Quote = { status: "accepted", createdMs: writtenMs, sentMs, viewedMs, decidedMs };
        return { ...leadUp(clock.shiftWorkdays(sentDay, -rng.int(1, 4)), source), stageMs: decidedMs, updatedMs: decidedMs, quote, hint, fresh: false, stale: false };
      }
      case "lost": {
        const quoted = source === "calculator" || rng.chance(0.55);
        if (quoted && rng.chance(0.3)) {
          // Went quiet: the estimate ran out its 30 days.
          const sentDay = -rng.int(34, 80);
          const { sentMs, writtenMs } = sentOn(sentDay);
          const lostMs = office(sentDay + rng.int(30, 33));
          const quote: Quote = { status: "expired", createdMs: writtenMs, sentMs, viewedMs: rng.chance(0.5) && opens(sentMs) ? after(sentMs, 30, 60 * 50) : undefined };
          return {
            ...leadUp(clock.shiftWorkdays(sentDay, -rng.int(1, 4)), source),
            stageMs: lostMs,
            updatedMs: lostMs,
            quote,
            lostReason: rng.pick(LOST_REASONS.expired),
            fresh: false,
            stale: false,
          };
        }
        const lostDay = -(index === 0 ? rng.int(2, 6) : rng.int(7, 84));
        if (quoted) {
          const lostMs = web(lostDay);
          const sentDay = lostDay - rng.int(2, 12);
          const { sentMs, writtenMs } = sentOn(sentDay);
          // Turned down by phone when the link never reached them.
          const viewedMs = opens(sentMs) ? Math.min(after(sentMs, 20, 60 * 20), lostMs - 15 * MINUTE) : undefined;
          const quote: Quote = { status: "declined", createdMs: writtenMs, sentMs, viewedMs, decidedMs: lostMs };
          return {
            ...leadUp(clock.shiftWorkdays(sentDay, -rng.int(1, 4)), source),
            stageMs: lostMs,
            updatedMs: lostMs,
            quote,
            lostReason: rng.pick(LOST_REASONS.afterEstimate),
            fresh: false,
            stale: false,
          };
        }
        // Closed by the office after the last call, so on a working day.
        const closedDay = workday(lostDay);
        const lostMs = office(closedDay);
        // Some were visited before they went elsewhere; the rest never got past the first calls.
        const visitDay = rng.chance(0.4) ? clock.shiftWorkdays(closedDay, -rng.int(1, 6)) : undefined;
        return {
          ...(visitDay === undefined ? { createdMs: cameIn(source, closedDay - rng.int(1, 9)) } : leadUp(visitDay, source)),
          stageMs: lostMs,
          updatedMs: lostMs,
          lostReason: rng.pick(LOST_REASONS.early),
          fresh: false,
          stale: false,
        };
      }
    }
  };

  /* ── picking what each lead is for ── */

  const calculatorTrades = trades.filter((trade) => trade.calculator !== undefined);
  const refUses = new Map<JobTypeRef, number>();
  const tailDeck = rng.deck(LEAD_NOTE_TAILS);
  /** Stages a lead only reaches when the job is big enough to quote. */
  const quotedStages = new Set<LeadStageId>(["visit_scheduled", "estimate_sent", "negotiation"]);

  // The board is the last few weeks' asks, so it follows this month's season: furnaces in December, ACs in July.
  const month = new Date(clock.nowMs).getMonth();
  const seasonal = (trade: TradeModule, title: string): number => seasonalDemand(trade.profile, title, month, metro.climate);

  const chooseRef = (trade: TradeModule, stage: LeadStageId): JobTypeRef => {
    const early = !quotedStages.has(stage);
    // Small repairs are booked and done, not visited, quoted and haggled over: only work of some size reaches the quoting stages.
    const ref = rng.weighted(trade.jobTypes, (candidate) => {
      // Nobody is still "being contacted" about an emergency.
      if (stage === "contacted" && /emergency/i.test(candidate.type.name)) return 0;
      const base =
        candidate.kind === "project" ? 6 : candidate.kind === "service" ? (candidate.type.priceTo >= 1500 ? 2 : early ? 0.6 : 0) : 0;
      const boost = !early && candidate.template ? 1.6 : 1;
      return (base * boost * candidate.demand * seasonal(trade, candidate.title)) / (1 + 1.6 * (refUses.get(candidate) ?? 0));
    });
    refUses.set(ref, (refUses.get(ref) ?? 0) + 1);
    return ref;
  };

  const bigTicket = new Map<TradeModule, number>();
  for (const trade of trades) {
    const mids = trade.jobTypes
      .filter((ref) => ref.kind === "project")
      .map((ref) => (ref.type.priceFrom + ref.type.priceTo) / 2)
      .sort((a, b) => a - b);
    bigTicket.set(trade, mids.length > 0 ? mids[Math.floor(mids.length / 2)] : Number.POSITIVE_INFINITY);
  }

  /** The first follow-up slot at or after `ms`, on a working day. */
  const slotFrom = (ms: number): number => {
    const day = clock.dayOf(ms);
    const minutes = clock.minutesOf(ms);
    const slot = clock.isWorkday(day) ? DUE_SLOTS.find((candidate) => candidate >= minutes) : undefined;
    return slot === undefined ? clock.at(clock.shiftWorkdays(day, 1), DUE_SLOTS[0]) : clock.at(day, slot);
  };

  /** @param sinceMs the earliest the action could be due: it was only set once the lead reached its stage */
  const due = (when: "overdue" | "today" | "tomorrow" | "later", sinceMs: number): number => {
    // All three are drawn whichever applies, so the random stream is the same for every outcome.
    const slot = rng.pick(DUE_SLOTS);
    const behind = rng.int(1, 4);
    const ahead = rng.int(2, 4);
    const day = when === "overdue" ? clock.shiftWorkdays(0, -behind) : when === "today" ? 0 : clock.shiftWorkdays(0, when === "tomorrow" ? 1 : ahead);
    return Math.max(clock.at(day, slot), slotFrom(sinceMs));
  };

  /** @param small a repair or small install that is simply booked, with no sales visit */
  const nextAction = (stage: LeadStageId, h: History, source: LeadSource, small: boolean): { label: string; dueMs: number } | undefined => {
    // A task set on reaching a stage is due an hour later at the soonest.
    const setMs = h.stageMs + HOUR;
    switch (stage) {
      case "new": {
        const label =
          source === "calculator"
            ? "Review the calculator estimate and call"
            : source === "website"
              ? "Reply to the web form"
              : source === "phone"
                ? "Call back about the request"
                : "Make first contact";
        if (h.stale) return { label, dueMs: due("overdue", setMs) };
        if (!h.fresh) return { label, dueMs: due(rng.chance(0.6) ? "today" : "tomorrow", setMs) };
        // A fresh lead is due within the hour while the office is open, otherwise first thing next morning.
        const soon = clock.nowMs + rng.int(20, 70) * MINUTE;
        const open = clock.nowMinutes >= OFFICE_HOURS.start && clock.minutesOf(soon) <= 17 * 60 + 30 && clock.dayOf(soon) === 0;
        return { label, dueMs: open ? soon : clock.at(clock.shiftWorkdays(0, 1), 8 * 60 + 30) };
      }
      case "contacted": {
        // Both lists are drawn from, so the random stream is the same whichever applies.
        const visit = rng.pick(["Book the site visit", "Send available visit times", "Call back to schedule", "Confirm the visit window by text"]);
        const booking = rng.pick(["Book the service call", "Send available times", "Call back to schedule", "Confirm the arrival window by text"]);
        const label = small ? booking : visit;
        return { label, dueMs: due(h.stale ? "overdue" : rng.weighted(["today", "tomorrow", "later"] as const, (_, i) => [3.5, 3.5, 3][i]), setMs) };
      }
      case "estimate_sent": {
        // Counted in calendar days: the answer (and the random draws behind it) must not change during the day.
        const sentDay = clock.dayOf(h.quote?.sentMs ?? h.stageMs);
        const sentDaysAgo = -sentDay;
        // The first follow-up is two days out, as the app sets it: nothing is chased sooner than that.
        const followUpMs = clock.at(sentDay + 2, 0);
        const later = rng.weighted(["today", "tomorrow", "later", "overdue"] as const, (_, i) => [3, 3, 2, 2][i]);
        if (h.stale) return { label: "Check in before the estimate expires", dueMs: due("overdue", followUpMs) };
        if (sentDaysAgo <= 1) return { label: "Follow up on estimate", dueMs: due("later", followUpMs) };
        return { label: sentDaysAgo > 5 ? "Second follow-up call" : "Follow up on estimate", dueMs: due(later, followUpMs) };
      }
      case "negotiation": {
        const label = rng.pick([
          "Send the revised estimate",
          "Call to review financing options",
          "Confirm start date options",
          "Review scope changes with the customer",
        ]);
        return { label, dueMs: due(rng.weighted(["today", "tomorrow", "overdue"] as const, (_, i) => [4, 4, 1.5][i]), setMs) };
      }
      // Site-visit leads are settled once the schedule exists; won and lost leads have nothing left to do.
      default:
        return undefined;
    }
  };

  /* ── build ── */

  const drafts: LeadDraft[] = [];
  let sourceIndex = 0;
  /** The next returning customer the work suits, from the end of the line: a homeowners' association does not get its bathroom remodeled. */
  const returningFor = (subject: string): Customer | undefined => {
    for (let i = returning.length - 1; i >= 0; i -= 1) {
      if (returning[i].type === "residential" || !HOME_ONLY.test(subject)) return returning.splice(i, 1)[0];
    }
    return undefined;
  };

  STAGE_SHARES.forEach(([stage], stageIndex) => {
    const count = stageCounts[stageIndex];
    for (let index = 0; index < count; index += 1) {
      let source = sources[sourceIndex % sources.length];
      sourceIndex += 1;
      if (source === "repeat" && returning.length === 0) source = "referral";
      // Never connected: no web form or ad lead has come through GoHighLevel. They called, or were sent by someone.
      if (reach.until === Number.NEGATIVE_INFINITY && DELIVERED_BY_GHL.has(source)) source = takenDownAs(source);

      const viaCalculator = source === "calculator";
      const trade = rng.weighted(trades, (t) => t.weight * (viaCalculator && calculatorTrades.length > 0 && !t.calculator ? 0.0001 : 1));

      // Small calculator services (a tune-up, a service call) are booked, not quoted: they never sit in the quoting stages —
      // unless the company sells nothing bigger. What counts is the cheapest estimate a flow can produce, not its base price.
      let run: CalculatorRun | undefined;
      if (viaCalculator && trade.services.length > 0) {
        const quotable = trade.services.filter((entry) => !quotedStages.has(stage) || entry.from >= QUOTED_FROM);
        const flows = quotable.length > 0 ? quotable : [trade.services.reduce((best, entry) => (entry.from > best.from ? entry : best))];
        const { service } = rng.weighted(
          flows,
          (entry) => (entry.service.popular ? 2 : 1) * (entry.from < QUOTED_FROM ? 0.5 : 1) * seasonal(trade, entry.service.name),
        );
        run = runCalculator(trade, service, rng);
      }
      const runTotal = run ? run.lines.reduce((sum, line) => sum + line.qty * line.unitPrice, 0) : 0;
      const ref = run ? refForService(trade, run, runTotal) : chooseRef(trade, stage);
      let subject = run ? `${run.title} ${ref.title}` : ref.title;

      // A won calculator lead's job is called after the work, like any other (see jobs.ts), so it is the work that must not repeat.
      let h = history(stage, index, count, source, ref, ref.title);
      // Since the connection dropped, a web form or an ad lead would have had to come through GoHighLevel: it was a call.
      if (DELIVERED_BY_GHL.has(source) && h.createdMs > reach.until) {
        source = takenDownAs(source);
        h = takenDown(h);
      }
      // Since the suspension paused the estimator, the homeowner called the office about the same work instead: a phone
      // lead with an estimate the office writes. Taken down like a web lead — the history stays (a second history() would
      // take a second won-job hint), dated in office hours.
      if (estimatorPaused && source === "calculator" && h.createdMs > reach.until) {
        source = "phone";
        run = undefined;
        subject = ref.title;
        h = takenDown(h);
      }
      const owner = rng.weighted(team.sellers, (seller) => {
        const specialty = team.sales.indexOf(seller.member);
        return seller.weight * (specialty >= 0 && specialty % trades.length === trades.indexOf(trade) ? 2.5 : 1);
      }).member;

      // Work only a household has done comes from a new referral when every returning customer left is a business.
      const comingBack = source === "repeat" ? returningFor(subject) : undefined;
      if (source === "repeat" && !comingBack) source = "referral";
      const customer =
        comingBack ?? customers.create({ createdMs: h.createdMs - rng.int(1, 4) * MINUTE, source, trade, commercial: rng.chance(0.07) && !HOME_ONLY.test(subject) });

      // The estimate this stage implies.
      const fromCalculator = source === "calculator";
      const quote: Quote | undefined = h.quote ?? (fromCalculator ? { status: "draft" } : undefined);
      let estimate: LeadDraft["estimate"];
      if (quote) {
        const composed = run ?? (fromCalculator ? composeLikeCalculator(trade, ref, metro.taxRate, rng) : composeForJobType(trade, ref, metro.taxRate, rng));
        const subtotal = composed.lines.reduce((sum, line) => (line.optional ? sum : sum + line.qty * line.unitPrice), 0);
        const discounted = !fromCalculator && ((stage === "negotiation" && rng.chance(0.5)) || (stage === "won" && rng.chance(0.3)));
        estimate = estimates.create({
          composed,
          lineIds: run?.lineIds,
          origin: fromCalculator ? "calculator" : "manual",
          status: quote.status,
          customer,
          trade,
          createdById: fromCalculator ? team.owner.id : owner.id,
          createdMs: fromCalculator ? h.createdMs : Math.max(h.createdMs + 30 * MINUTE, quote.createdMs ?? h.createdMs),
          sentMs: quote.sentMs,
          viewedMs: quote.viewedMs,
          decidedMs: quote.decidedMs,
          discount: discounted ? clamp(Math.round((subtotal * rng.float(0.02, 0.05)) / 50) * 50, 50, 750) : 0,
          floor: ref.type.priceFrom,
        });
      }

      const value = estimate
        ? Math.round(estimateTotals(estimate).total)
        : clamp(friendlyRound(ref.type.priceFrom + (ref.type.priceTo - ref.type.priceFrom) * rng.float(0.1, 0.8)), ref.type.priceFrom, ref.type.priceTo);

      // Notes: what the customer said, in the words of whoever took the call. A business has no spouse and no nursery,
      // and only a request from the website's form says it came through one.
      const business = customer.type === "commercial";
      const formed = source === "website" || source === "google_ads";
      const told = [...trade.profile.leadNotes, ...COMMON_LEAD_NOTES, ...(business ? BUSINESS_LEAD_NOTES : [])].filter(
        (line) => (!business || !HOME_LIFE.test(line.value)) && (formed || !WEB_FORM.test(line.value)),
      );
      const story = run ? `Built their own estimate in the price calculator.${run.answers ? ` ${run.answers}.` : ""}` : (phrases.pick(told, subject) ?? "");
      const tail = stage !== "lost" && rng.chance(run ? 0.6 : 0.4) ? tailDeck() : undefined;
      const notes = tail && !(business && HOME_LIFE.test(tail)) ? `${story} ${tail}` : story;

      const tags: string[] = [];
      if (source === "repeat") tags.push("Repeat customer");
      for (const [pattern, tag] of NOTE_TAGS) if (pattern.test(notes) && !tags.includes(tag)) tags.push(tag);
      if (h.fresh && source === "phone") tags.push("Urgent");
      if (tags.length < 2 && rng.chance(0.22)) {
        // Only tags that fit the work: no permit on a drain clearing, no HOA on a bathroom.
        const common = COMMON_LEAD_TAGS.filter((tag) => tag !== "Urgent" && (tag !== "Permit required" || trade.profile.permitted.test(ref.title)));
        const extra = rng.pick([...common, ...forSelling(trade.profile.leadTags, subject)]);
        if (!tags.includes(extra)) tags.push(extra);
      }
      if (value >= 8000 && !tags.includes("Financing") && tags.length < 2 && rng.chance(0.25)) tags.push("Financing");

      let priority: Priority = "medium";
      if (tags.includes("Urgent")) priority = "high";
      else if (value >= (bigTicket.get(trade) ?? Number.POSITIVE_INFINITY) && rng.chance(0.65)) priority = "high";
      else if ((h.stale || value < 1200 || tags.includes("Price shopping")) && rng.chance(0.6)) priority = "low";

      const action = nextAction(stage, h, source, ref.kind !== "project" && ref.type.priceTo < 1500);
      const lead: Lead = {
        id: "",
        companyId: ctx.company.id,
        customerId: customer.id,
        title: run ? run.title : ref.title,
        moduleId: trade.id,
        serviceCategory: ref.category.name,
        stage,
        order: 0,
        value,
        source,
        priority,
        ownerId: owner.id,
        createdAt: clock.iso(h.createdMs),
        updatedAt: clock.iso(h.updatedMs),
        stageEnteredAt: clock.iso(h.stageMs),
        nextAction: action ? { label: action.label, dueAt: clock.iso(action.dueMs) } : undefined,
        tags: tags.slice(0, 3),
        notes,
        lostReason: h.lostReason,
        ghlOpportunityId: rng.ghlId(),
      };

      drafts.push({
        lead,
        trade,
        ref,
        subject,
        customer,
        createdMs: h.createdMs,
        stageMs: h.stageMs,
        updatedMs: h.updatedMs,
        estimate,
        visit: h.visitDay === undefined ? undefined : { day: h.visitDay },
        jobHint: h.hint,
        fresh: h.fresh,
        stale: h.stale,
      });
    }
  });

  // Ids follow the order of generation, not of arrival: a lead keeps its id however the clock moves its timestamps.
  drafts.forEach((draft, index) => {
    draft.lead.id = `lead_${ctx.tag}_${String(index + 1).padStart(3, "0")}`;
  });
  return drafts;
}

/**
 * Settle what depended on the schedule and the estimate numbers: links, next
 * actions for visited leads, column order, and the recent history the feeds show.
 */
export function finishLeads(ctx: GenContext, drafts: LeadDraft[], customers: CustomerBook, team: Team, automations: AutomationBook): Lead[] {
  const { clock } = ctx;
  // Who took the call and put a lead on the board: the office answers the phone in turn — each office admin, then the
  // dispatcher (with one admin, the dispatcher takes two calls in three). The newest leads come first, so the admins,
  // whom the dispatcher's texts and bookings would otherwise crowd out of the feed, have a recent one in it.
  const desk = team.dispatchers[0] ?? team.owner;
  const admins = team.office.filter((member) => member.role === "admin" && member !== desk);
  const rota = admins.length === 1 ? [admins[0], desk, desk] : [...admins, desk];
  let turn = 0;
  const taker = (): string => rota[turn++ % rota.length].id;

  for (const draft of drafts) {
    const { lead, customer } = draft;
    if (draft.estimate) {
      lead.estimateId = draft.estimate.id;
      draft.estimate.leadId = lead.id;
    }

    if (lead.stage === "visit_scheduled") {
      const visit = draft.visit?.appointment;
      if (visit && visit.status === "completed") {
        const doneMs = Date.parse(visit.outcome?.completedAt ?? visit.end);
        draft.updatedMs = Math.max(draft.updatedMs, doneMs);
        lead.nextAction = {
          label: draft.estimate && draft.estimate.origin === "manual" ? "Finish and send the estimate" : "Send estimate",
          dueAt: clock.iso(clock.at(clock.shiftWorkdays(clock.dayOf(doneMs), 1), 12 * 60)),
        };
      } else if (visit && visit.status !== "cancelled" && visit.status !== "no_show") {
        lead.nextAction = { label: "Complete site visit", dueAt: visit.start };
      } else {
        lead.nextAction = { label: "Reschedule the site visit", dueAt: clock.iso(clock.at(clock.shiftWorkdays(0, 1), 10 * 60)) };
      }
      lead.updatedAt = clock.iso(draft.updatedMs);
    }
    customers.touch(customer.id, draft.updatedMs);

    /* ── recent history ── */
    const href = paths.app.lead(lead.id);
    const fromGhl = lead.source === "website" || lead.source === "google_ads" || lead.source === "facebook";
    const hands = lead.source === "calculator" || fromGhl ? undefined : taker();

    if (lead.source !== "repeat") {
      ctx.record({
        at: draft.createdMs - 20_000,
        sync: fromGhl
          ? { direction: "pull", entity: "contact", action: "Contact created", summary: `${customer.name} created in GoHighLevel`, detail: "WEBHOOK ContactCreate · 200", recordId: customer.id }
          : { direction: "push", entity: "contact", action: "Contact created", summary: `${customer.name} added as a contact`, detail: "POST /contacts · 201", recordId: customer.id },
      });
    }
    ctx.record({
      at: draft.createdMs,
      sync: fromGhl
        ? { direction: "pull", entity: "opportunity", action: "Opportunity created", summary: `New lead from ${customer.name}`, detail: "WEBHOOK OpportunityCreate · 200", recordId: lead.id, key: true }
        : { direction: "push", entity: "opportunity", action: "Opportunity created", summary: `New lead from ${customer.name}`, detail: "POST /opportunities · 201", recordId: lead.id, key: true },
      activity: {
        kind: "lead",
        actorId: hands,
        text: hands ? `added ${customer.name} as a new lead — ${lead.title}` : `New lead: ${customer.name} — ${lead.title}`,
        href,
      },
      notify:
        lead.stage === "new" && !draft.stale
          ? {
              kind: "lead",
              title: lead.source === "calculator" ? "New lead from the price calculator" : "New lead",
              body: `${customer.name} · ${lead.title} · ${money(lead.value)}`,
              href,
            }
          : undefined,
    });
    automations.fire("lead_created", draft.createdMs + 40_000, customer.name);

    const stage = STAGE_BY_ID[lead.stage];
    if (lead.stage === "contacted" || lead.stage === "negotiation" || (lead.stage === "lost" && draft.estimate?.status !== "declined")) {
      ctx.record({
        at: draft.stageMs,
        sync: {
          direction: "push",
          entity: "opportunity",
          action: "Stage updated",
          summary: `${customer.name} moved to ${stage.name}`,
          detail: `PUT /opportunities/${lead.ghlOpportunityId} · 200`,
          recordId: lead.id,
        },
        activity: { kind: "lead", actorId: lead.ownerId, text: `moved ${customer.name} to ${stage.name}`, href },
      });
    }
    if (lead.stage === "won" || lead.stage === "lost") {
      automations.fire("lead_stage_changed", draft.stageMs + 30_000, customer.name, { stage: lead.stage });
    }
    // A note or a changed detail after the stage move.
    if (draft.updatedMs > draft.stageMs + 5 * MINUTE && lead.stage !== "visit_scheduled" && lead.stage !== "estimate_sent") {
      ctx.record({
        at: draft.updatedMs,
        sync: {
          direction: "push",
          entity: "opportunity",
          action: "Opportunity updated",
          summary: `${customer.name}'s lead updated`,
          detail: `PUT /opportunities/${lead.ghlOpportunityId} · 200`,
          recordId: lead.id,
        },
      });
    }
  }

  // Column order: the card that entered a stage most recently sits on top.
  for (const [stage] of STAGE_SHARES) {
    drafts
      .filter((draft) => draft.lead.stage === stage)
      .sort((a, b) => b.stageMs - a.stageMs || a.lead.id.localeCompare(b.lead.id))
      .forEach((draft, index) => {
        draft.lead.order = index;
      });
  }

  return drafts.map((draft) => draft.lead).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * The three views of "what just happened": the GoHighLevel sync log, the
 * activity feed and the notification list. All three are cut from the same
 * recorded happenings, so a visit completed in the feed is the same visit in
 * the sync log, at the same minute.
 *
 * The sync log tells each company's story on purpose, because the workspace
 * header counts it as "N need review" (failed events + open conflicts):
 * - a live connection failed exactly `ghl.errors24h` times, all within the last
 *   24 hours (the admin console shows the same count), has one conflict waiting
 *   in the resolver and one change retrying on its own;
 * - a degraded one has its run of failures and three conflicts, and nothing has
 *   gone through since its last sync;
 * - a disconnected one queues every change made since the token stopped working,
 *   and the bell says so;
 * - one that never connected has no log at all.
 * Conflicts are real clashes over records in the workspace — a phone number, an
 * appointment time, an opportunity's value or stage changed on both sides —
 * with both values and both times, ready for a side-by-side resolver. Every
 * entry is about a record that already existed at its minute.
 */
import { paths } from "@/app/paths";
import { OPEN_STAGE_IDS, STAGE_BY_ID } from "@/data/pipeline";
import { estimateTotals } from "@/lib/estimate";
import { money } from "@/lib/format";
import type {
  ActivityItem,
  AppNotification,
  Appointment,
  Automation,
  Customer,
  Estimate,
  Lead,
  SyncConflict,
  SyncEntity,
  SyncEvent,
} from "@/types";
import { type Clock, DAY, HOUR, label, MINUTE, OFFICE_HOURS, WAKING_HOURS } from "./clock";
import type { GenContext, Happening, SyncSeed } from "./context";
import { ghlReach, lastTrafficOf } from "./ghl";
import { clamp, hashString, type Rng } from "./rng";

const LOG_WINDOW = 48 * HOUR;
const QUEUED_ERROR = "No active GoHighLevel connection — change queued for retry";
const ENTITIES: SyncEntity[] = ["contact", "opportunity", "appointment", "conversation", "workflow", "note", "estimate"];
/** Office minutes in any 24 hours, and the fewest there can be in 47. */
const OFFICE_DAY = OFFICE_HOURS.end - OFFICE_HOURS.start;
const TWO_OFFICE_DAYS = 2 * OFFICE_DAY - 90;
/** How long a record has been around before the log talks about it: nobody edits a contact in the minute it was created. */
const SETTLED = HOUR;

type Draft = Omit<SyncEvent, "id" | "companyId">;

/** The record an entry is about, spread into it only when there is one. */
const about = (recordId: string | undefined): Pick<SyncEvent, "recordId"> => (recordId === undefined ? {} : { recordId });

const HEARTBEAT: SyncSeed = {
  direction: "pull",
  entity: "contact",
  action: "Scheduled sync",
  summary: "Pulled the latest contacts, opportunities and appointments",
  detail: "GET /contacts · GET /opportunities/search · GET /calendars/events · 200",
};

export interface SyncLogInputs {
  ctx: GenContext;
  customers: Customer[];
  /** The pipeline: conflicts and failures over an opportunity are about one of these leads. */
  leads: Lead[];
  appointments: Appointment[];
  estimates: Estimate[];
  /** A workflow that is switched on (the visit reminder), for the log's workflow entries. */
  workflow?: Pick<Automation, "id" | "ghlWorkflowName">;
}

/** `count` of `items` (oldest first) at even steps back from the newest, still oldest first. */
function evenly<T>(items: readonly T[], count: number): T[] {
  if (count >= items.length) return [...items];
  return Array.from({ length: Math.max(0, count) }, (_, i) => items[items.length - 1 - Math.floor((i * items.length) / count)]).reverse();
}

/** The moment `minutes` of office time before `from`: evenings and nights are skipped. */
function officeBefore(clock: Clock, from: number, minutes: number): number {
  let day = clock.dayOf(from);
  let cursor = Math.min(clock.minutesOf(from), OFFICE_HOURS.end);
  if (cursor < OFFICE_HOURS.start) {
    day -= 1;
    cursor = OFFICE_HOURS.end;
  }
  let left = Math.max(0, minutes);
  for (;;) {
    const room = cursor - OFFICE_HOURS.start;
    if (left <= room) return clock.at(day, cursor - left);
    left -= room;
    day -= 1;
    cursor = OFFICE_HOURS.end;
  }
}

/* ── What goes wrong, and with whom ────────────────────────────────────── */

/** The records trouble can be about, and the stream that decides what goes wrong with whom. */
interface Trouble {
  ctx: GenContext;
  issues: Rng;
  customers: Customer[];
  /** Residential customers: the people texts go to. */
  people: Customer[];
  leads: Lead[];
  appointments: Appointment[];
  estimates: Estimate[];
  /** Whether a customer, lead or estimate (by id) had been around for `margin` by `at`. */
  existed: (id: string, at: number, margin?: number) => boolean;
  /** Customers some trouble is already about. A conflict never shares one; anything else picks someone new while it can. */
  seen: Set<string>;
  /** GoHighLevel's webhooks are failing, so its side of a clash can be hours old. */
  degraded: boolean;
  latency: number;
  duration: () => number;
}

/** One of `pool`, someone no other trouble is about yet if there is such a one. */
function pickFresh<T>(t: Trouble, pool: readonly T[], customerId: (item: T) => string): T | undefined {
  if (pool.length === 0) return undefined;
  const fresh = pool.filter((item) => !t.seen.has(customerId(item)));
  const item = t.issues.pick(fresh.length > 0 ? fresh : pool);
  t.seen.add(customerId(item));
  return item;
}

type ClashKind = "phone" | "start" | "value" | "stage";
/** A company's clashes start at a kind that rotates with its id, so across the platform every kind is on show. */
const CLASH_KINDS: ClashKind[] = ["start", "value", "stage", "phone"];

/** One field changed on both sides since it last synced, found when the app pushed its own change. */
interface Clash {
  at: number;
  customerId: string;
  entity: SyncEntity;
  /** The record that changed on both sides: the customer, the appointment or the lead. */
  recordId: string;
  /** The GoHighLevel record the push went to: "/contacts/<id>". */
  endpoint: string;
  summary: string;
  conflict: SyncConflict;
  /** How the feed puts it, after "Sync conflict: ". */
  feed: string;
  /** How the bell puts it. */
  notice: string;
  /** The push that ran into the clash, which therefore never went through. */
  replaces?: Pick<SyncSeed, "action" | "summary">;
}

/**
 * A conflict of one kind, about a customer no other trouble is about.
 * @param slot how many conflicts came before it — a conflict that is not tied to a
 *   change of its record's own is placed by it, spread over the last two office days
 */
function buildClash(kind: ClashKind, t: Trouble, slot: number): Clash | undefined {
  const { ctx, issues } = t;
  const { clock } = ctx;
  const customerOf = (id: string): Customer | undefined => t.customers.find((c) => c.id === id && !t.seen.has(id));
  // A clash over a record's own recorded change sits where that change does, as long as the log still covers it.
  const recent = (ms: number): boolean => ms <= clock.nowMs - 5 * MINUTE && clock.nowMs - ms <= LOG_WINDOW - 2 * HOUR;
  const looseAt = (): number => clock.activeAgo(issues.int(45 + slot * 380, 400 + slot * 380), OFFICE_HOURS);
  // Both sides edit a customer the business has known for a while, never one who signed up minutes before.
  const known = (customerId: string, at: number): boolean => !t.seen.has(customerId) && t.existed(customerId, at, 3 * HOUR);
  /**
   * GoHighLevel's side changed first, by someone who was up by then. While its webhooks fail,
   * that change can be hours old before the app's push runs into it.
   */
  const ghlFirst = (appMs: number, notBefore: number): string => {
    const gap = (t.degraded ? issues.int(35, 190) : issues.int(4, 28)) * MINUTE;
    const floor = Math.max(clock.at(clock.dayOf(appMs), WAKING_HOURS.start), notBefore + MINUTE);
    const ms = appMs - gap >= floor ? appMs - gap : floor + (appMs - floor) * issues.float(0.2, 0.7);
    return clock.iso(Math.round(Math.min(appMs - 30_000, ms) / 1000) * 1000);
  };
  const stamp = (ms: number): string => `${label.day(ms)} · ${label.time(ms)}`;
  const upcoming = (a: Appointment): boolean => (a.status === "scheduled" || a.status === "confirmed") && clock.dayOf(Date.parse(a.start)) >= 1;

  switch (kind) {
    case "phone": {
      const at = looseAt();
      // Someone the crew has to reach soon: a customer with a visit on the calendar.
      const booked = new Set(t.appointments.filter(upcoming).map((a) => a.customerId));
      const pool = t.people.filter((c) => booked.has(c.id) && known(c.id, at));
      const customer = pool.length > 0 ? issues.pick(pool) : undefined;
      const area = customer ? /^\(\d{3}\)/.exec(customer.phone)?.[0] : undefined;
      if (!customer || !area) return undefined;
      // The number typed into GoHighLevel: another fictional 555-01xx line in the same area code that nobody here has.
      const inUse = new Set([...t.customers.map((c) => c.phone), ctx.company.phone]);
      const free = Array.from({ length: 100 }, (_, n) => `${area} 555-${String(100 + n).padStart(4, "0")}`).filter((phone) => !inUse.has(phone));
      if (free.length === 0) return undefined;
      const appMs = at - issues.int(3, 40) * 1000;
      return {
        at,
        customerId: customer.id,
        entity: "contact",
        recordId: customer.id,
        endpoint: `/contacts/${customer.ghlContactId}`,
        summary: `${customer.name}'s phone number was changed in both the app and GoHighLevel`,
        conflict: {
          field: "Phone",
          appValue: customer.phone,
          ghlValue: issues.pick(free),
          appUpdatedAt: clock.iso(appMs),
          ghlUpdatedAt: ghlFirst(appMs, Date.parse(customer.createdAt)),
        },
        feed: `${customer.name}'s phone number was changed in both systems`,
        notice: `${customer.name}'s phone number differs between the app and GoHighLevel.`,
      };
    }
    case "start": {
      const at = looseAt();
      // A visit that was on the calendar by then: its customer and its lead are older than the clash.
      const pool = t.appointments.filter(
        (a) => a.type !== "job" && upcoming(a) && known(a.customerId, at) && (a.leadId === undefined || t.existed(a.leadId, at, 3 * HOUR)),
      );
      if (pool.length === 0) return undefined;
      // Sales visits first: that is where a salesperson and a homeowner end up waiting for each other.
      const visit = issues.weighted(pool, (a) => (a.type === "site_visit" ? 3 : 1));
      const customer = customerOf(visit.customerId);
      if (!customer) return undefined;
      const start = Date.parse(visit.start);
      const day = clock.dayOf(start);
      const minutes = clock.minutesOf(start);
      // The customer picked another time from the GoHighLevel booking link: two hours off, or the next working day.
      const theirs = issues.chance(0.6) ? clock.at(day, minutes + (minutes >= 13 * 60 ? -120 : 120)) : clock.at(clock.shiftWorkdays(day, 1), minutes);
      const appMs = at - issues.int(3, 40) * 1000;
      return {
        at,
        customerId: customer.id,
        entity: "appointment",
        recordId: visit.id,
        endpoint: `/calendars/events/appointments/${visit.ghlAppointmentId}`,
        summary: `${visit.title} for ${customer.name} was rescheduled in both the app and GoHighLevel`,
        conflict: {
          field: "Start time",
          appValue: stamp(start),
          ghlValue: stamp(theirs),
          appUpdatedAt: clock.iso(appMs),
          ghlUpdatedAt: ghlFirst(appMs, Date.parse(customer.createdAt)),
        },
        feed: `${visit.title} for ${customer.name} has two different start times`,
        notice: `${visit.title} for ${customer.name} starts at a different time in GoHighLevel.`,
      };
    }
    case "value": {
      // An estimate that went out recently on an open lead: sending it pushed its total to the opportunity.
      const pool = t.estimates.flatMap((estimate) => {
        const lead = t.leads.find((l) => l.id === estimate.leadId && (l.stage === "estimate_sent" || l.stage === "negotiation"));
        const total = Math.round(estimateTotals(estimate).total);
        const sentMs = estimate.sentAt ? Date.parse(estimate.sentAt) : Number.NaN;
        const open = estimate.status === "sent" || estimate.status === "viewed";
        return lead && open && recent(sentMs) && total >= 500 && known(estimate.customerId, sentMs) ? [{ estimate, lead, total, sentMs }] : [];
      });
      if (pool.length === 0) return undefined;
      const { estimate, lead, total, sentMs } = issues.weighted(pool, (entry) => (entry.total >= 2500 ? 3 : 1));
      const customer = customerOf(estimate.customerId);
      if (!customer) return undefined;
      // The price agreed on the phone, typed into GoHighLevel by hand: a few percent under the estimate, on a round number.
      const step = total >= 20_000 ? 500 : total >= 5_000 ? 100 : total >= 1_000 ? 50 : 25;
      const rounded = Math.round((total * (1 - issues.float(0.03, 0.07))) / step) * step;
      const agreed = rounded < total ? rounded : rounded - step;
      return {
        at: sentMs + issues.int(4, 40) * 1000,
        customerId: customer.id,
        entity: "opportunity",
        recordId: lead.id,
        endpoint: `/opportunities/${lead.ghlOpportunityId}`,
        summary: `The opportunity value for ${customer.name}'s estimate ${estimate.number} was changed in both the app and GoHighLevel`,
        conflict: {
          field: "Opportunity value",
          appValue: money(total),
          ghlValue: money(agreed),
          appUpdatedAt: clock.iso(sentMs),
          ghlUpdatedAt: ghlFirst(sentMs, Date.parse(customer.createdAt)),
        },
        feed: `${customer.name}'s opportunity value differs between the app and GoHighLevel`,
        notice: `${customer.name}'s opportunity is worth ${money(total)} in the app and ${money(agreed)} in GoHighLevel.`,
        // Sending the estimate is the push that ran into GoHighLevel's value.
        replaces: { action: "Estimate sent", summary: `Estimate ${estimate.number} sent to ${customer.name}` },
      };
    }
    case "stage": {
      // A card moved in the last two days: that move is the app's side of the clash.
      const pool = t.leads.filter(
        (l) => (l.stage === "negotiation" || l.stage === "contacted") && recent(Date.parse(l.stageEnteredAt)) && known(l.customerId, Date.parse(l.stageEnteredAt)),
      );
      if (pool.length === 0) return undefined;
      const lead = issues.weighted(pool, (l) => (l.stage === "negotiation" ? 3 : 1));
      const customer = customerOf(lead.customerId);
      if (!customer) return undefined;
      const here = STAGE_BY_ID[lead.stage];
      // Whoever took the customer's call closed it out in GoHighLevel: won after a negotiation, lost before anyone quoted.
      const there = STAGE_BY_ID[lead.stage === "negotiation" ? "won" : "lost"];
      const appMs = Date.parse(lead.stageEnteredAt);
      return {
        at: appMs + issues.int(4, 40) * 1000,
        customerId: customer.id,
        entity: "opportunity",
        recordId: lead.id,
        endpoint: `/opportunities/${lead.ghlOpportunityId}`,
        summary: `${customer.name}'s “${lead.title}” opportunity was moved to different stages in the app and GoHighLevel`,
        conflict: {
          field: "Pipeline stage",
          appValue: here.name,
          ghlValue: there.ghlStageName,
          appUpdatedAt: clock.iso(appMs),
          ghlUpdatedAt: ghlFirst(appMs, Date.parse(lead.createdAt)),
        },
        feed: `${customer.name} is in ${here.name} here and ${there.ghlStageName} in GoHighLevel`,
        notice: `${customer.name} is in ${here.name} in the app but ${there.ghlStageName} in GoHighLevel.`,
        // The stage move ran into the conflict instead of going through.
        replaces: { action: "Stage updated", summary: `${customer.name} moved to ${here.name}` },
      };
    }
  }
}

type FailureKind = "slot" | "duplicate" | "missing" | "webhook" | "unavailable" | "timeout";
/** What a healthy connection runs into now and then: GoHighLevel refusing one particular change. */
const HEALTHY_FAILURES: FailureKind[] = ["slot", "duplicate", "missing"];
/** What a degraded one runs into all day: GoHighLevel not answering, or not delivering. */
const DEGRADED_FAILURES: FailureKind[] = ["webhook", "unavailable", "timeout"];

const MISSED_WEBHOOKS: { entity: SyncEntity; event: string; what: (who: string) => string }[] = [
  { entity: "contact", event: "ContactUpdate", what: (who) => `A change to ${who}'s contact in GoHighLevel did not reach the app` },
  { entity: "opportunity", event: "OpportunityStageUpdate", what: (who) => `A stage change for ${who} in GoHighLevel did not reach the app` },
  { entity: "appointment", event: "AppointmentUpdate", what: (who) => `A change to ${who}'s appointment in GoHighLevel did not reach the app` },
  { entity: "conversation", event: "InboundMessage", what: (who) => `A text from ${who} did not reach the app` },
];

/** For a workspace with nothing to be about: the scheduled pull itself failed. */
const PULL_FAILED: Omit<Draft, "at" | "status" | "durationMs"> = {
  direction: "pull",
  entity: "contact",
  action: "Scheduled sync failed",
  summary: "The scheduled sync could not reach GoHighLevel",
  detail: "GET /contacts · 502",
  error: "502 Bad Gateway — GoHighLevel did not answer; the next scheduled sync will try again",
};

/** One failed event of a kind at `at`, about a record that existed by then. */
function buildFailure(kind: FailureKind, t: Trouble, index: number, at: number): Omit<Draft, "at" | "status"> {
  const { ctx, issues } = t;
  const customerOf = (id: string): Customer | undefined => t.customers.find((c) => c.id === id);
  const someone = (): Customer | undefined => pickFresh(t, t.people.filter((c) => t.existed(c.id, at)), (c) => c.id);
  /** An open lead; a quoted one is waiting on an estimate the customer had by then. */
  const openLead = (quoted: boolean): Lead | undefined =>
    pickFresh(
      t,
      t.leads.filter((l) => {
        if (!t.existed(l.id, at)) return false;
        if (!quoted) return OPEN_STAGE_IDS.includes(l.stage);
        const sentAt = t.estimates.find((e) => e.id === l.estimateId)?.sentAt;
        return (l.stage === "estimate_sent" || l.stage === "negotiation") && sentAt !== undefined && Date.parse(sentAt) <= at;
      }),
      (l) => l.customerId,
    );

  switch (kind) {
    case "slot": {
      // Visits are what customers book on the GoHighLevel calendar, sales visits most of all; crews' job days are not.
      const visits = t.appointments.filter(
        (a) =>
          a.type !== "job" &&
          (a.status === "scheduled" || a.status === "confirmed") &&
          ctx.clock.dayOf(Date.parse(a.start)) >= 1 &&
          t.existed(a.customerId, at) &&
          (a.leadId === undefined || t.existed(a.leadId, at)),
      );
      const sales = visits.filter((a) => a.type === "site_visit");
      const visit = pickFresh(t, sales.length > 0 ? sales : visits, (a) => a.customerId);
      const customer = visit ? customerOf(visit.customerId) : undefined;
      if (!visit || !customer) break;
      return {
        direction: "push",
        entity: "appointment",
        action: "Appointment update failed",
        summary: `${visit.title} for ${customer.name} could not be moved in GoHighLevel`,
        recordId: visit.id,
        detail: `PUT /calendars/events/appointments/${visit.ghlAppointmentId} · 400`,
        durationMs: t.duration(),
        error: `400 Bad Request — the new slot is no longer available on the “${ctx.company.ghl.calendarName}” calendar`,
      };
    }
    case "duplicate": {
      const customer = someone();
      if (!customer) break;
      return {
        direction: "push",
        entity: "contact",
        action: "Contact update failed",
        summary: `${customer.name}'s email could not be updated in GoHighLevel`,
        recordId: customer.id,
        detail: `PUT /contacts/${customer.ghlContactId} · 400`,
        durationMs: t.duration(),
        error: `400 Bad Request — ${customer.email} already belongs to another contact, and this location does not allow duplicates`,
      };
    }
    case "missing": {
      const lead = openLead(true);
      const estimate = lead ? t.estimates.find((e) => e.id === lead.estimateId) : undefined;
      const customer = lead ? customerOf(lead.customerId) : undefined;
      if (!lead || !estimate || !customer) break;
      return {
        direction: "push",
        entity: "opportunity",
        action: "Opportunity update failed",
        summary: `Estimate ${estimate.number} could not be synced to ${customer.name}'s opportunity`,
        recordId: lead.id,
        detail: `PUT /opportunities/${lead.ghlOpportunityId} · 404`,
        durationMs: t.duration(),
        error: "404 Not Found — the opportunity was deleted in GoHighLevel",
      };
    }
    case "webhook": {
      const miss = MISSED_WEBHOOKS[index % MISSED_WEBHOOKS.length];
      const customer = someone();
      if (!customer) break;
      // What the lost change was to: the customer's opportunity or visit when it was about one (if they have one), else the customer.
      const record =
        miss.entity === "opportunity"
          ? t.leads.find((l) => l.customerId === customer.id)?.id
          : miss.entity === "appointment"
            ? t.appointments.find((a) => a.customerId === customer.id)?.id
            : customer.id;
      return {
        direction: "pull",
        entity: miss.entity,
        action: "Webhook timed out",
        summary: miss.what(customer.name),
        ...about(record),
        detail: `WEBHOOK ${miss.event} · timeout`,
        durationMs: 10_000,
        error: "GoHighLevel gave up after 10 s — its webhooks are not getting through",
      };
    }
    case "unavailable": {
      const lead = openLead(false);
      const customer = lead ? customerOf(lead.customerId) : undefined;
      if (!lead || !customer) break;
      return {
        direction: "push",
        entity: "opportunity",
        action: "Opportunity update failed",
        summary: `An update to ${customer.name}'s opportunity did not reach GoHighLevel`,
        recordId: lead.id,
        detail: `PUT /opportunities/${lead.ghlOpportunityId} · 503`,
        durationMs: Math.round(t.latency * issues.float(3, 6)),
        error: "503 Service Unavailable — GoHighLevel did not accept the request",
      };
    }
    case "timeout": {
      const customer = someone();
      if (!customer) break;
      return {
        direction: "push",
        entity: "conversation",
        action: "Message not sent",
        summary: `A text to ${customer.name} could not be handed to GoHighLevel`,
        recordId: customer.id,
        detail: "POST /conversations/messages · timeout",
        durationMs: 10_000,
        error: "Request timed out after 10 s",
      };
    }
  }
  return { ...PULL_FAILED, durationMs: t.duration() };
}

/* ── The log ───────────────────────────────────────────────────────────── */

/**
 * The two-way sync log, newest first.
 * - never connected: empty
 * - disconnected: a run of successes up to the last sync, then everything since queued
 * - connected / degraded: the last 48 hours, with the conflicts and failures a real log has
 */
export function buildSyncLog({ ctx, customers, leads, appointments, estimates, workflow }: SyncLogInputs): SyncEvent[] {
  const { clock, company, volumes } = ctx;
  const { ghl } = company;
  const integrations = paths.app.settingsTab("integrations");
  if (ghl.status === "pending") {
    // Nothing has ever synced. Texts, emails and workflows all wait on the connection, so the bell keeps it in view:
    // raised again each morning.
    ctx.record({
      at: clock.at(clock.nowMinutes >= 8 * 60 + 2 ? 0 : -1, 8 * 60 + 2),
      notify: { kind: "sync", title: "Connect GoHighLevel", body: "Texts, emails and workflows start once your GoHighLevel sub-account is connected.", href: integrations },
    });
    return [];
  }

  // Timings and filler traffic may differ from hour to hour; what is wrong (and with whom) is drawn from its own stream and stays put.
  const rng = ctx.rng("sync");
  const issues = ctx.rng("sync/issues");
  const target = volumes.syncEvents;
  const latency = ghl.avgLatencyMs > 0 ? ghl.avgLatencyMs : 240;
  const duration = (): number => Math.round(latency * rng.float(0.45, 1.9));
  const officeAgo = (from: Rng, min: number, max: number): number => clock.activeAgo(from.int(min, Math.max(min, max)), OFFICE_HOURS);
  const born = new Map([...customers, ...leads, ...estimates].map((record): [string, number] => [record.id, Date.parse(record.createdAt)]));
  const existed = (id: string, at: number, margin = SETTLED): boolean => (born.get(id) ?? Number.POSITIVE_INFINITY) <= at - margin;

  /** Changes that arrive on their own at `at`, about someone the business already had: an edit in GoHighLevel, a receipt, a reminder. */
  const background = (entity: SyncEntity, at: number): SyncSeed => {
    const known = customers.filter((c) => existed(c.id, at));
    if (known.length === 0) return HEARTBEAT;
    const nameOf = (customerId: string | undefined): string | undefined => known.find((c) => c.id === customerId)?.name;
    const any = <T>(pool: readonly T[]): T | undefined => (pool.length > 0 ? rng.pick(pool) : undefined);
    /** Visits that were booked by then and come up within `span` of it: what a confirmation or a reminder is about. */
    const ahead = (span: number): Appointment[] =>
      appointments.filter((a) => {
        const start = Date.parse(a.start);
        const live = a.status !== "cancelled" && a.status !== "no_show";
        return live && start > at + HOUR && start <= at + span && existed(a.customerId, at) && (a.leadId === undefined || existed(a.leadId, at));
      });
    switch (entity) {
      case "opportunity": {
        const lead = any(leads.filter((l) => existed(l.id, at)));
        const who = lead && nameOf(lead.customerId);
        if (lead && who) {
          return { direction: "pull", entity, action: "Opportunity updated", summary: `${who}'s opportunity updated in GoHighLevel`, detail: "WEBHOOK OpportunityUpdate · 200", recordId: lead.id };
        }
        break;
      }
      case "appointment": {
        const visit = any(ahead(7 * DAY));
        const who = nameOf(visit?.customerId);
        if (visit && who) {
          return { direction: "pull", entity, action: "Appointment confirmed", summary: `${who} confirmed an upcoming appointment`, detail: "WEBHOOK AppointmentUpdate · 200", recordId: visit.id };
        }
        break;
      }
      case "workflow": {
        // The reminder workflow texts the day before a visit.
        const who = workflow ? nameOf(any(ahead(26 * HOUR))?.customerId) : undefined;
        if (workflow && who) {
          return {
            direction: "push",
            entity,
            action: "Workflow triggered",
            summary: `“${workflow.ghlWorkflowName}” started for ${who}`,
            detail: "POST /contacts/:id/workflow/:workflowId · 200",
            recordId: workflow.id,
          };
        }
        break;
      }
      case "conversation": {
        const person = any(known.filter((c) => c.type === "residential"));
        if (person) {
          return { direction: "pull", entity, action: "Message status", summary: `Delivery receipt for the last text to ${person.name}`, detail: "WEBHOOK OutboundMessage · 200", recordId: person.id };
        }
        break;
      }
      case "note": {
        const who = rng.pick(known);
        return { direction: "pull", entity, action: "Note added", summary: `Call note added to ${who.name} in GoHighLevel`, detail: "WEBHOOK NoteCreate · 200", recordId: who.id };
      }
      case "estimate": {
        // One written in the two weeks before: its total and link go to the opportunity's custom fields.
        const estimate = any(estimates.filter((e) => existed(e.id, at) && Date.parse(e.createdAt) >= at - 14 * DAY));
        const who = estimate && nameOf(estimate.customerId);
        if (estimate && who) {
          return {
            direction: "push",
            entity,
            action: "Estimate synced",
            summary: `Estimate ${estimate.number} for ${who} synced to the opportunity`,
            detail: "POST /opportunities/:id/custom-fields · 200",
            recordId: estimate.id,
          };
        }
        break;
      }
      case "contact":
        break;
    }
    // Otherwise a contact changed: edited in GoHighLevel, edited here, or given one of the tags it carries.
    const who = rng.pick(known);
    const changes: SyncSeed[] = [
      { direction: "pull", entity: "contact", action: "Contact updated", summary: `${who.name}'s email updated in GoHighLevel`, detail: "WEBHOOK ContactUpdate · 200", recordId: who.id },
      { direction: "push", entity: "contact", action: "Contact updated", summary: `${who.name}'s details updated`, detail: `PUT /contacts/${who.ghlContactId} · 200`, recordId: who.id },
    ];
    if (who.tags.length > 0) {
      changes.push({ direction: "pull", entity: "contact", action: "Tag added", summary: `Tag “${rng.pick(who.tags)}” added to ${who.name}`, detail: "WEBHOOK ContactTagUpdate · 200", recordId: who.id });
    }
    return rng.pick(changes);
  };

  const seeds = ctx.happenings
    .filter((h): h is Happening & { sync: SyncSeed } => h.sync !== undefined && clock.nowMs - h.at <= LOG_WINDOW - 20 * MINUTE)
    .sort((a, b) => a.at - b.at);
  const ok = (at: number, seed: SyncSeed): Draft => ({
    at: clock.iso(at),
    direction: seed.direction,
    entity: seed.entity,
    action: seed.action,
    summary: seed.summary,
    ...about(seed.recordId),
    detail: seed.detail,
    status: "success",
    durationMs: duration(),
  });
  /** Keep the important entries, one of every entity, and an even spread of the rest. */
  const thin = <T extends { sync: SyncSeed }>(items: T[], limit: number): T[] => {
    if (items.length <= limit) return items;
    const keep = new Set(items.filter((item) => item.sync.key));
    for (const entity of ENTITIES) {
      const sample = items.find((item) => item.sync.entity === entity);
      if (sample) keep.add(sample);
    }
    const rest = items.filter((item) => !keep.has(item));
    const room = Math.max(0, limit - keep.size);
    for (let i = 0; i < room; i += 1) keep.add(rest[Math.floor((i * rest.length) / room)]);
    return items.filter((item) => keep.has(item));
  };

  const drafts: Draft[] = [];

  if (ghl.status === "disconnected") {
    const cut = ghlReach(company, clock.nowMs).cut ?? clock.nowMs - 12 * DAY;
    // Before the cut: an ordinary day and a half of traffic, in office hours — the inbox's own last exchanges among it.
    const before = Math.round(target * 0.35);
    const since = officeBefore(clock, cut, 1.5 * OFFICE_DAY);
    const inOffice = (at: number): boolean => clock.minutesOf(at) >= OFFICE_HOURS.start && clock.minutesOf(at) <= OFFICE_HOURS.end;
    const exchanges = lastTrafficOf(ctx)
      .filter((t) => t.at >= since && t.at < cut && inOffice(t.at))
      .sort((a, b) => a.at - b.at);
    const inbox = exchanges.slice(Math.max(0, exchanges.length - Math.floor(before / 3)));
    drafts.push(ok(cut, HEARTBEAT), ...inbox.map((t) => ok(t.at, t.sync)));
    // A delivery receipt is for a text the frozen inbox shows going out shortly before.
    const receipt = (at: number): SyncSeed => {
      const sent = lastTrafficOf(ctx)
        .filter((t) => t.sync.summary.startsWith("SMS sent to ") && t.at < at && t.at >= at - 3 * HOUR)
        .sort((a, b) => b.at - a.at)[0];
      if (!sent) return background("note", at);
      return {
        direction: "pull",
        entity: "conversation",
        action: "Message status",
        summary: `Delivery receipt for the last text to ${sent.sync.summary.slice("SMS sent to ".length)}`,
        detail: "WEBHOOK OutboundMessage · 200",
        recordId: sent.sync.recordId,
      };
    };
    const filler = before - inbox.length;
    for (let i = 1; i < filler; i += 1) {
      const at = officeBefore(clock, cut, ((i + rng.float(0.1, 0.9)) / filler) * 1.5 * OFFICE_DAY);
      const entity = ENTITIES[i % ENTITIES.length];
      drafts.push(ok(at, i % 9 === 4 ? HEARTBEAT : entity === "conversation" ? receipt(at) : background(entity, at)));
    }
    const lost = cut + issues.int(14, 40) * MINUTE;
    drafts.push({
      at: clock.iso(lost),
      direction: "pull",
      entity: "contact",
      action: "Connection lost",
      summary: "GoHighLevel rejected the integration token",
      detail: "GET /contacts · 401",
      status: "failed",
      durationMs: duration(),
      error: "401 Unauthorized — the private integration token is no longer valid",
    });
    // Since then, every change made in the app has been queued: an even spread of them, from the cut up to now. The texts
    // the office sent anyway are all there: the inbox shows each of them as failed.
    const changes = ctx.happenings
      .filter((h): h is Happening & { sync: SyncSeed } => h.sync !== undefined && h.at > lost && h.sync.direction === "push" && h.sync.entity !== "workflow")
      .sort((a, b) => a.at - b.at);
    const unsent = (h: { sync: SyncSeed }): boolean => h.sync.entity === "conversation" && h.sync.key === true;
    const texts = changes.filter(unsent);
    const queued = [...texts, ...evenly(changes.filter((h) => !unsent(h)), target - before - 1 - texts.length)].sort((a, b) => a.at - b.at);
    for (const { at, sync } of queued) {
      drafts.push({
        at: clock.iso(at),
        direction: "push",
        entity: sync.entity,
        action: sync.action,
        summary: sync.summary,
        ...about(sync.recordId),
        detail: sync.detail.replace(/· \d+$/, "· queued"),
        status: "failed",
        durationMs: 0,
        error: QUEUED_ERROR,
      });
    }
    // The bell raises it again with every change that has to wait, so it stays the newest thing in its sync section.
    ctx.record({
      at: Math.min(clock.nowMs - MINUTE, (queued[queued.length - 1]?.at ?? lost) + 2 * MINUTE),
      notify: {
        kind: "sync",
        title: "GoHighLevel is disconnected",
        body: `Nothing has synced since ${label.day(cut)}. New changes are queued until it is reconnected.`,
        href: integrations,
      },
    });
  } else {
    const degraded = ghl.status === "degraded";
    // A live connection synced minutes ago. If its stored timestamp is older than that can be, keep a short lag rather than a stale log.
    const lag = ghl.lastSyncAt ? clock.nowMs - Date.parse(ghl.lastSyncAt) : 2 * MINUTE;
    const lastSync = clock.nowMs - clamp(lag, 30_000, degraded ? 3 * HOUR : 15 * MINUTE);
    const people = customers.filter((c) => c.type === "residential");
    const trouble: Trouble = { ctx, issues, customers, people, leads, appointments, estimates, existed, seen: new Set(), degraded, latency, duration };
    const wrong: Draft[] = [];

    /* ── conflicts: one waiting in the resolver, three while GoHighLevel's webhooks fail ── */
    const clashes: Clash[] = [];
    const first = hashString(company.id) % CLASH_KINDS.length;
    // Every kind gets a turn, twice if need be, so a kind with nothing to be about leaves its place to the next.
    for (let turn = 0; clashes.length < (degraded ? 3 : 1) && turn < 2 * CLASH_KINDS.length; turn += 1) {
      const clash = buildClash(CLASH_KINDS[(first + turn) % CLASH_KINDS.length], trouble, clashes.length);
      if (!clash) continue;
      clashes.push(clash);
      trouble.seen.add(clash.customerId);
      wrong.push({
        at: clock.iso(clash.at),
        direction: "push",
        entity: clash.entity,
        action: "Conflict detected",
        summary: clash.summary,
        recordId: clash.recordId,
        detail: `PUT ${clash.endpoint} · 409`,
        status: "conflict",
        durationMs: duration(),
        conflict: clash.conflict,
      });
      ctx.record({
        at: clash.at,
        activity: { kind: "sync", text: `Sync conflict: ${clash.feed}`, href: integrations },
        notify: { kind: "sync", title: "Sync conflict needs review", body: clash.notice, href: integrations },
      });
    }

    /* ── failures: exactly the admin console's 24-hour error count, all inside those 24 hours ── */
    const failing = degraded ? DEGRADED_FAILURES : issues.shuffle(HEALTHY_FAILURES);
    const failedAt: number[] = [];
    for (let i = 0; i < ghl.errors24h; i += 1) {
      // (The floor only matters on the night clocks go back, when 24 office hours span 25 real ones.)
      const at = Math.max(officeAgo(issues, 8, OFFICE_DAY - 20), clock.nowMs - DAY + 15 * MINUTE);
      const failure = buildFailure(failing[i % failing.length], trouble, i, at);
      failedAt.push(at);
      wrong.push({ ...failure, at: clock.iso(at), status: "failed" });
      if (!degraded) {
        ctx.record({
          at: at + 2_000,
          notify: { kind: "sync", title: "A change did not sync", body: `${failure.summary}. Open the sync log to retry it.`, href: integrations },
        });
      }
    }
    if (degraded && failedAt.length > 0) {
      // The alert is raised again with every new failure, so it is the newest thing in the bell's sync section.
      ctx.record({
        at: Math.min(clock.nowMs - MINUTE, Math.max(...failedAt, ...clashes.map((clash) => clash.at)) + 2 * MINUTE),
        notify: {
          kind: "sync",
          title: "GoHighLevel sync is degraded",
          body: `Webhooks are timing out, and ${failedAt.length} changes did not sync in the last 24 hours.`,
          href: integrations,
        },
      });
    }

    /* ── and one change that is retrying on its own ── */
    // In a minute of its own: a burst (a new lead's contact, opportunity, estimate and workflow) can already fill one.
    const minuteOf = (at: number): number => Math.floor(at / MINUTE);
    const taken = new Set([...seeds.map((s) => minuteOf(s.at)), ...wrong.map((w) => minuteOf(Date.parse(w.at)))]);
    let retryAt = officeAgo(issues, 3, 40);
    for (let step = 0; step < 15 && taken.has(minuteOf(retryAt)); step += 1) retryAt -= MINUTE;
    const waiting = pickFresh(trouble, people.filter((c) => existed(c.id, retryAt)), (c) => c.id);
    wrong.push({
      at: clock.iso(retryAt),
      direction: "push",
      entity: "conversation",
      action: "Message queued",
      summary: `A text to ${waiting?.name ?? "a customer"} is waiting to be sent`,
      ...about(waiting?.id),
      detail: "POST /conversations/messages · 429",
      status: "retrying",
      durationMs: duration(),
      error: "429 Too Many Requests — rate limit reached, retry 2 of 5 is scheduled",
    });

    /* ── everything that went through: what happened before the last sync (anything newer is still on its way) ── */
    const replaced = clashes.flatMap((clash) => (clash.replaces ? [clash.replaces] : []));
    const synced = seeds.filter((s) => s.at < lastSync - 5_000 && !replaced.some((r) => r.action === s.sync.action && r.summary === s.sync.summary));
    // A degraded connection still moves most of its traffic: what went through stays at least twice what did not.
    const successes = Math.max(target - wrong.length, 2 * wrong.length);
    const missing = ENTITIES.filter((entity) => !synced.some((s) => s.sync.entity === entity));
    for (const { at, sync } of thin(synced, successes - 1 - missing.length)) drafts.push(ok(at, sync));
    // A quiet stretch still shows the scheduled pulls and the changes made in GoHighLevel itself, all before the last sync.
    const sinceLastSync = Math.ceil((clock.nowMs - lastSync) / MINUTE);
    for (let i = 0; drafts.length < successes - 1; i += 1) {
      const at = officeAgo(rng, 10 + sinceLastSync, TWO_OFFICE_DAYS);
      const entity = missing[i] ?? (i % 5 === 0 ? undefined : ENTITIES[rng.int(0, ENTITIES.length - 1)]);
      drafts.push(ok(at, entity ? background(entity, at) : HEARTBEAT));
    }
    drafts.push(ok(lastSync, HEARTBEAT), ...wrong);
  }

  return drafts
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((draft, index): SyncEvent => ({ ...draft, id: `sync_${ctx.tag}_${String(index + 1).padStart(3, "0")}`, companyId: company.id }))
    .reverse();
}

/** The office feed: the most recent things people (and the system) did, newest first. */
export function buildActivity(ctx: GenContext): ActivityItem[] {
  const items = ctx.happenings
    .filter((h) => h.activity !== undefined)
    .sort((a, b) => b.at - a.at)
    .slice(0, ctx.volumes.activity);
  return items.map((h, index): ActivityItem => ({
    id: `act_${ctx.tag}_${String(items.length - index).padStart(3, "0")}`,
    companyId: ctx.company.id,
    at: ctx.clock.iso(h.at),
    kind: h.activity?.kind ?? "lead",
    actorId: h.activity?.actorId,
    text: h.activity?.text ?? "",
    href: h.activity?.href,
  }));
}

/** The bell: a short, varied list of what needs someone's eyes. The newest few are unread. */
export function buildNotifications(ctx: GenContext): AppNotification[] {
  const perKind = new Map<string, number>();
  const picked: Happening[] = [];
  for (const h of ctx.happenings.filter((entry) => entry.notify !== undefined).sort((a, b) => b.at - a.at)) {
    const kind = h.notify?.kind ?? "lead";
    const seen = perKind.get(kind) ?? 0;
    // No kind takes over the list.
    if (seen >= 3) continue;
    perKind.set(kind, seen + 1);
    picked.push(h);
    if (picked.length >= ctx.volumes.notifications) break;
  }
  const freshSince = ctx.clock.activeAgo(240, OFFICE_HOURS);
  return picked.map((h, index): AppNotification => ({
    id: `ntf_${ctx.tag}_${String(picked.length - index).padStart(2, "0")}`,
    companyId: ctx.company.id,
    at: ctx.clock.iso(h.at),
    kind: h.notify?.kind ?? "lead",
    title: h.notify?.title ?? "",
    body: h.notify?.body ?? "",
    read: !(index < 2 || (index < 5 && h.at >= freshSince)),
    href: h.notify?.href,
  }));
}

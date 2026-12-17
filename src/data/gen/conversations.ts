/**
 * The inbox. Every thread is about something real in the workspace — a visit
 * on today's schedule, an estimate that was just opened, a paused job — and
 * automated messages are the company's own workflows with their merge fields
 * filled in. Replies only exist if they could have been written by now, so a
 * late-evening text is simply still unread the next morning.
 *
 * GoHighLevel carries every one of these messages (see ghl.ts). A company that
 * has not connected it has no conversations; one whose connection dropped has
 * the inbox as it stood at its last sync — every thread written as of that
 * moment — plus the texts the office has tried to send since, which failed and
 * wait in the sync log's queue. Nothing has come back in.
 */
import { paths } from "@/app/paths";
import { estimateTotals } from "@/lib/estimate";
import { firstName, money } from "@/lib/format";
import type { Appointment, Channel, Conversation, Customer, Message } from "@/types";
import type { AutomationBook, AutomationKey } from "./automations";
import { type ActiveWindow, createClock, DAY, HOUR, label, MINUTE, OFFICE_HOURS, WAKING_HOURS } from "./clock";
import type { GenContext, SyncSeed } from "./context";
import type { CustomerBook } from "./customers";
import type { JobDraft, LeadDraft } from "./drafts";
import { ESTIMATE_VALID_DAYS } from "./estimates";
import { ghlReach, noteLastTraffic } from "./ghl";
import { slug } from "./names";
import { createPhrasebook, inSentence, type Phrasebook } from "./phrases";
import type { Team } from "./team";

interface Line {
  from: "customer" | "staff" | "auto";
  at: number;
  body: string;
  channel?: Channel;
  authorId?: string;
  workflow?: string;
  /** The workflow that sent an automated line. */
  key?: AutomationKey;
  /** Sent after GoHighLevel was disconnected: it never left, and waits in the sync queue. */
  failed?: boolean;
}

/** Words an excerpt does not stop on: "is showing a…" reads as a stumble, "is showing…" as a pause. */
const DANGLING = /\s(?:a|an|the|and|or|but|of|to|in|on|at|for|with|by|from|is|are|was|my|your|our|their|it|that|this)$/i;

/** A notification-sized excerpt: whole words, with an ellipsis when anything was left out. */
function excerpt(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const end = cut.lastIndexOf(" ");
  let kept = end > max / 2 ? cut.slice(0, end) : cut;
  for (let i = 0; i < 2 && DANGLING.test(kept); i += 1) kept = kept.replace(DANGLING, "");
  return `${kept.replace(/[\s,;:.!?—–-]+$/, "")}…`;
}

interface Thread {
  customer: Customer;
  channel: Channel;
  assigneeId?: string;
  starred?: boolean;
  /** Keep the last customer message unread even if it is not recent. */
  awaitsReply?: boolean;
  lines: Line[];
  /** What the office would send next if the customer went quiet (written for an inbox frozen at the last sync), and until when it would. */
  followUp?: { authorId: string; body: string; until: number };
}

/** What a script uses to write a thread. Every helper that returns a time returns nothing once the thread has ended. */
interface Pen {
  auto: (at: number | undefined, key: AutomationKey, fields: Record<string, string>, which?: number) => number | undefined;
  staff: (at: number | undefined, authorId: string, body: string, channel?: Channel) => number | undefined;
  customer: (at: number | undefined, body: string, channel?: Channel) => number | undefined;
  /**
   * The next moment after `prev` at which someone would write: a few minutes
   * to hours later, never at night. Nothing if that moment has not come yet.
   */
  next: (prev: number | undefined, minMinutes: number, maxMinutes: number, window?: ActiveWindow) => number | undefined;
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
}

export interface ConversationInputs {
  ctx: GenContext;
  team: Team;
  customers: CustomerBook;
  leads: LeadDraft[];
  jobs: JobDraft[];
  appointments: Appointment[];
  automations: AutomationBook;
}

const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A warranty call-back that names no window yet, and the answer to it. The first is the usual one. */
const CALL_BACKS = [
  { offer: "I'll get someone out to you this week. Would a morning or an afternoon suit you better?", reply: "Mornings are best. Thank you!" },
  { offer: "Let me get a tech out to take a look. Are mornings or afternoons easier for you this week?", reply: "Afternoons are easier, after 2 if possible. Thanks!" },
];

/** Word of mouth, and how it is answered. The first is the usual one. */
const REFERRALS = [
  {
    ask: (noun: string) => `Hi! My neighbor across the street is asking who did ${noun}. Is it ok if I give them your number?`,
    answer: "Please do! Have them mention your name and you'll both get $100 off.",
    thanks: "Will do, thanks!",
  },
  {
    ask: (noun: string) => `Quick one: my sister just bought a house and wants whoever did ${noun}. Can I pass along your number?`,
    answer: "Of course, thank you! Tell her to mention you, and you'll both get $100 off.",
    thanks: "Perfect, I'll send it to her tonight.",
  },
];

const clock12 = label.time;
const dayDate = label.day;
const weekday = label.weekday;
/**
 * A day as someone writing at `fromMs` names it: "Saturday" within the coming week, "Saturday, Dec 12" further out —
 * a text sent on a Monday that says "Saturday" means this Saturday.
 */
const dayAsSeenFrom = (fromMs: number, atMs: number): string =>
  Math.round((new Date(atMs).setHours(12, 0, 0, 0) - new Date(fromMs).setHours(12, 0, 0, 0)) / 86_400_000) <= 6
    ? weekday(atMs)
    : `${weekday(atMs)}, ${label.date(atMs)}`;

/** Build the company's conversation threads, most recent first. */
export function buildConversations({ ctx, team, customers, leads: allLeads, jobs: allJobs, appointments, automations }: ConversationInputs): Conversation[] {
  const { company, shortName, domain } = ctx;
  const wanted = ctx.volumes.conversations;
  const reach = ghlReach(company, ctx.clock.nowMs);
  // Nothing to show, or no GoHighLevel to have carried it: the inbox is empty until the company connects.
  if (wanted === 0 || reach.until === Number.NEGATIVE_INFINITY) return [];
  /**
   * Set once the connection dropped: the threads are then written as of the last sync, by a clock that reads that
   * moment as "now" — "today's visit" is that day's, "a while ago" counts back from it. Records keep their real dates.
   */
  const cut = reach.cut;
  const history = cut !== undefined;
  const clock = cut === undefined ? ctx.clock : createClock(new Date(cut));

  const dispatcher = team.dispatchers[0] ?? team.office[0] ?? team.owner;
  const bookkeeper = team.office[0] ?? team.owner;
  const customerById = new Map(customers.list.map((c) => [c.id, c]));
  // Threads are written person to person (see `script`): business accounts are left out before each kind of thread
  // picks its few, so a running job for a business never crowds out the homeowner whose job could have had the thread.
  const person = (customer: Customer | undefined): boolean => customer !== undefined && customer.type !== "commercial";
  const leads = allLeads.filter((d) => person(d.customer));
  const jobs = allJobs.filter((d) => person(d.customer));
  const personal = appointments.filter((a) => person(customerById.get(a.customerId)));
  const planMembers = new Set(customers.members.map((c) => c.id));
  const leadById = new Map(leads.map((d) => [d.lead.id, d]));
  const first = (id: string | undefined): string => firstName(team.byId.get(id ?? "")?.name ?? team.owner.name);
  // The last moment a line can have been written: a minute and a half ago, or the last sync itself.
  const nowish = cut ?? clock.nowMs - 90_000;
  /** Copy for one kind of thread. Kept per kind so one script's picks never shift another's. */
  const phrasesFor = (kind: string): Phrasebook => createPhrasebook(ctx.rng(`conversations/phrases/${kind}`));

  /**
   * Write a thread step by step. A step whose time has not come yet ends the
   * thread: whatever would have followed simply has not happened.
   */
  const script = (
    kind: string,
    customer: Customer,
    options: { channel?: Channel; assigneeId?: string; starred?: boolean; awaitsReply?: boolean },
    write: (pen: Pen) => void,
  ): Thread | undefined => {
    // These threads are written person to person ("Hi Dana, …"). A business account has no first name to write to,
    // so its conversations are left to the people it deals with by phone.
    if (customer.type === "commercial") return undefined;
    // One stream per thread: its wording is the same at any time of day, only its length follows the clock.
    const rng = ctx.rng(`conversations/${kind}/${customer.id}`);
    const lines: Line[] = [];
    let open = true;
    const push = (at: number | undefined, line: Omit<Line, "at">): number | undefined => {
      const last = lines[lines.length - 1]?.at ?? 0;
      if (!open || at === undefined || at > nowish || at <= last) return undefined;
      lines.push({ ...line, at });
      return at;
    };
    write({
      // A workflow that is switched off, or has not run yet, is skipped without ending the thread.
      auto: (at, key, fields, which = 0) => {
        const automation = automations.active(key);
        const body = automations.text(key, { "contact.first_name": firstName(customer.name), ...fields }, which);
        if (automation && body) push(at, { from: "auto", body, workflow: automation.ghlWorkflowName, key });
        return at;
      },
      staff: (at, authorId, body, channel) => {
        const sent = push(at, { from: "staff", body, authorId, channel });
        if (sent === undefined) open = false;
        return sent;
      },
      customer: (at, body, channel) => {
        const sent = push(at, { from: "customer", body, channel });
        if (sent === undefined) open = false;
        return sent;
      },
      next: (prev, minMinutes, maxMinutes, window = WAKING_HOURS) => {
        const gap = rng.int(minMinutes, maxMinutes);
        const morning = rng.int(4, 55);
        if (prev === undefined) return undefined;
        let t = prev + gap * MINUTE;
        const minutes = clock.minutesOf(t);
        const day = clock.dayOf(t);
        if (minutes > window.end) t = clock.at(day + 1, window.start + morning);
        else if (minutes < window.start) t = clock.at(day, window.start + morning);
        return t <= nowish ? t : undefined;
      },
      int: rng.int,
      pick: rng.pick,
    });
    if (lines.length === 0) return undefined;
    return { customer, channel: options.channel ?? "sms", assigneeId: options.assigneeId, starred: options.starred, awaitsReply: options.awaitsReply, lines };
  };

  const hi = (customer: Customer): string => firstName(customer.name);
  /**
   * The person who came out, as the customer names them when praising them: by first name — unless it is the
   * customer's own, when Linh thanking "Linh" reads as self-praise. Then it is nobody's name.
   */
  const praised = (customer: Customer, memberId: string | undefined): string | undefined => {
    const name = first(memberId);
    return name.toLowerCase() === hi(customer).toLowerCase() ? undefined : name;
  };
  const startOf = (a: Appointment): number => Date.parse(a.start);
  /** `ms`, or — when it falls in the night — early in the next waking hours: nobody texts at 11 pm to move a visit. */
  const awake = (ms: number): number => {
    const minutes = clock.minutesOf(ms);
    if (minutes > WAKING_HOURS.end) return clock.at(clock.dayOf(ms) + 1, WAKING_HOURS.start + 20);
    return minutes < WAKING_HOURS.start ? clock.at(clock.dayOf(ms), WAKING_HOURS.start + 20) : ms;
  };
  /** A day a few days ahead by its name ("Saturday"); one further out with its date too, so "Saturday" never means next week's. */
  const dayAhead = (atMs: number): string => (clock.dayOf(atMs) <= 4 ? weekday(atMs) : `${weekday(atMs)}, ${label.date(atMs)}`);
  // As of the last sync, any visit after it that was not called off was still ahead, whatever became of it since.
  const upcoming = personal.filter((a) => startOf(a) > clock.nowMs && (history ? a.status !== "cancelled" : a.status === "confirmed" || a.status === "scheduled"));
  /** Whether something had happened by the moment the inbox stands at. */
  const by = (ms: number | string | undefined): boolean => ms !== undefined && (typeof ms === "number" ? ms : Date.parse(ms)) <= nowish;
  const visitsOnly = (a: Appointment): boolean => a.type !== "job";
  const customerOf = (a: Appointment): Customer | undefined => customerById.get(a.customerId);
  /** Whole days since a job was completed; -1 for a job that is not finished. Counted in calendar days so the choice of threads holds all day. */
  const finishedDaysAgo = (d: JobDraft): number => (d.job.completedAt ? -clock.dayOf(Date.parse(d.job.completedAt)) : -1);

  /* ── the scripts, one per kind of exchange ── */

  const builders: Record<string, () => (Thread | undefined)[]> = {
    // A brand-new lead answers the instant reply. (As of the last sync: one that came in during the waking hours before it.)
    newLead: () =>
      leads
        .filter((d) => (history ? by(d.createdMs) && d.createdMs >= clock.activeAgo(10 * 60) : d.lead.stage === "new" && d.fresh))
        .map((d) =>
          script("newLead", d.customer, { assigneeId: d.lead.ownerId, awaitsReply: true }, (pen) => {
            const sent = pen.auto(d.createdMs + 50_000, "lead_response", {});
            const ask =
              (d.ref.kind === "service" ? d.trade.profile.urgentAsk(ctx.coldSeason, d.ref.type.name) : undefined) ??
              (d.lead.source === "calculator"
                ? "Thanks! I filled out the calculator on your site. Is that price pretty close to what it would actually cost?"
                : pen.pick([
                    "Text is easier, I'm at work until 5. Could someone come out this week to take a look?",
                    "Thanks! Evenings after 5:30 are best for a call.",
                    "Hi, yes. Is there any chance of getting someone out before the weekend?",
                  ]));
            pen.customer(pen.next(sent, 2, 14), ask);
          }),
        ),

    // A visit on today's schedule (or tomorrow's, once its reminder has gone out): confirmed from the
    // reminder the day before, then the on-the-way text and the customer's access details. One thread
    // that grows through the day. As of the last sync, the visits of the two days before count too, latest first.
    visit: () => {
      const visits = personal.filter((a) => {
        const day = clock.dayOf(startOf(a));
        const live = a.status !== "cancelled" && a.status !== "no_show";
        return visitsOnly(a) && live && (day === 0 || (history && day >= -2 && day < 0) || (day === 1 && startOf(a) - DAY <= clock.nowMs - 10 * MINUTE));
      });
      return (history ? visits.slice(-4).reverse() : visits.slice(0, 4))
        .map((a) => {
          const customer = customerOf(a);
          if (!customer) return undefined;
          const techId = a.assigneeIds[0];
          const tech = first(techId);
          const start = startOf(a);
          return script("visit", customer, { assigneeId: dispatcher.id }, (pen) => {
            const questions = [
              { q: "Is it ok if my father lets you in? I might be a few minutes late getting home.", a: `Of course. I've added a note for ${tech}.` },
              { q: "Do I need to do anything to get ready?", a: "Just clear a path to the work area and keep pets inside. We'll take care of the rest." },
              {
                q: `Will ${tech} call before heading over? I'm in meetings until about ${clock12(start - 30 * MINUTE)}.`,
                a: `Yes, you'll get a text from ${tech} about 20 minutes before arrival. No need to watch the door until then.`,
              },
            ];
            // Nobody is "in meetings until 7:30" before a first-thing visit.
            const exchange = pen.pick(clock.minutesOf(start) < 10 * 60 ? questions.slice(0, 2) : questions);
            const access = pen.pick([
              "Great. The gate code is 4471# and you can park behind the white truck.",
              "Thanks! The side gate is unlocked and everything is around back.",
              "Ok! I'm on a call until a quarter past, just knock and I'll come down.",
            ]);
            const lead = pen.int(22, 34);
            const reminded = pen.auto(clock.settle(start - DAY), "appointment_reminder", { "appointment.start_time": clock12(start) });
            const yes = pen.customer(pen.next(reminded, 3, 40), "C");
            const question = pen.customer(pen.next(yes, 1, 3), exchange.q);
            const answer = pen.staff(pen.next(question, 4, 90, OFFICE_HOURS), dispatcher.id, exchange.a);
            pen.customer(pen.next(answer, 1, 15), "Perfect, thanks!");
            const onTheWay = pen.auto(start - lead * MINUTE, "appointment_reminder", { "user.first_name": tech, "appointment.start_time": clock12(start) }, 1);
            const reply = pen.customer(pen.next(onTheWay, 1, 6), access);
            pen.staff(pen.next(reply, 1, 8, OFFICE_HOURS), techId, "Got it, see you shortly.");
            // Once a sales visit is over, the thank-you goes out in the same thread.
            if (a.type !== "site_visit" || !a.outcome) return;
            const thanked = pen.auto(Date.parse(a.outcome.completedAt) + 5 * MINUTE, "post_visit", {});
            const who = praised(customer, techId);
            pen.customer(
              pen.next(thanked, 6, 50),
              who
                ? `Thank you! ${who} was great and explained everything. Looking forward to the estimate.`
                : "Thank you! That was really helpful, and everything was explained so clearly. Looking forward to the estimate.",
            );
          });
        });
    },

    // A question about a line on the estimate.
    estimateQuestion: () => {
      const phrases = phrasesFor("estimateQuestion");
      return leads
        .filter((d) =>
          // As of the last sync: an estimate opened in the two weeks before it, whatever was decided since.
          history
            ? by(d.estimate?.viewedAt) && Date.parse(d.estimate?.viewedAt ?? "") >= nowish - 14 * DAY
            : d.lead.stage === "estimate_sent" && d.estimate?.sentAt !== undefined && d.estimate.viewedAt !== undefined,
        )
        .slice(0, 2)
        .map((d) => {
          const estimate = d.estimate;
          const qa = phrases.pick(d.trade.profile.estimateQA, d.subject);
          if (!estimate?.sentAt || !estimate.viewedAt || !qa) return undefined;
          const sentMs = Date.parse(estimate.sentAt);
          const viewedMs = Date.parse(estimate.viewedAt);
          let thinking = false;
          const thread = script("estimateQuestion", d.customer, { assigneeId: d.lead.ownerId, starred: d.lead.priority === "high" }, (pen) => {
            pen.auto(sentMs + MINUTE, "estimate_delivery", { "custom_values.estimate_link": `${domain}/e/${estimate.number}` }, 0);
            const asked = pen.customer(pen.next(viewedMs, 6, 40), `Thanks for sending this over. Quick question: ${qa.q}`);
            const answered = pen.staff(pen.next(asked, 8, 120, OFFICE_HOURS), d.lead.ownerId, qa.a);
            // No weekday here: the estimate may have been opened either side of midnight, and the thread must read the same all day.
            thinking = pen.customer(pen.next(answered, 5, 180), "Ok, that helps. We're going to talk it over tonight and I'll let you know in a day or two.") !== undefined;
          });
          if (thread && history && thinking) {
            const closed = d.lead.stage === "won" || d.lead.stage === "lost" ? d.stageMs : Number.POSITIVE_INFINITY;
            thread.followUp = {
              authorId: d.lead.ownerId,
              body: `Hi ${hi(d.customer)}, it's ${first(d.lead.ownerId)} at ${shortName}. Just checking in on ${estimate.number}. Did you get a chance to talk it over? Happy to answer anything else.`,
              // Nobody chases an estimate that was decided, or a lead that was closed.
              until: Math.min(estimate.decidedAt ? Date.parse(estimate.decidedAt) : Number.POSITIVE_INFINITY, closed),
            };
          }
          return thread;
        });
    },

    // Moving an upcoming appointment.
    reschedule: () =>
      upcoming
        // (Today's calendar reaches two weeks out; seen from a last sync days ago, only its first days are "soon".)
        .filter((a) => visitsOnly(a) && clock.dayOf(startOf(a)) >= 2 && (!history || clock.dayOf(startOf(a)) <= 10))
        .slice(0, 2)
        .map((a) => {
          const customer = customerOf(a);
          if (!customer) return undefined;
          // Nobody moves an appointment before they have one: the ask comes a while after the visit was booked.
          const booked = (a.leadId ? leadById.get(a.leadId)?.stageMs : undefined) ?? Date.parse(customer.createdAt);
          return script("reschedule", customer, { assigneeId: dispatcher.id }, (pen) => {
            const askMs = Math.max(clock.activeAgo(pen.int(240, 1500)), awake(booked + pen.int(40, 300) * MINUTE));
            // The day it was on is still ahead when they ask (they ask today at the latest): the workday before the new
            // one, or else the one after it. Decided by the date, not the hour, so the thread reads the same all day.
            const newDay = clock.dayOf(startOf(a));
            const before = clock.shiftWorkdays(newDay, -1);
            const originalDay = before >= 1 && before !== newDay ? before : clock.shiftWorkdays(newDay, 1);
            const asked = pen.customer(
              askMs,
              `Hi, this is ${customer.name}. Something came up on ${dayAhead(clock.at(originalDay, 12 * 60))}. Any chance we could move my appointment to ${dayAhead(startOf(a))}?`,
            );
            const offered = pen.staff(pen.next(asked, 5, 70, OFFICE_HOURS), dispatcher.id, `Hi ${hi(customer)}! No problem. I have ${dayAhead(startOf(a))} at ${clock12(startOf(a))} with the same technician. Does that work?`);
            const agreed = pen.customer(pen.next(offered, 2, 45), "That works");
            const done = pen.staff(pen.next(agreed, 2, 30, OFFICE_HOURS), dispatcher.id, `Done. You're all set for ${dayDate(startOf(a))} at ${clock12(startOf(a))}, and you'll get a reminder the day before.`);
            pen.customer(pen.next(done, 1, 20), "Thank you!!");
          });
        }),

    // A happy customer answers the review request. (As of the last sync: jobs finished at least two days before it, so the
    // exchange was over by then, however long ago that was — a frozen inbox still shows the workflows it ran.)
    review: () => {
      // As of the last sync: the latest two finished, with the two before them standing by — a frozen inbox shows each
      // customer only their latest exchange, and the latest two may well have texted about something else since.
      const latestBefore = (): JobDraft[] => {
        const list = jobs
          .filter((d) => finishedDaysAgo(d) >= 2)
          .sort((a, b) => Date.parse(a.job.completedAt ?? "") - Date.parse(b.job.completedAt ?? ""));
        return [...list.slice(-2), ...list.slice(-4, -2).reverse()];
      };
      const finished = history ? latestBefore() : jobs.filter((d) => finishedDaysAgo(d) >= 0 && finishedDaysAgo(d) < 7).slice(-2);
      return finished
        .map((d) => {
          const completedMs = Date.parse(d.job.completedAt as string);
          const tech = first(d.job.leadTechId);
          return script("review", d.customer, { assigneeId: dispatcher.id }, (pen) => {
            const asked = pen.auto(clock.settle(completedMs + 2 * HOUR), "job_completed", { "user.first_name": tech, "custom_values.review_link": `g.page/r/${slug(company.name)}/review` });
            const praise = pen.pick([
              "explained everything and left the place spotless",
              "showed up right on time and walked me through the whole thing",
              "was quick, polite and cleaned up every last bit",
            ]);
            const who = praised(d.customer, d.job.leadTechId);
            const reviewed = pen.customer(pen.next(asked, 20, 600), `Just left you 5 stars. ${who ?? "Your team"} ${praise}.`);
            pen.staff(pen.next(reviewed, 10, 200, OFFICE_HOURS), dispatcher.id, `That made our day, thank you ${hi(d.customer)}! I'll pass it along to ${who ?? "the team"}.`);
          });
        });
    },

    // Price pressure, and a concession that matches the estimate.
    negotiation: () => {
      const phrases = phrasesFor("negotiation");
      return leads
        .filter((d) => d.lead.stage === "negotiation" && d.estimate !== undefined && (!history || by(d.stageMs)))
        .slice(0, 2)
        .map((d) => {
          const estimate = d.estimate;
          if (!estimate) return undefined;
          const gap = Math.max(100, Math.round((d.lead.value * 0.06) / 50) * 50);
          const option = phrases.pick(d.trade.profile.option, d.subject) ?? "the upgrade";
          const offer = estimate.discount > 0 ? `take ${money(estimate.discount)} off if we can get you on the schedule this month` : `include ${option} at no charge`;
          return script("negotiation", d.customer, { assigneeId: d.lead.ownerId, starred: true }, (pen) => {
            const asked = pen.customer(
              clock.settle(d.stageMs - pen.int(20, 90) * MINUTE),
              `We really liked the proposal, but another company came in about ${money(gap)} lower. Is there any flexibility on the price?`,
            );
            const offered = pen.staff(pen.next(asked, 10, 100, OFFICE_HOURS), d.lead.ownerId, `Thanks for being upfront, ${hi(d.customer)}. I won't cut corners on the scope, but I can ${offer}. I'll send a revised estimate this afternoon.`);
            const accepted = pen.customer(pen.next(offered, 5, 120), "That would help. Send it over.");
            // No calendar date here: the estimate may have gone out either side of midnight, and the thread must read the same all day.
            pen.staff(pen.next(accepted, 30, 240, OFFICE_HOURS), d.lead.ownerId, `Sent. ${estimate.number} is updated and good for ${ESTIMATE_VALID_DAYS} days.`);
          });
        });
    },

    // Just won: deposit and start date. (As of the last sync: accepted before it, with the work still to start.)
    deposit: () =>
      jobs
        .filter((d) =>
          history
            ? d.lead !== undefined && by(d.estimate?.decidedAt) && Date.parse(d.job.scheduledStart) > nowish
            : d.lead !== undefined && d.job.status === "scheduled" && d.estimate?.decidedAt !== undefined,
        )
        .slice(0, 2)
        .map((d) => {
          const decidedMs = Date.parse(d.estimate?.decidedAt as string);
          const seller = d.lead?.lead.ownerId ?? team.owner.id;
          return script("deposit", d.customer, { assigneeId: seller }, (pen) => {
            const thanked = pen.auto(decidedMs + MINUTE, "estimate_accepted", { "user.first_name": first(seller) });
            const asked = pen.customer(pen.next(thanked, 3, 60), "Wonderful. Can I pay the deposit by card, or do you need a check?");
            const answered = pen.staff(pen.next(asked, 5, 90, OFFICE_HOURS), seller, `Card or bank transfer both work. Here's the secure link: pay.${domain}/${d.job.number}. There's a 3% fee on cards and none on transfers.`);
            if (d.job.paid === 0) return;
            const paid = pen.customer(pen.next(answered, 10, 300), "Paid by bank transfer just now.");
            pen.staff(pen.next(paid, 5, 120, OFFICE_HOURS), seller, `Got it, thank you! You're on the schedule for ${dayDate(Date.parse(d.job.scheduledStart))}, and ${first(d.job.leadTechId)} will be your crew lead.`);
          });
        }),

    // A paused job, explained before the customer has to ask.
    onHold: () =>
      jobs
        .filter((d) => d.job.status === "on_hold" && d.hold !== undefined)
        .map((d) => {
          const hold = d.hold;
          if (!hold) return undefined;
          return script("onHold", d.customer, { assigneeId: dispatcher.id, starred: true }, (pen) => {
            const told = pen.staff(pen.next(hold.atMs, 25, 110, OFFICE_HOURS), dispatcher.id, `Hi ${hi(d.customer)}, a quick update on your ${inSentence(d.ref.title)}: ${hold.sms}. I'm sorry for the delay. I'll confirm a new date as soon as I have one.`);
            const asked = pen.customer(pen.next(told, 5, 200), d.trade.profile.holdQA.q);
            const answered = pen.staff(pen.next(asked, 5, 90, OFFICE_HOURS), dispatcher.id, d.trade.profile.holdQA.a);
            pen.customer(pen.next(answered, 2, 60), "Ok, thanks for letting me know.");
          });
        }),

    // The crew lead's end-of-day update on a job in progress.
    progress: () => {
      const phrases = phrasesFor("progress");
      // Two crews never send the same update, and two customers never ask the same question back.
      const sent = new Set<string>();
      // Crew days are counted from the real today. As of the last sync, the job was under way: days behind it and ahead.
      const worked = (d: JobDraft): number[] => (history ? d.workdays.filter((day) => by(ctx.clock.at(day, 17 * 60 + 20))) : d.workdays.slice(0, d.doneDays));
      return jobs
        .filter((d) => (history ? worked(d).length >= 1 && worked(d).length < d.workdays.length : d.job.status === "in_progress" && d.doneDays >= 1))
        .slice(0, 2)
        .map((d) => {
          const drawn = phrases.pick(d.trade.profile.progress, d.subject);
          const line = drawn && sent.has(drawn.update) ? phrases.pick(d.trade.profile.progress, d.subject) : drawn;
          if (!line || sent.has(line.update)) return undefined;
          sent.add(line.update);
          const techId = d.job.leadTechId;
          const lastWorked = worked(d)[worked(d).length - 1];
          return script("progress", d.customer, { assigneeId: techId, awaitsReply: true }, (pen) => {
            pen.auto(Date.parse(d.job.scheduledStart) + pen.int(4, 20) * MINUTE, "job_started", { "user.first_name": first(techId) });
            const updated = pen.staff(ctx.clock.at(lastWorked, pen.int(16 * 60 + 20, 17 * 60 + 20)), techId, `Hi ${hi(d.customer)}, ${first(techId)} here with today's update: ${line.update}. Photos are on your job page.`);
            pen.customer(pen.next(updated, 12, 200), `Looks great! One question: ${line.ask}`);
          });
        });
    },

    // After the visit, before the estimate. (A visit from earlier today still has its own thread, above.)
    postVisit: () => {
      const phrases = phrasesFor("postVisit");
      return leads
        .filter((d) =>
          d.visit?.appointment?.status === "completed" && clock.dayOf(Date.parse(d.visit.appointment.start)) < 0 &&
          // As of the last sync: visited before it, and no estimate out yet by then.
          (history ? by(d.visit.appointment.outcome?.completedAt) && !by(d.estimate?.sentAt) : d.lead.stage === "visit_scheduled"),
        )
        .slice(0, 2)
        .map((d) => {
          const visit = d.visit?.appointment;
          if (!visit?.outcome) return undefined;
          const option = phrases.pick(d.trade.profile.option, d.subject) ?? "the upgrade";
          const doneMs = Date.parse(visit.outcome.completedAt);
          return script("postVisit", d.customer, { assigneeId: d.lead.ownerId }, (pen) => {
            const thanked = pen.auto(doneMs + 5 * MINUTE, "post_visit", {});
            const who = praised(d.customer, visit.assigneeIds[0]);
            const thanks = who ? `Thank you! ${who} was very thorough.` : "Thank you! That was a very thorough visit.";
            const asked = pen.customer(pen.next(thanked, 15, 240), `${thanks} Could you price it both with and without ${option}?`);
            pen.staff(pen.next(asked, 10, 120, OFFICE_HOURS), d.lead.ownerId, "Will do. I'll put both options on one estimate so you can compare them side by side.");
          });
        });
    },

    // The estimate, by email, for the customers who prefer it.
    emailEstimate: () => {
      const phrases = phrasesFor("emailEstimate");
      return leads
        .filter((d) =>
          d.estimate?.origin === "manual" &&
          // As of the last sync: sent in the three weeks before it, whatever was decided since.
          (history
            ? by(d.estimate.sentAt) && Date.parse(d.estimate.sentAt ?? "") >= nowish - 21 * DAY
            : (d.lead.stage === "estimate_sent" || d.lead.stage === "negotiation") && d.estimate.sentAt !== undefined),
        )
        .slice(-2)
        .map((d) => {
          const estimate = d.estimate;
          const qa = phrases.pick(d.trade.profile.estimateQA, d.subject);
          if (!estimate?.sentAt || !qa) return undefined;
          const sentMs = Date.parse(estimate.sentAt);
          const seller = team.byId.get(d.lead.ownerId) ?? team.owner;
          const total = money(estimateTotals(estimate).total);
          return script("emailEstimate", d.customer, { channel: "email", assigneeId: seller.id }, (pen) => {
            const sent = pen.staff(
              sentMs + 2 * MINUTE,
              seller.id,
              `Subject: Estimate ${estimate.number} for your ${inSentence(estimate.title)}\n\nHi ${hi(d.customer)},\n\nThank you for having us out. The estimate for the ${inSentence(estimate.title)} is attached: ${total} including tax, valid for ${ESTIMATE_VALID_DAYS} days. It covers everything we talked about, and the optional items are listed separately so you can decide on those later.\n\nI'm happy to walk through it by phone whenever suits you.\n\nBest,\n${seller.name}\n${company.name}`,
              "email",
            );
            const replied = pen.customer(
              pen.next(estimate.viewedAt ? Date.parse(estimate.viewedAt) : sent, 20, 600),
              `Hi ${firstName(seller.name)},\n\nThanks for the quick turnaround. Two questions before we decide:\n\n1. ${upperFirst(qa.q)}\n2. Do you need a deposit to get us on the schedule?\n\nThanks,\n${hi(d.customer)}`,
              "email",
            );
            pen.staff(
              pen.next(replied, 20, 240, OFFICE_HOURS),
              seller.id,
              `Hi ${hi(d.customer)},\n\n1. ${qa.a}\n2. Yes, half up front holds your place and the balance is due when the work is done. You can pay the deposit from the link on the estimate.\n\nBest,\n${firstName(seller.name)}`,
              "email",
            );
          });
        });
    },

    // A missed call from a past customer, picked up by text.
    missedCall: () => {
      const phrases = phrasesFor("missedCall");
      // The visit offered is one the calendar can take: the first two-hour window in the coming working days in which
      // someone of the trade is free. It is named by its weekday, which reads right whether the text went out last
      // night or this morning.
      const windows = [1, 2, 3, 4, 5].flatMap((ahead) => {
        const day = clock.shiftWorkdays(0, ahead);
        return [
          { from: clock.at(day, 8 * 60), part: "morning", hours: "between 8 and 10" },
          { from: clock.at(day, 15 * 60), part: "afternoon", hours: "between 3 and 5" },
        ];
      });
      const free = (memberId: string, from: number): boolean =>
        !appointments.some((a) => a.assigneeIds.includes(memberId) && startOf(a) < from + 2 * HOUR && Date.parse(a.end) > from);
      return jobs
        .filter((d) => finishedDaysAgo(d) > 10 && finishedDaysAgo(d) < 70)
        .slice(0, history ? 2 : 1)
        .map((d, index) => {
          const issue = phrases.pick(d.trade.profile.warranty, d.subject);
          if (!issue) return undefined;
          // Two call-backs in one inbox are not written from the same template.
          const callBack = CALL_BACKS[index % CALL_BACKS.length];
          // Whoever did the job goes back if they can; otherwise someone else who does that kind of work.
          const able = [d.job.leadTechId, ...team.techs.filter((member) => member.skills.includes(d.trade.id)).map((member) => member.id)];
          // (An inbox frozen at the last sync offers no named window: whether it was free then is not on today's calendar.)
          const opening = history
            ? undefined
            : windows.flatMap((slot) => {
                const techId = able.find((id) => free(id, slot.from));
                return techId === undefined ? [] : [{ ...slot, techId }];
              })[0];
          // In a one-person shop the person texting is the person coming.
          const offer = opening
            ? `${opening.techId === dispatcher.id ? "I can come out" : `I can have ${first(opening.techId)} out`} ${weekday(opening.from)} ${opening.part}. Does ${opening.hours} work?`
            : callBack.offer;
          return script("missedCall", d.customer, { assigneeId: dispatcher.id, awaitsReply: true }, (pen) => {
            const called = pen.customer(
              clock.activeAgo(pen.int(70, 900)),
              `Missed call · voicemail (0:${pen.int(24, 52)}): “Hi, this is ${d.customer.name}. ${upperFirst(issue.thing)} is ${issue.symptom}. Could someone call me back today?”`,
              "call",
            );
            const texted = pen.staff(pen.next(called, 6, 45, OFFICE_HOURS), dispatcher.id, `Hi ${hi(d.customer)}, sorry we missed your call! This is ${firstName(dispatcher.name)} at ${shortName}. That's covered under your warranty, and ${offer}`);
            pen.customer(pen.next(texted, 3, 90), opening ? "Yes, that works. Thank you!" : callBack.reply);
          });
        });
    },

    // Where the crew should park. (As of the last sync: booked before it, first crew day in the week after it.)
    access: () =>
      jobs
        .filter((d) => {
          if (!history) return d.job.status === "scheduled" && d.workdays[0] <= 7 && !d.lead;
          const startMs = Date.parse(d.job.scheduledStart);
          return !d.lead && by(d.createdMs) && startMs > nowish && clock.dayOf(startMs) <= 7;
        })
        .slice(0, 1)
        .map((d) => {
          const startMs = Date.parse(d.job.scheduledStart);
          return script("access", d.customer, { assigneeId: dispatcher.id }, (pen) => {
            const told = pen.auto(d.createdMs + 6 * MINUTE, "job_scheduled", { "appointment.start_date": dayDate(startMs), "appointment.start_time": clock12(startMs) });
            const asked = pen.customer(pen.next(Math.max(told ?? d.createdMs, clock.activeAgo(pen.int(400, 2200))), 5, 90), "Where should the crew park? Our HOA doesn't allow work trucks on the street.");
            const parking =
              d.workdays.length > 1
                ? "The driveway is perfect. We'll have one truck and a trailer, and everything leaves with us each evening."
                : "The driveway is perfect. It's one van, and we'll be in and out the same day.";
            pen.staff(pen.next(asked, 5, 80, OFFICE_HOURS), dispatcher.id, parking);
          });
        }),

    // Booking a plan visit.
    maintenanceBooking: () =>
      upcoming
        .filter((a) => a.type === "maintenance" && clock.dayOf(startOf(a)) >= 2 && (!history || clock.dayOf(startOf(a)) <= 21) && planMembers.has(a.customerId))
        .slice(-1)
        .map((a) => {
          const customer = customerOf(a);
          if (!customer) return undefined;
          const tech = first(a.assigneeIds[0]);
          return script("maintenanceBooking", customer, { assigneeId: dispatcher.id }, (pen) => {
            const offerMs = clock.activeAgo(pen.int(500, 2600), OFFICE_HOURS);
            const offered = pen.staff(
              offerMs,
              dispatcher.id,
              `Hi ${hi(customer)}, it's ${firstName(dispatcher.name)} at ${shortName}. Your ${inSentence(a.title)} is due and it's covered by your maintenance plan. I have ${weekday(startOf(a))}, ${label.date(startOf(a))} at ${clock12(startOf(a))} open. Want me to book it?`,
            );
            const agreed = pen.customer(pen.next(offered, 4, 150), "Yes please, that works.");
            pen.auto(pen.next(agreed, 2, 20, OFFICE_HOURS), "visit_confirmation", { "user.first_name": tech, "appointment.start_date": dayDate(startOf(a)), "appointment.start_time": clock12(startOf(a)) });
          });
        }),

    // A balance that slipped the customer's mind.
    overdue: () =>
      jobs
        .filter((d) => d.job.status === "invoiced" && d.job.paid < d.job.invoiced && finishedDaysAgo(d) > 18)
        .slice(0, history ? 2 : 1)
        .map((d) =>
          script("overdue", d.customer, { assigneeId: bookkeeper.id }, (pen) => {
            const balance = money(d.job.invoiced - d.job.paid);
            const link = `pay.${domain}/${d.job.number}`;
            const at = clock.activeAgo(pen.int(600, 3000));
            // With the reminder workflow switched off, the office sends the reminder by hand.
            const reminded = automations.active("invoice_overdue")
              ? pen.auto(at, "invoice_overdue", { "invoice.amount_due": balance, "custom_values.payment_link": link })
              : pen.staff(at, bookkeeper.id, `Hi ${hi(d.customer)}, it's ${firstName(bookkeeper.name)} at ${shortName}. A quick reminder that ${balance} is still open on your invoice. You can pay here: ${link}`);
            const asked = pen.customer(pen.next(reminded, 20, 400), "So sorry, this slipped past me. Could I pay half now and the rest on the 15th?");
            pen.staff(pen.next(asked, 10, 120, OFFICE_HOURS), bookkeeper.id, "Of course. I've split it into two payments, and the first link is in your email now.");
          }),
        ),

    // Word of mouth.
    referral: () => {
      const phrases = phrasesFor("referral");
      return jobs
        .filter((d) => finishedDaysAgo(d) > 4 && d.ref.kind === "project")
        .slice(history ? -2 : -1)
        .map((d, index, picked) => {
          const noun = phrases.pick(d.trade.profile.referralNoun, d.subject) ?? "the work you did for us";
          // The latest job gets the usual wording; an earlier one, when there are two, the other.
          const referral = REFERRALS[(picked.length - 1 - index) % REFERRALS.length];
          return script("referral", d.customer, { assigneeId: dispatcher.id }, (pen) => {
            const asked = pen.customer(clock.activeAgo(pen.int(300, 3200)), referral.ask(noun));
            const answered = pen.staff(pen.next(asked, 8, 120, OFFICE_HOURS), dispatcher.id, referral.answer);
            pen.customer(pen.next(answered, 2, 40), referral.thanks);
          });
        });
    },

    // A polite no.
    lostPolite: () =>
      leads
        .filter((d) => d.lead.stage === "lost" && d.estimate?.status === "declined" && clock.dayOf(d.stageMs) > -21 && (!history || by(d.stageMs)))
        .slice(0, 1)
        .map((d) =>
          script("lostPolite", d.customer, { assigneeId: d.lead.ownerId }, (pen) => {
            const nudged = pen.staff(clock.settle(d.stageMs - pen.int(20, 50) * HOUR, OFFICE_HOURS), d.lead.ownerId, `Hi ${hi(d.customer)}, just checking in on the estimate I sent over. Any questions I can answer?`);
            const declined = pen.customer(Math.max(d.stageMs, (nudged ?? 0) + 5 * MINUTE), "Thanks for following up. We decided to go with another company that could start sooner. I appreciate your time.");
            pen.staff(pen.next(declined, 10, 180, OFFICE_HOURS), d.lead.ownerId, "Understood, and thank you for letting me know. If anything changes, we're here.");
          }),
        ),

    // Nobody home.
    noShow: () =>
      personal
        .filter((a) => a.status === "no_show" && clock.dayOf(startOf(a)) > -8 && (!history || by(startOf(a))))
        .slice(-1)
        .map((a) => {
          const customer = customerOf(a);
          if (!customer) return undefined;
          const retry = a.leadId ? leadById.get(a.leadId)?.visit?.appointment : undefined;
          return script("noShow", customer, { assigneeId: dispatcher.id }, (pen) => {
            const told = pen.staff(startOf(a) + pen.int(20, 35) * MINUTE, dispatcher.id, `Hi ${hi(customer)}, ${first(a.assigneeIds[0])} stopped by at ${clock12(startOf(a))} for your appointment but we missed you. Would you like to pick a new time?`);
            const sorryAt = pen.next(told, 15, 240);
            const sorry = pen.customer(
              sorryAt,
              retry ? `I'm so sorry, I completely forgot! Could we try ${dayAsSeenFrom(sorryAt ?? startOf(a), Date.parse(retry.start))} instead?` : "I'm so sorry, I completely forgot! Could we try again next week?",
            );
            if (retry) pen.staff(pen.next(sorry, 5, 90, OFFICE_HOURS), dispatcher.id, `No problem at all. You're booked for ${dayDate(Date.parse(retry.start))} at ${clock12(Date.parse(retry.start))}.`);
          });
        }),
  };

  /* ── pick a varied set: one of each kind first, then seconds ── */

  const order = [
    "newLead", "visit", "estimateQuestion", "progress", "review", "reschedule", "deposit", "negotiation", "postVisit",
    "emailEstimate", "onHold", "missedCall", "access", "maintenanceBooking", "overdue", "referral", "lostPolite", "noShow",
  ];
  const candidates = order.map((kind) => (builders[kind]?.() ?? []).filter((thread): thread is Thread => thread !== undefined));
  const chosen: Thread[] = [];
  const taken = new Set<string>();
  // A frozen inbox keeps a place for a text the office wrote since (below), and shows each customer their latest exchange
  // before the cut: a deposit asked about after the estimate questions, not the questions.
  const room = history ? wanted - 1 : wanted;
  const latest = new Map<string, Thread>();
  const endOf = (thread: Thread): number => thread.lines[thread.lines.length - 1].at;
  if (history) {
    for (const thread of candidates.flat()) {
      const seen = latest.get(thread.customer.id);
      if (!seen || endOf(thread) > endOf(seen)) latest.set(thread.customer.id, thread);
    }
  }
  // Only those latest exchanges take part, so a customer's earlier one never holds a place another customer could have had.
  const eligible = history ? candidates.map((threads) => threads.filter((thread) => latest.get(thread.customer.id) === thread)) : candidates;
  for (let round = 0; chosen.length < room && round < 3; round += 1) {
    for (const threads of eligible) {
      const thread = threads[round];
      if (!thread || taken.has(thread.customer.id) || chosen.length >= room) continue;
      taken.add(thread.customer.id);
      chosen.push(thread);
    }
  }

  /* ── since the cut: texts the office wrote anyway. None of them left, and nothing came back. ── */

  if (cut !== undefined) {
    // Each one is after the 401 and inside the sync log's ten days, so it is one of the changes queued there; on a workday.
    const lateFrom = Math.max(cut + 2 * HOUR, ctx.clock.at(-9, 0));
    const lateUntil = ctx.clock.nowMs - 90_000;
    const officeDay = (day: number): boolean => ctx.clock.weekday(day) % 6 !== 0 && !ctx.clock.isHoliday(day);
    const shiftOfficeDays = (day: number, count: number): number => {
      const step = count < 0 ? -1 : 1;
      let at = day;
      for (let left = Math.abs(count); left > 0; left -= 1) {
        at += step;
        while (!officeDay(at)) at += step;
      }
      return at;
    };
    const fits = (at: number): boolean => at >= lateFrom && at <= lateUntil;

    // The seller follows up on an estimate the customer was still talking over: three workdays on, or as soon as the log reaches back.
    for (const quiet of chosen) {
      const followUp = quiet.followUp;
      if (!followUp || quiet.lines[quiet.lines.length - 1].from !== "customer") continue;
      let day = shiftOfficeDays(ctx.clock.dayOf(quiet.lines[quiet.lines.length - 1].at), 3);
      if (day < -9) day = shiftOfficeDays(-10, 1);
      const at = ctx.clock.at(day, ctx.rng(`conversations/late/${quiet.customer.id}`).int(9 * 60 + 5, 11 * 60 + 40));
      if (!fits(at) || at >= followUp.until) continue;
      quiet.lines.push({ from: "staff", at, body: followUp.body, authorId: followUp.authorId, failed: true });
      break;
    }

    // With the reminder workflow silent, the dispatcher confirms a visit by hand the workday before: the latest workday
    // before today that had a visit for someone without a thread here. Chosen by date, so it holds all day.
    for (let day = -1; day >= -8 && chosen.length < wanted; day -= 1) {
      if (!officeDay(day)) continue;
      const visit = personal.find(
        (a) => visitsOnly(a) && a.status !== "cancelled" && ctx.clock.dayOf(startOf(a)) === day && !taken.has(a.customerId) && customerOf(a) !== undefined,
      );
      const customer = visit && customerOf(visit);
      if (!visit || !customer) continue;
      const sentDay = shiftOfficeDays(day, -1);
      const at = ctx.clock.at(sentDay, ctx.rng(`conversations/late/${customer.id}`).int(15 * 60 + 10, 17 * 60 + 40));
      if (!fits(at)) break;
      const when = day - sentDay === 1 ? "tomorrow" : `on ${weekday(startOf(visit))}`;
      taken.add(customer.id);
      chosen.push({
        customer,
        channel: "sms",
        assigneeId: dispatcher.id,
        lines: [
          {
            from: "staff",
            at,
            authorId: dispatcher.id,
            body: `Hi ${hi(customer)}, it's ${firstName(dispatcher.name)} at ${shortName}. Just confirming ${first(visit.assigneeIds[0])}'s visit ${when} at ${clock12(startOf(visit))}. Reply C to confirm, or call ${company.phone} if you need to reschedule.`,
            failed: true,
          },
        ],
      });
      break;
    }
  }

  /* ── records ── */

  const recentCutoff = clock.activeAgo(300, OFFICE_HOURS);
  return chosen
    .sort((a, b) => b.lines[b.lines.length - 1].at - a.lines[a.lines.length - 1].at)
    .map((thread): Conversation => {
      // The id belongs to the customer, not to the thread's place in the list, so a link to a conversation stays good all day.
      const id = `conv_${ctx.tag}_${thread.customer.id.split("_").pop() ?? thread.customer.id}`;
      const last = thread.lines[thread.lines.length - 1];
      let trailing = 0;
      for (let i = thread.lines.length - 1; i >= 0 && thread.lines[i].from === "customer"; i -= 1) trailing += 1;
      // A customer's last word is unread while it is fresh, or for as long as it still needs an answer.
      const unreadCount = trailing > 0 && (last.at >= recentCutoff || thread.awaitsReply === true) ? trailing : 0;
      const lastInbound = thread.lines.reduce((latest, line, i) => (line.from === "customer" ? i : latest), -1);
      const lastStaff = thread.lines.reduce((latest, line, i) => (line.from === "staff" ? i : latest), -1);

      const messages = thread.lines.map((line, i): Message => {
        const channel = line.channel ?? thread.channel;
        if (line.from === "customer") return { id: `${id}_m${i + 1}`, direction: "inbound", channel, body: line.body, at: clock.iso(line.at) };
        return {
          id: `${id}_m${i + 1}`,
          direction: "outbound",
          channel,
          body: line.body,
          at: clock.iso(line.at),
          authorId: line.from === "staff" ? line.authorId : undefined,
          automated: line.from === "auto" ? true : undefined,
          workflowName: line.workflow,
          // Anything the customer answered has been read; the rest is delivered — unless GoHighLevel was gone when it was sent.
          status: line.failed ? "failed" : i < lastInbound ? "read" : "delivered",
        };
      });

      // A text that never left is not contact with the customer.
      customers.touch(thread.customer.id, thread.lines.filter((line) => !line.failed).pop()?.at ?? 0);
      const who = thread.customer.name;
      const href = paths.app.conversation(id);
      thread.lines.forEach((line, i) => {
        const channelLabel = (line.channel ?? thread.channel) === "email" ? "Email" : "SMS";
        if (line.key) automations.sent(line.key, line.at);
        if (line.failed) {
          // The same push the app logs when it sends without a connection: queued in the sync log, and worth keeping there.
          ctx.record({
            at: line.at,
            sync: { direction: "push", entity: "conversation", action: "Message sent", summary: `${channelLabel} sent to ${who}`, detail: "POST /conversations/messages · 201", recordId: thread.customer.id, key: true },
          });
        } else if (line.from === "staff") {
          const sync: SyncSeed = { direction: "push", entity: "conversation", action: "Message sent", summary: `${channelLabel} sent to ${who}`, detail: "POST /conversations/messages · 201", recordId: thread.customer.id };
          ctx.record({ at: line.at, sync, activity: i === lastStaff ? { kind: "message", actorId: line.authorId, text: `replied to ${who}`, href } : undefined });
          if (cut !== undefined) noteLastTraffic(ctx, line.at, sync);
        } else if (line.from === "customer") {
          const isCall = line.channel === "call";
          const unread = i === thread.lines.length - 1 && unreadCount > 0;
          const sync: SyncSeed = {
            direction: "pull",
            entity: "conversation",
            action: isCall ? "Call logged" : "Message received",
            summary: isCall ? `Missed call from ${who}` : `Reply from ${who}`,
            detail: "WEBHOOK InboundMessage · 200",
            recordId: thread.customer.id,
            key: unread,
          };
          ctx.record({
            at: line.at,
            sync,
            activity: unread ? { kind: "message", text: isCall ? `Missed call from ${who}` : `New message from ${who}`, href } : undefined,
            notify: unread ? { kind: "message", title: isCall ? `Missed call from ${who}` : `New message from ${who}`, body: excerpt(line.body, 110), href } : undefined,
          });
          if (cut !== undefined) noteLastTraffic(ctx, line.at, sync);
        }
      });

      return {
        id,
        companyId: company.id,
        customerId: thread.customer.id,
        channel: thread.channel,
        unreadCount,
        lastMessageAt: clock.iso(last.at),
        assigneeId: thread.assigneeId,
        starred: thread.starred ?? false,
        messages,
        ghlConversationId: ctx.rng(`conversations/ghl/${thread.customer.id}`).ghlId(),
      };
    });
}

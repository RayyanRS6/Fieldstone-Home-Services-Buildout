/**
 * The workspace's estimates. Records are collected while leads and jobs are
 * generated, then numbered EST-1001… in the order they were written.
 */
import { paths } from "@/app/paths";
import { estimateTotals } from "@/lib/estimate";
import { money } from "@/lib/format";
import type { Customer, Estimate, EstimateStatus } from "@/types";
import type { AutomationBook } from "./automations";
import type { TradeModule } from "./catalog";
import { DAY, MINUTE } from "./clock";
import type { GenContext } from "./context";
import type { CustomerBook } from "./customers";
import { type Composed, composeForJobType } from "./estimating";
import { estimateLinkArrived, ghlReach } from "./ghl";
import type { Team } from "./team";

/** Same wording as the estimate builder's default terms. */
const TERMS_DEPOSIT =
  "50% deposit to schedule, balance due on completion. Pricing valid for 30 days. Work is warrantied for 12 months from completion.";
const TERMS_ON_COMPLETION =
  "Payment is due on completion. Pricing valid for 30 days. Work is warrantied for 12 months from completion.";

export const ESTIMATE_VALID_DAYS = 30;

export interface NewEstimate {
  composed: Composed;
  /** Line ids to keep (calculator estimates); manual estimates get li_1, li_2 … */
  lineIds?: string[];
  origin: Estimate["origin"];
  status: EstimateStatus;
  customer: Customer;
  trade: TradeModule;
  createdById: string;
  createdMs: number;
  sentMs?: number;
  viewedMs?: number;
  decidedMs?: number;
  /** Flat discount; dropped when it would push the price under `floor`. */
  discount?: number;
  /** Lowest acceptable pre-tax price (the job type's range). */
  floor?: number;
}

export interface EstimateBook {
  create: (input: NewEstimate) => Estimate;
  list: Estimate[];
  /** Assign numbers and final ids by creation date. Call once, before anything copies an estimate id. */
  number: () => void;
}

/**
 * Quotes that never turned into a card on the board or a job: established
 * customers who asked for a price and let it lapse, said no, or are still
 * thinking. They bring the estimate list up to size and round out its statuses.
 * @param newProspect who asks once the prospects have all been asked, given the work they ask about
 */
export function addLooseEstimates(
  ctx: GenContext,
  book: EstimateBook,
  team: Team,
  prospects: Customer[],
  newProspect: (work: string) => Customer,
): void {
  const { clock, trades } = ctx;
  const rng = ctx.rng("estimates/loose");
  if (trades.length === 0 || book.list.length === 0) return;
  const reach = ghlReach(ctx.company, clock.nowMs);
  // Statuses nobody has yet come first: a full list of estimates shows every state at least once.
  const present = new Set(book.list.map((estimate) => estimate.status));
  const absent = (["expired", "declined", "sent", "viewed", "draft"] as const).filter((status) => !present.has(status));
  const mix: EstimateStatus[] = ["expired", "declined", "expired", "sent", "declined", "viewed", "draft", "expired", "declined", "viewed", "sent", "expired", "declined", "draft"];
  const statuses = [...absent, ...mix];
  const count = Math.min(14, Math.max(book.list.length >= 10 ? absent.length : 0, ctx.volumes.estimates - book.list.length));
  const pool = rng.shuffle(prospects);

  for (let i = 0; i < count; i += 1) {
    const status = statuses[i];
    const trade = rng.weighted(trades, (t) => t.weight);
    const projects = trade.jobTypes.filter((ref) => ref.kind === "project");
    const ref = rng.weighted(projects.length > 0 ? projects : trade.jobTypes, (candidate) => candidate.demand);
    const seller = rng.weighted(team.sellers, (s) => s.weight).member;
    // Each status has its own age: a draft is from this week, an expired quote is months old.
    // Always a working day two or more days back, like every other fixed date the office sets (see leads.ts).
    const day = clock.shiftWorkdays(-(status === "draft" ? rng.int(2, 5) : status === "expired" ? rng.int(34, 110) : status === "declined" ? rng.int(12, 100) : rng.int(2, 10)), 0);
    const minutes = rng.int(8 * 60 + 30, 17 * 60);
    const sentMs = status === "draft" ? undefined : clock.at(day, minutes);
    const createdMs = clock.at(day, minutes - rng.int(15, 75));
    // The link only reaches the customer through GoHighLevel: without it nothing is opened, and a "no" comes by phone.
    const arrived = sentMs !== undefined && estimateLinkArrived(reach, sentMs);
    const viewed = (status === "viewed" || status === "declined" || (status === "expired" && rng.chance(0.5))) && arrived;
    const viewedMs = sentMs !== undefined && viewed ? Math.min(clock.nowMs - 5 * MINUTE, sentMs + rng.int(30, 2600) * MINUTE) : undefined;
    const heardMs = viewedMs ?? sentMs;
    book.create({
      composed: composeForJobType(trade, ref, ctx.metro.taxRate, rng),
      origin: "manual",
      status: status === "viewed" && !arrived ? "sent" : status,
      customer: pool[i] ?? newProspect(ref.title),
      trade,
      createdById: seller.id,
      createdMs,
      sentMs,
      viewedMs,
      decidedMs: status === "declined" && heardMs !== undefined ? Math.min(clock.nowMs - 4 * MINUTE, heardMs + rng.int(1, 9) * DAY) : undefined,
    });
  }
}

/** Record what recently happened to estimates: written, sent, opened, decided. */
export function recordEstimateHistory(ctx: GenContext, estimates: Estimate[], customers: CustomerBook, automations: AutomationBook): void {
  const { clock } = ctx;
  const nameOf = new Map(customers.list.map((c) => [c.id, c.name]));

  for (const estimate of estimates) {
    const who = nameOf.get(estimate.customerId) ?? "Customer";
    const href = paths.app.estimate(estimate.id);
    const total = money(estimateTotals(estimate).total);
    const createdMs = Date.parse(estimate.createdAt);
    const calculator = estimate.origin === "calculator";

    ctx.record({
      at: createdMs + (calculator ? 5_000 : 0),
      sync: { direction: "push", entity: "estimate", action: "Estimate created", summary: `Estimate ${estimate.number} saved for ${who}`, detail: "POST /opportunities/:id/custom-fields · 200", recordId: estimate.id },
      activity: calculator
        ? { kind: "estimate", text: `${who} built estimate ${estimate.number} in the price calculator`, href }
        : { kind: "estimate", actorId: estimate.createdById, text: `created estimate ${estimate.number} for ${who}`, href },
    });

    if (estimate.sentAt) {
      const sentMs = Date.parse(estimate.sentAt);
      customers.touch(estimate.customerId, sentMs);
      ctx.record({
        at: sentMs,
        sync: { direction: "push", entity: "estimate", action: "Estimate sent", summary: `Estimate ${estimate.number} sent to ${who}`, detail: "PUT /opportunities/:id · 200", recordId: estimate.id, key: true },
        activity: { kind: "estimate", actorId: estimate.createdById, text: `sent estimate ${estimate.number} to ${who}`, href },
      });
      automations.fire("estimate_sent", sentMs + 30_000, who);
      // Still unopened two days on: the nudge workflow steps in.
      if (!estimate.viewedAt && clock.nowMs - sentMs > 48 * 3_600_000) automations.fire("estimate_not_viewed", sentMs + 48 * 3_600_000, who);
    }
    if (estimate.viewedAt) {
      const viewedMs = Date.parse(estimate.viewedAt);
      customers.touch(estimate.customerId, viewedMs);
      ctx.record({
        at: viewedMs,
        sync: { direction: "push", entity: "estimate", action: "Estimate viewed", summary: `${who} opened estimate ${estimate.number}`, detail: "PUT /opportunities/:id · 200", recordId: estimate.id },
        activity: { kind: "estimate", text: `${who} viewed estimate ${estimate.number}`, href },
        notify: estimate.status === "viewed" ? { kind: "estimate", title: "Estimate viewed", body: `${who} opened ${estimate.number} · ${total}`, href } : undefined,
      });
    }
    if (estimate.decidedAt) {
      const decidedMs = Date.parse(estimate.decidedAt);
      const accepted = estimate.status === "accepted";
      // Accepted from the link, or — when the link never arrived (GoHighLevel was down) — signed in person and recorded by
      // the salesperson. Either way it is news for the bell, which says which.
      const online = accepted && estimate.viewedAt !== undefined;
      customers.touch(estimate.customerId, decidedMs);
      ctx.record({
        at: decidedMs,
        sync: { direction: "push", entity: "estimate", action: `Estimate ${estimate.status}`, summary: `Estimate ${estimate.number} marked ${estimate.status}`, detail: "PUT /opportunities/:id · 200", recordId: estimate.id, key: true },
        activity: online
          ? { kind: "estimate", text: `${who} accepted estimate ${estimate.number}`, href }
          : {
              kind: "estimate",
              actorId: estimate.createdById,
              text: accepted ? `marked estimate ${estimate.number} as accepted, signed in person` : `marked estimate ${estimate.number} as ${estimate.status}`,
              href,
            },
        notify: accepted ? { kind: "estimate", title: "Estimate accepted", body: `${who} · ${estimate.number} · ${total}${online ? "" : " · signed in person"}`, href } : undefined,
      });
      if (accepted) automations.fire("estimate_accepted", decidedMs + 20_000, who);
    }
  }
}

export function createEstimateBook(ctx: GenContext): EstimateBook {
  const list: Estimate[] = [];
  const createdAt = new Map<Estimate, number>();

  return {
    list,
    create: (input) => {
      const lineItems = input.composed.lines.map((line, index) => ({
        ...line,
        id: input.lineIds?.[index] ?? `li_${index + 1}`,
      }));
      const taxRate = ctx.metro.taxRate;
      const subtotal = estimateTotals({ lineItems, discount: 0, taxRate }).subtotal;
      const discount = input.discount && subtotal - input.discount >= (input.floor ?? 0) ? input.discount : 0;
      const validFrom = input.sentMs ?? input.createdMs;
      const estimate: Estimate = {
        id: `est_${ctx.tag}_pending_${list.length}`,
        companyId: ctx.company.id,
        number: "",
        title: input.composed.title,
        customerId: input.customer.id,
        moduleId: input.trade.id,
        templateId: input.composed.templateId,
        status: input.status,
        origin: input.origin,
        lineItems,
        discount,
        taxRate,
        scope: input.composed.scope,
        terms: subtotal >= 1000 ? TERMS_DEPOSIT : TERMS_ON_COMPLETION,
        createdAt: ctx.clock.iso(input.createdMs),
        sentAt: input.sentMs === undefined ? undefined : ctx.clock.iso(input.sentMs),
        viewedAt: input.viewedMs === undefined ? undefined : ctx.clock.iso(input.viewedMs),
        decidedAt: input.decidedMs === undefined ? undefined : ctx.clock.iso(input.decidedMs),
        validUntil: ctx.clock.iso(validFrom + ESTIMATE_VALID_DAYS * DAY),
        createdById: input.createdById,
      };
      list.push(estimate);
      createdAt.set(estimate, input.createdMs);
      return estimate;
    },
    number: () => {
      list.sort((a, b) => (createdAt.get(a) ?? 0) - (createdAt.get(b) ?? 0));
      list.forEach((estimate, index) => {
        const n = 1001 + index;
        estimate.number = `EST-${n}`;
        estimate.id = `est_${ctx.tag}_${n}`;
      });
    },
  };
}

/**
 * Builds the line items of a seeded estimate the way the product would:
 * from the company's template for that kind of job, from its price book when
 * there is no template — the items the job's takeoff names, sized for the job
 * (see takeoffs.ts) — or by walking the customer-facing calculator. Whatever
 * the route, the subtotal lands inside the job type's price range.
 */
import {
  briefAnswers,
  calculatorScope,
  evaluateCalculator,
  friendlyRound,
  resultToLineItems,
  summarizeAnswers,
} from "@/lib/calculator";
import type {
  CalcAnswers,
  CalcQuestion,
  CalcService,
  EstimateLineItem,
  EstimateTemplate,
  PriceBookItem,
} from "@/types";
import type { JobTypeRef, TradeModule } from "./catalog";
import { inSentence } from "./phrases";
import { clamp, type Rng } from "./rng";
import { type Amount, type Takeoff, takeoffFor } from "./takeoffs";

type Line = Omit<EstimateLineItem, "id">;

export interface Composed {
  title: string;
  lines: Line[];
  templateId?: string;
  scope: string;
}

export interface CalculatorRun extends Composed {
  service: CalcService;
  /** Every answer on the customer's path, in words, in the order given ("None" left out). */
  choices: string[];
  /** The customer's first few answers, each after its question's short label, for the lead's notes: "System type: Heat pump · Home size: 1,850 sq ft". */
  answers: string;
  /** Calculator line ids, kept so the estimate looks exactly like one the estimator creates. */
  lineIds: string[];
}

const subtotalOf = (lines: readonly Line[]): number =>
  lines.reduce((sum, line) => (line.optional ? sum : sum + line.qty * line.unitPrice), 0);

const isHourly = (line: Line): boolean => line.unit === "hr";

/** Quantities come in whole units, hours in halves. */
const roundQty = (qty: number, unit: string): number => (unit === "hr" ? Math.round(qty * 2) / 2 : Math.round(qty));

/**
 * What grows with the size of a job: what it measures (squares, feet, hours) and what it has more than one of
 * (lights, valves). A per-fixture line is counted by the fixtures the job has, so it grows with them, not with the price.
 */
const growsWithJob = (line: Line): boolean => line.unit !== "lot" && (line.unit !== "ea" || line.qty >= 2) && !/per fixture/i.test(line.name);

const fromBook = (item: PriceBookItem, qty: number): Line => ({
  kind: item.kind,
  name: item.name,
  description: item.description,
  qty,
  unit: item.unit,
  unitPrice: item.unitPrice,
  unitCost: item.unitCost,
});

const inRange = (lines: readonly Line[], low: number, high: number): boolean => {
  const subtotal = subtotalOf(lines);
  return subtotal >= low && subtotal <= high;
};

const HAUL_AWAY = /dispos|haul|dump/i;
const permitIn = (book: readonly PriceBookItem[]): PriceBookItem | undefined => book.find((item) => item.kind === "permit");
const haulAwayIn = (book: readonly PriceBookItem[]): PriceBookItem | undefined =>
  book.find((item) => item.kind === "other" && HAUL_AWAY.test(item.name));

/**
 * A takeoff's description of the work, then the fees this estimate actually carries:
 * "… The price includes the mechanical permit and inspection, and the old equipment removal and disposal."
 */
function scopeWithFees(description: string, lines: readonly Line[]): string {
  const fees = lines
    .filter((line) => !line.optional && (line.kind === "permit" || (line.kind === "other" && HAUL_AWAY.test(line.name))))
    .map((line) => `the ${line.name.charAt(0).toLowerCase()}${line.name.slice(1)}`);
  return fees.length > 0 ? `${description} The price includes ${fees.join(", and ")}.` : description;
}

/** The hourly rate for `hours` of work: a crew's from four hours up, one technician's below. */
function rateFor(book: readonly PriceBookItem[], hours: number): PriceBookItem | undefined {
  const hourly = book.filter((item) => item.kind === "labor" && item.unit === "hr");
  const crew = hourly.find((item) => /crew|team/i.test(item.name));
  const solo = hourly.find((item) => !/crew|team/i.test(item.name));
  return (hours >= 4 ? crew : solo) ?? hourly[0];
}

/** The job is a size bigger or smaller than it was drawn: aim a little inside the range edge it missed. */
const resize = (subtotal: number, low: number, high: number): number => ((subtotal < low ? low * 1.04 : high * 0.96) / subtotal) ** 1.6;

/**
 * The template's rows, sized for this job. A job a size bigger or smaller than the template's has more or fewer
 * of everything it measures and counts; the crew's hours follow, less than in step. Customers with a bigger job
 * in mind take the add-ons the template only offers. Returns nothing when the template cannot be brought into range.
 */
function fromTemplate(template: EstimateTemplate, low: number, high: number, target: number, rng: Rng): Line[] | undefined {
  const base = subtotalOf(template.lineItems);
  let size = (base > 0 ? target / base : 1) * rng.float(0.94, 1.06);
  const takes = template.lineItems.map((line) => line.optional === true && rng.chance(target > base * 1.05 ? 0.45 : 0.2));
  for (let pass = 0; pass < 5; pass += 1) {
    const [least, most, fewest, longest] = pass < 2 ? [0.7, 1.6, 0.8, 1.4] : [0.5, 2.6, 0.6, 2];
    const factor = clamp(size, least, most);
    const hours = clamp(1 + (factor - 1) * 0.75, fewest, longest);
    const lines = template.lineItems.map((line): Line => {
      if (!growsWithJob(line)) return { ...line };
      return { ...line, qty: Math.max(1, roundQty(line.qty * (isHourly(line) ? hours : factor), line.unit)) };
    });
    const subtotal = subtotalOf(lines);
    if (subtotal >= low && subtotal <= high) {
      lines.forEach((line, index) => {
        if (takes[index] && subtotalOf(lines) + line.qty * line.unitPrice <= high) delete line.optional;
      });
      return lines;
    }
    size = factor * resize(subtotal, low, high);
  }
  return undefined;
}

/** One row of a takeoff being sized: the item, the amounts it allows and how many this job has. */
interface Sizing {
  item: PriceBookItem;
  small: number;
  large: number;
  offered: boolean;
  qty: number;
}

/** The smallest change to a quantity: half an hour, or one of anything else. */
const stepOf = (sizing: Sizing): number => (sizing.item.unit === "hr" ? 0.5 : 1);

/**
 * Rows from the price book, as the job's takeoff lists them: each item sized for this job, the crew's hours,
 * one line for what the book has no item for, then the permit and haul-away. Items come only from those the book
 * has for the job's own service category, so nothing lands on an estimate for sharing a word with the job.
 * Returns nothing when the takeoff cannot be priced inside the job's range.
 */
function fromTakeoff(trade: TradeModule, ref: JobTypeRef, takeoff: Takeoff, low: number, high: number, target: number, rng: Rng): Line[] | undefined {
  const book = trade.priceBook.filter((item) => item.active && (!item.categoryIds || item.categoryIds.includes(ref.category.id)));
  /** Where this job falls among jobs of its kind: 0 the smallest, 1 the largest. */
  const size = clamp((target - low) / Math.max(1, high - low), 0, 1);
  const rows: Sizing[] = [];
  const add = (item: PriceBookItem, amount: Amount, offered: boolean): void => {
    const [small, large] = typeof amount === "number" ? [amount, amount] : amount;
    const at = clamp(size + rng.float(-0.12, 0.12), 0, 1);
    // An extra only some jobs need ("none to one chimney kit") is on the larger half of them, from half its largest amount.
    const qty = small > 0 ? small + (large - small) * at : at < 0.5 ? 0 : large * at;
    rows.push({ item, small, large, offered, qty: roundQty(qty, item.unit) });
  };

  for (const [pattern, amount, offered] of takeoff.items) {
    const item = book.find((candidate) => pattern.test(candidate.name));
    if (item) add(item, amount, offered === "optional");
  }
  if (takeoff.hours !== undefined) {
    const [small, large] = typeof takeoff.hours === "number" ? [takeoff.hours, takeoff.hours] : takeoff.hours;
    const by = takeoff.by;
    const rate = (by ? book.find((item) => item.unit === "hr" && by.test(item.name)) : undefined) ?? rateFor(book, small + (large - small) * size);
    if (rate) add(rate, takeoff.hours, false);
  }
  const fees: Line[] = [];
  const permit = takeoff.permit ? permitIn(book) : undefined;
  const haulAway = takeoff.haul ? haulAwayIn(book) : undefined;
  if (permit) fees.push(fromBook(permit, 1));
  if (haulAway) fees.push(fromBook(haulAway, 1));
  const linesOf = (): Line[] =>
    rows.filter((row) => row.qty > 0).map((row) => (row.offered ? { ...fromBook(row.item, row.qty), optional: true } : fromBook(row.item, row.qty)));

  const { rest } = takeoff;
  const [fewest, most] = rest ? rest.share : [0, 0];
  for (let pass = 0; pass < 8; pass += 1) {
    const lines = linesOf();
    const listed = subtotalOf(lines) + subtotalOf(fees);
    // The rest line is its share of the whole: between `fewest` and `most` of the price.
    const restLow = (listed * fewest) / (1 - fewest);
    const restHigh = (listed * most) / (1 - most);
    const over = listed + restLow > high;
    if (over || listed + restHigh < low) {
      // The job is a size smaller or bigger than drawn: resize what grows with it, a step at least. A room can be
      // smaller than the takeoff's smallest; the crew is never quicker than on its smallest job.
      const factor = resize(listed + (over ? restLow : restHigh), low, high);
      let moved = false;
      for (const row of rows) {
        if (row.offered || row.large <= row.small || row.qty <= 0) continue;
        const step = stepOf(row);
        let qty = roundQty(row.qty * factor, row.item.unit);
        if (qty === row.qty) qty += over ? -step : step;
        const fewestOf = row.small * (row.item.unit === "hr" ? 1 : 0.6);
        qty = clamp(qty, row.small > 0 ? Math.max(step, roundQty(fewestOf, row.item.unit)) : step, roundQty(row.large * 1.4, row.item.unit));
        moved ||= qty !== row.qty;
        row.qty = qty;
      }
      if (moved) continue;
      // Nothing left to resize: an extra only some jobs need comes off, or goes on.
      const extra = over
        ? [...rows].reverse().find((row) => row.small === 0 && row.qty > 0 && !row.offered)
        : rows.find((row) => row.small === 0 && row.qty === 0 && !row.offered);
      if (!extra) return undefined;
      extra.qty = over ? 0 : Math.max(stepOf(extra), roundQty(extra.large / 2, extra.item.unit));
      continue;
    }
    if (!rest) return [...lines, ...fees];
    let amount = Math.round(clamp(clamp(target - listed, restLow, restHigh), low - listed, high - listed) / 5) * 5;
    if (listed + amount > high) amount -= 5;
    if (listed + amount < low) amount += 5;
    // A few dollars of "fittings" is not worth a line.
    if (amount < 20) return listed >= low && listed <= high ? [...lines, ...fees] : undefined;
    const unitCost = Math.round(amount * (1 - rng.float(trade.profile.margin[0], trade.profile.margin[1])));
    const line: Line = rest.equipment
      ? { kind: "equipment", name: rest.name, qty: 1, unit: "ea", unitPrice: amount, unitCost }
      : { kind: "material", name: rest.name, qty: 1, unit: "lot", unitPrice: amount, unitCost };
    return [...lines, line, ...fees];
  }
  return undefined;
}

/**
 * Crew hours and one line for everything else, for a job there is no takeoff for: plain rows rather than items
 * that only share a word with the job. A permit and haul-away go on the kinds of job that need them.
 */
function laborAndMaterials(trade: TradeModule, ref: JobTypeRef, low: number, high: number, target: number, rng: Rng): Line[] | undefined {
  const book = trade.priceBook.filter((item) => item.active);
  const hours = Math.max(1, Math.round(ref.type.typicalHours * 2) / 2);
  const rate = rateFor(book, hours);
  if (!rate) return undefined;
  const { profile } = trade;
  // Labor is kept to its usual share of the price.
  const share = clamp(profile.costMix.labor + profile.costMix.subcontractors + 0.1, 0.3, 0.75);
  const affordable = Math.floor((target * share * 2) / rate.unitPrice) / 2;
  const lines: Line[] = [fromBook(rate, clamp(hours, 1, Math.max(1, affordable)))];
  if (profile.permitted.test(ref.title)) {
    for (const fee of [permitIn(book), haulAwayIn(book)]) {
      if (fee && subtotalOf(lines) + fee.unitPrice < target) lines.push(fromBook(fee, 1));
    }
  }
  const rest = Math.round(target - subtotalOf(lines));
  if (rest >= Math.max(25, target * 0.04)) {
    const margin = rng.float(profile.margin[0], profile.margin[1]);
    lines.push({
      kind: "material",
      name: profile.supplies,
      description: `Everything supplied for the ${inSentence(ref.title)}`,
      qty: 1,
      unit: "lot",
      unitPrice: rest,
      unitCost: Math.round(rest * (1 - margin)),
    });
  }
  return inRange(lines, low, high) ? lines : undefined;
}

/** Plain labor-and-materials rows at the target price, for trades without a price book. */
function flatRows(trade: TradeModule, ref: JobTypeRef, target: number, rng: Rng): Line[] {
  const price = Math.max(1, Math.round(target));
  const margin = rng.float(trade.profile.margin[0], trade.profile.margin[1]);
  const hours = Math.max(1, Math.round(ref.type.typicalHours));
  const extras = price >= 2500 ? Math.round((price * 0.07) / 5) * 5 : 0;
  const rate = Math.max(1, Math.round((price * (price >= 600 ? 0.46 : 0.7)) / hours));
  const materials = price - extras - rate * hours;
  const lines: Line[] = [
    {
      kind: "labor",
      name: `${ref.title} labor`,
      qty: hours,
      unit: "hr",
      unitPrice: rate,
      unitCost: Math.round(rate * (1 - margin - 0.06)),
    },
  ];
  if (materials > 0) {
    lines.push({
      kind: "material",
      name: "Materials and supplies",
      description: `Everything needed for the ${inSentence(ref.title)}`,
      qty: 1,
      unit: "lot",
      unitPrice: materials,
      unitCost: Math.round(materials * (1 - margin + 0.06)),
    });
  }
  if (extras > 0) {
    lines.push({
      kind: "permit",
      name: "Permit, disposal and site cleanup",
      qty: 1,
      unit: "ea",
      unitPrice: extras,
      unitCost: Math.round(extras * 0.62),
    });
  }
  return lines;
}

/**
 * Line items for one job type, priced inside its range.
 * @param taxRate the estimate's tax rate — the pre-tax ceiling is lowered so the total stays in range too
 */
export function composeForJobType(trade: TradeModule, ref: JobTypeRef, taxRate: number, stream: Rng): Composed {
  // Its own draws: however an estimate is itemized, the rest of the stream decides the same things.
  const rng = stream.fork(`estimate/${stream.next()}`);
  const low = ref.type.priceFrom;
  const high = Math.max(low, ref.type.priceTo / (1 + taxRate));
  const target = low + (high - low) * rng.float(0.08, 0.85) ** 1.25;

  const templated = ref.template ? fromTemplate(ref.template, low, high, target, rng) : undefined;
  if (ref.template && templated) {
    return { title: ref.title, lines: templated, templateId: ref.template.id, scope: ref.template.scope };
  }
  // The takeoff says what the work is; the estimate adds the fees it priced. Never the category's marketing line.
  const takeoff = takeoffFor(trade.id, ref.title);
  const itemized = takeoff ? fromTakeoff(trade, ref, takeoff, low, high, target, rng) : undefined;
  if (takeoff && itemized) return { title: ref.title, lines: itemized, scope: scopeWithFees(takeoff.scope, itemized) };
  const scope = `${ref.title}, quoted as labor and materials. The price includes permits where they are required, daily cleanup and a walkthrough of the finished work.`;
  const priced = laborAndMaterials(trade, ref, low, high, target, rng);
  if (priced) return { title: ref.title, lines: priced, scope };
  return { title: ref.title, lines: flatRows(trade, ref, clamp(friendlyRound(target), low, high), rng), scope };
}

/* ── Calculator ────────────────────────────────────────────────────────── */

function answerFor(question: CalcQuestion, rng: Rng): CalcAnswers[string] {
  switch (question.type) {
    case "single":
      // Badged options ("Most popular") are what most customers pick.
      return rng.weighted(question.options, (option) => (option.badge ? 3 : 1)).id;
    case "multi": {
      const picked = question.options.filter(() => rng.chance(0.3)).map((option) => option.id);
      const short = (question.min ?? 0) - picked.length;
      if (short <= 0) return picked;
      const rest = question.options.filter((option) => !picked.includes(option.id));
      return [...picked, ...rng.sample(rest, short).map((option) => option.id)];
    }
    case "number": {
      if (question.presets && question.presets.length > 0 && rng.chance(0.5)) return rng.pick(question.presets).value;
      const steps = Math.max(0, Math.floor((question.max - question.min) / question.step));
      const around = Math.round((question.defaultValue - question.min) / question.step);
      return question.min + clamp(around + rng.int(-4, 6), 0, steps) * question.step;
    }
  }
}

/** Fill in one calculator service the way a homeowner would and return the estimate it produces. */
export function runCalculator(trade: TradeModule, service: CalcService, rng: Rng): CalculatorRun {
  const rangePct = trade.calculator?.rangePct ?? 0.1;
  let answers: CalcAnswers = {};
  let result = evaluateCalculator(service, answers, rangePct);
  // A flow never has more steps than questions; the bound only guards against a malformed service.
  for (let step = 0; step <= service.questions.length && result.current; step += 1) {
    answers = { ...answers, [result.current.id]: answerFor(result.current, rng) };
    result = evaluateCalculator(service, answers, rangePct);
  }
  const costRatio = 1 - (trade.profile.margin[0] + trade.profile.margin[1]) / 2;
  const items = resultToLineItems(result, costRatio);
  const given = summarizeAnswers(service, answers).filter((entry) => entry.answer !== "None");
  return {
    service,
    title: service.name,
    lines: items.map(({ id: _id, ...line }) => line),
    lineIds: items.map((item) => item.id),
    // What the customer chose, the way the office reads it back ("Steadiness: A little unsteady", never the bare
    // answer) — the same words the live estimator writes. The flow's own sales line says nothing about this job.
    scope: calculatorScope(service, answers),
    choices: given.map((entry) => entry.answer),
    answers: briefAnswers(service, answers),
  };
}

/** Calculator-style rows for a module that has no calculator configured yet: one base line plus two choices. */
export function composeLikeCalculator(trade: TradeModule, ref: JobTypeRef, taxRate: number, rng: Rng): Composed {
  const low = ref.type.priceFrom;
  const high = Math.max(low, ref.type.priceTo / (1 + taxRate));
  const total = clamp(friendlyRound(low + (high - low) * rng.float(0.1, 0.7)), low, high);
  const costRatio = 1 - (trade.profile.margin[0] + trade.profile.margin[1]) / 2;
  const upgrade = total >= 1200 ? friendlyRound(total * rng.float(0.08, 0.16)) : 0;
  const base = total - upgrade;
  const row = (name: string, amount: number): Line => ({
    kind: "other",
    name,
    qty: 1,
    unit: "ea",
    unitPrice: amount,
    unitCost: Math.round(amount * costRatio),
  });
  return {
    title: ref.title,
    lines: upgrade > 0 ? [row(`${ref.title}, standard scope`, base), row("Upgraded materials and finish", upgrade)] : [row(`${ref.title}, standard scope`, base)],
    scope: `${ref.title}, built by the customer in the online price calculator. Final pricing is confirmed after a site visit.`,
  };
}

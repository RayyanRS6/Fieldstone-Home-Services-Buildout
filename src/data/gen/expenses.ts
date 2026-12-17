/**
 * Four months of expenses, sized to the business plan (gen/analytics.ts) so
 * Finance's lists add up to the analytics' expenses, month by month:
 *
 *   job costs  the materials, subcontractors and permits of the jobs on record,
 *              logged against them (they add up exactly to each job's costs),
 *              and what the rest of the work cost — job costs that belong to no
 *              single job on record: semi-monthly field payroll (crews are paid
 *              through payroll, never per job), weekly supplier invoices,
 *              subcontractor invoices and a monthly disposal statement.
 *   overhead   office and sales payroll, truck leases, fuel (receipts and the
 *              fleet card), rent, utilities, insurance, marketing, software,
 *              phones, and the odd tool, uniform or team lunch.
 *
 * Every month the history covers adds up to the plan's expenses for it — the
 * payables take up the difference, so a month whose jobs on record bought a
 * lot leaves the rest of the work less to pay — and the month in progress to
 * its forecast up to yesterday.
 *
 * Everything is dated yesterday or earlier, except a couple of purchases made
 * "so many minutes ago" — so the list keeps its order, and each expense its id,
 * at any time of day.
 */
import { paths } from "@/app/paths";
import { BRAND } from "@/config/brand";
import { EXPENSE_CATEGORY } from "@/data/labels";
import { PLAN_BY_ID } from "@/data/plans";
import { money } from "@/lib/format";
import type { Expense, JobCosts } from "@/types";
import type { BusinessPlan, PlannedMonth } from "./analytics";
import { DAY, HOUR, label, OFFICE_HOURS } from "./clock";
import type { GenContext } from "./context";
import type { JobDraft } from "./drafts";
import { forSelling, inSentence } from "./phrases";
import { clamp, type Rng } from "./rng";
import type { Team } from "./team";

const HISTORY_DAYS = 120;

type Entry = Omit<Expense, "id" | "companyId" | "status" | "date">;
/** `fixed`: a bill or a payable — never pending, never rejected. `sliding`: dated "so many minutes ago". `topUp`: a payable that takes up its month's difference. */
type Draft = Entry & { ms: number; fixed?: boolean; sliding?: boolean; topUp?: boolean };

const cents = (value: number): number => Math.round(value * 100) / 100;

/** Split a whole-dollar total into `parts` amounts with cents that add up to it exactly, largest first. */
function split(total: number, parts: number, rng: Rng): number[] {
  if (parts <= 1 || total < parts * 20) return [total];
  const weights = Array.from({ length: parts }, (_, i) => rng.float(0.5, 1) / (i + 1));
  const sum = weights.reduce((a, b) => a + b, 0);
  const amounts = weights.slice(0, -1).map((w) => cents((total * w) / sum));
  return [...amounts, cents(total - amounts.reduce((a, b) => a + b, 0))].sort((a, b) => b - a);
}

/**
 * Suppliers that only sell part of a trade's range: a tile showroom has no toilets, a paint store no exhaust fans.
 * Every other supplier of a trade sells all of it.
 */
const SPECIALISTS: Record<string, RegExp> = {
  "Floor & Decor": /tile|floor|plank|hardwood|baseboard|backer|thinset|grout/i,
  "The Tile Shop": /tile|grout|thinset|backer/i,
  Daltile: /tile/i,
  "Sherwin-Williams": /paint|primer|stain|caulk/i,
};

/** Where a purchase was made: a supplier that sells everything on the receipt. A receipt that names nothing comes from a full-line supplier. */
function supplierOf(vendors: string[], items: string[], rng: Rng): string {
  const sells = vendors.filter((vendor) => {
    const range = SPECIALISTS[vendor];
    return range === undefined || (items.length > 0 && items.every((item) => range.test(item)));
  });
  return rng.pick(sells.length > 0 ? sells : vendors);
}

/** Round each amount to whole dollars and put what rounding lost on the last one, so the total is unchanged. */
function wholeDollars(amounts: number[], total: number): number[] {
  const rounded = amounts.map(Math.round);
  rounded[rounded.length - 1] += total - rounded.reduce((a, b) => a + b, 0);
  return rounded;
}

/** Every expense of the last four months, newest first. */
export function buildExpenses(ctx: GenContext, team: Team, jobs: JobDraft[], plan: BusinessPlan): Expense[] {
  const { clock, company, metro, volumes, trades } = ctx;
  const office = team.office[0] ?? team.owner;
  const horizon = clock.at(-HISTORY_DAYS, 0);
  const yesterday = clock.at(-1, 0);
  const drafts: Draft[] = [];
  const recently = ctx.rng("expenses/recent");
  /**
   * Log an expense. Anything that would be dated yesterday or today is logged
   * "so many office minutes ago" instead, so that everything recent slides with
   * the clock together and keeps its order (the rule leads.ts explains).
   */
  const add = (ms: number, entry: Entry, options: { fixed?: boolean; sliding?: boolean; topUp?: boolean } = {}): void => {
    const slides = options.sliding === true || ms >= yesterday;
    const placed = !options.sliding && ms >= yesterday ? clock.activeAgo(recently.int(430, 600), OFFICE_HOURS) : ms;
    drafts.push({ ...entry, ms: Math.max(placed, horizon), fixed: options.fixed, sliding: slides, topUp: options.topUp });
  };
  /** The plan's month a moment falls in (the history never reaches past its twelve months). */
  const monthOf = (ms: number): PlannedMonth => plan.months.find((month) => ms >= month.start && ms < month.end) ?? plan.months[plan.months.length - 1];

  /* ── job costs of the jobs on record (crews are paid through payroll, below) ── */

  for (const draft of jobs) {
    const { job, trade } = draft;
    const rng = ctx.rng(`expenses/job/${job.id}`);
    // Costs are logged on days already worked; a job that has not started yet bought its materials this week.
    const worked = draft.workdays.filter((day) => day < 0);
    const firstDay = Math.min(draft.workdays[0], -1);
    const lastDay = worked.length > 0 ? worked[worked.length - 1] : -1;
    // Jobs that finished before the expense history starts are left out.
    if (clock.at(lastDay, 12 * 60) < horizon) continue;
    const during = (share: number): number => {
      const from = clock.at(Math.min(firstDay, lastDay), 7 * 60 + 30);
      return from + (clock.at(lastDay, 16 * 60 + 30) - from) * share;
    };
    // What was bought, by name where a staff-built estimate names it. A one-line "Equipment and materials" says nothing
    // a receipt would, and a calculator estimate's lines are the customer's answers, not a parts list.
    const materialNames = (draft.estimate?.origin === "manual" ? draft.estimate.lineItems : [])
      .filter((line) => !line.optional && (line.kind === "material" || line.kind === "equipment") && line.unit !== "lot")
      .sort((a, b) => b.qty * b.unitCost - a.qty * a.unitCost)
      .map((line) => line.name);

    const log = (bucket: Exclude<keyof JobCosts, "labor">): void => {
      const total = job.costs[bucket];
      if (total <= 0) return;
      if (bucket === "materials") {
        split(total, total >= 2500 ? rng.int(2, 3) : total >= 600 ? rng.int(1, 2) : 1, rng).forEach((amount, i) => {
          const items = materialNames.slice(i * 2, i * 2 + 2);
          // The big order goes in just before the crew arrives; top-ups happen during the job.
          add(i === 0 ? clock.at(firstDay - rng.int(0, 2), rng.int(7 * 60, 15 * 60)) : during(rng.float(0.2, 0.9)), {
            category: "materials",
            vendor: supplierOf(trade.profile.vendors, items, rng),
            description: `${items.join("; ") || (i === 0 ? `Materials for the ${inSentence(draft.ref.title)}` : "Additional materials and supplies")} · ${job.number}`,
            amount,
            jobId: job.id,
            memberId: i === 0 && rng.chance(0.5) ? office.id : job.leadTechId || office.id,
            hasReceipt: rng.chance(0.92),
            paymentMethod: amount >= 3000 ? "ach" : "card",
          });
        });
      } else if (bucket === "subcontractors") {
        const parts = wholeDollars(split(total, total >= 4000 ? 2 : 1, rng), total);
        // Trades the job calls in: drywall after a repipe, an excavator for a sewer line — never a crane for a duct repair.
        const called = forSelling(trade.profile.subs, draft.subject);
        const specialties = rng.sample(called.length > 0 ? called : trade.profile.subs.map((line) => line.value), parts.length);
        parts.forEach((amount, i) => {
          const specialty = specialties[i % specialties.length];
          add(during(rng.float(0.35, 1)), {
            category: "subcontractor",
            vendor: `${rng.pick(metro.landmarks)} ${specialty}`,
            description: `${specialty} subcontract · ${job.number}`,
            amount,
            jobId: job.id,
            memberId: office.id,
            hasReceipt: rng.chance(0.85),
            paymentMethod: rng.chance(0.6) ? "check" : "ach",
          });
        });
      } else {
        const hauling = total >= 400 ? cents(total * rng.float(0.35, 0.5)) : 0;
        add(clock.at(firstDay - rng.int(1, 4), rng.int(9 * 60, 15 * 60)), {
          category: "other",
          vendor: metro.permitOffice,
          description: `Permit and inspection fees · ${job.number}`,
          amount: cents(total - hauling),
          jobId: job.id,
          memberId: office.id,
          hasReceipt: true,
          paymentMethod: "card",
        });
        if (hauling > 0) {
          add(during(rng.float(0.5, 1)), {
            category: "other",
            vendor: metro.hauler,
            description: `Dumpster and haul-away · ${job.number}`,
            amount: hauling,
            jobId: job.id,
            memberId: office.id,
            hasReceipt: rng.chance(0.9),
            paymentMethod: "card",
          });
        }
      }
    };
    (["materials", "subcontractors", "other"] as const).forEach(log);
  }
  const jobEntries = drafts.length;

  /* ── overhead bills, sized to the plan's month ── */

  const seats = team.members.length;
  const drivers = [...team.techs, ...team.sales];
  const createdMs = Date.parse(company.createdAt);
  const bills = ctx.rng("expenses/bills");

  /** One entry on `dayOfMonth` in each month of the history. A bill appears once it is two days old. */
  const monthly = (dayOfMonth: number, build: (month: PlannedMonth, monthLabel: string) => Entry, allowed: (ms: number) => boolean = () => true): void => {
    for (let offset = -4; offset <= 0; offset += 1) {
      const first = new Date(clock.monthStart(offset));
      const ms = new Date(first.getFullYear(), first.getMonth(), dayOfMonth, bills.int(6, 10), bills.int(0, 59)).getTime();
      const entry = build(monthOf(ms), label.month(ms));
      if (ms >= horizon && ms < yesterday && allowed(ms) && entry.amount > 0) add(ms, entry, { fixed: true });
    }
  };

  // The platform subscription: not during a trial, not before the account existed, and not once billing has started failing.
  const tier = PLAN_BY_ID[company.plan];
  const price = company.mrr > 0 ? company.mrr : tier.priceMonthly;
  // Counted from midnight, not from this minute: a cutoff that moved through the day let a charge appear between two reloads of the same day.
  const billingStopped = company.status === "suspended" || company.status === "past_due" ? clock.at(-38, 0) : Number.POSITIVE_INFINITY;
  const subscription = (description: string): Entry => ({
    category: "software",
    vendor: BRAND.name,
    description,
    amount: price,
    memberId: team.owner.id,
    hasReceipt: true,
    paymentMethod: "card",
  });
  if (company.status !== "trial") {
    monthly(clamp(new Date(company.createdAt).getDate(), 1, 28), () => subscription(`${tier.name} plan, monthly subscription`), (ms) => ms >= createdMs - HOUR && ms < billingStopped);
    // A brand-new account pays its first month at signup.
    if (clock.dayOf(createdMs) > -28 && !drafts.some((d) => d.vendor === BRAND.name)) {
      add(Math.min(createdMs + 20 * 60_000, clock.nowMs - HOUR), subscription(`${tier.name} plan, first month`), { fixed: true });
    }
  }
  monthly(3, () => ({ category: "software", vendor: "GoHighLevel", description: "CRM and automation, monthly", amount: seats >= 10 ? 297 : 97, memberId: team.owner.id, hasReceipt: true, paymentMethod: "card" }));
  monthly(12, () => ({ category: "software", vendor: "QuickBooks Online", description: "Accounting, monthly", amount: seats >= 10 ? 120 : 65, memberId: office.id, hasReceipt: true, paymentMethod: "card" }));
  monthly(1, () => ({ category: "software", vendor: "Google Workspace", description: `Email and docs, ${seats} users`, amount: cents(seats * 14.4), memberId: office.id, hasReceipt: true, paymentMethod: "card" }));
  monthly(15, (month) => ({
    category: "insurance",
    vendor: "Next Insurance",
    description: "General liability and commercial auto, monthly premium",
    amount: Math.round(month.overhead.liability),
    memberId: team.owner.id,
    hasReceipt: true,
    paymentMethod: "ach",
  }));
  monthly(20, (month) => ({
    category: "insurance",
    vendor: "Pie Insurance",
    description: "Workers' compensation, monthly premium",
    amount: Math.round(month.overhead.workersComp),
    memberId: team.owner.id,
    hasReceipt: true,
    paymentMethod: "ach",
  }));
  const landlord = `${bills.pick(metro.landmarks)} Business Park`;
  monthly(1, (month, name) => ({
    category: "office",
    vendor: landlord,
    description: `Shop and office lease, ${name}`,
    amount: Math.round(month.overhead.rent / 25) * 25,
    memberId: team.owner.id,
    hasReceipt: true,
    paymentMethod: "ach",
  }));
  monthly(18, (month, name) => ({
    category: "office",
    vendor: metro.utility,
    description: `Shop utilities, ${name}`,
    amount: cents(month.overhead.utilities),
    memberId: office.id,
    hasReceipt: true,
    paymentMethod: "ach",
  }));
  monthly(22, () => ({ category: "office", vendor: "Verizon Wireless", description: `Team phones and tablets, ${seats} lines`, amount: cents(seats * 38.5 + 24), memberId: office.id, hasReceipt: true, paymentMethod: "card" }));
  monthly(5, (month, name) => ({
    category: "marketing",
    vendor: "Meta Ads",
    description: `Facebook and Instagram lead ads, ${name}`,
    amount: cents(month.overhead.marketing * 0.15),
    memberId: team.owner.id,
    hasReceipt: true,
    paymentMethod: "card",
  }));

  const fixedCount = drafts.length - jobEntries;
  const rng = ctx.rng("expenses/running");
  const budget = Math.max(volumes.scale > 0 ? 24 : Math.round(6 + seats * 3), volumes.expenses - jobEntries - fixedCount);
  const someDay = (): number => clock.at(-rng.int(2, HISTORY_DAYS - 1), rng.int(6 * 60 + 30, 18 * 60));
  const fuel = (): Entry => ({
    category: "fuel",
    vendor: rng.pick(metro.fuel),
    description: rng.chance(0.85) ? "Fuel, service truck" : "Fuel and DEF, box truck",
    amount: cents(rng.float(54, 138)),
    memberId: rng.pick(drivers.length > 0 ? drivers : [team.owner]).id,
    hasReceipt: rng.chance(0.82),
    paymentMethod: "card",
  });

  // Google Ads bills weekly: most of the marketing budget.
  const weeks = Math.min(17, Math.max(4, Math.round(budget * 0.14)));
  for (let week = 0; week < weeks; week += 1) {
    const ms = clock.at(-Math.round((week * HISTORY_DAYS) / weeks) - 1, rng.int(1, 5) * 60);
    const month = monthOf(ms);
    const days = (month.end - month.start) / DAY;
    add(ms, {
      category: "marketing",
      vendor: "Google Ads",
      description: `Search campaigns, week of ${label.date(ms - 6 * DAY)}`,
      amount: cents(Math.max(85, (month.overhead.marketing * 0.6 * HISTORY_DAYS) / (weeks * days)) * rng.float(0.85, 1.15)),
      memberId: team.owner.id,
      hasReceipt: true,
      paymentMethod: "card",
    });
  }
  // Fuel: whoever drove fills up.
  const fills = Math.round(budget * 0.5);
  for (let i = 0; i < fills; i += 1) add(someDay(), fuel());

  const toolNames = ctx.trades.length > 0 ? ctx.trades.flatMap((t) => t.profile.tools) : ["Cordless tool kit"];
  const oneOffs: (() => Entry)[] = [
    () => ({ category: "office", vendor: rng.pick(["Staples", "Amazon Business", "Costco Business Center"]), description: rng.pick(["Printer paper, toner and invoice books", "Break room and cleaning supplies", "Shelving for the parts room", "Label printer and job folders"]), amount: cents(rng.float(38, 290)), memberId: office.id, hasReceipt: rng.chance(0.9), paymentMethod: "card" }),
    () => ({ category: "equipment", vendor: rng.pick(["Home Depot Pro", "Northern Tool + Equipment", "Milwaukee Tool", "Amazon Business"]), description: rng.pick(toolNames), amount: cents(rng.float(140, 1650)), memberId: rng.pick(team.techs.length > 0 ? team.techs : [team.owner]).id, hasReceipt: rng.chance(0.9), paymentMethod: "card" }),
    () => ({ category: "fuel", vendor: rng.pick(["Discount Tire", "Jiffy Lube", "Firestone Complete Auto Care"]), description: rng.pick(["Oil change and inspection, truck 3", "Two front tires, service van", "Brake pads and rotors, truck 1", "Alignment and tire rotation"]), amount: cents(rng.float(84, 940)), memberId: rng.pick(drivers.length > 0 ? drivers : [team.owner]).id, hasReceipt: true, paymentMethod: "card" }),
    () => ({ category: "office", vendor: "Cintas", description: "Uniform service and shop towels", amount: cents(Math.max(48, seats * 9.5) * rng.float(0.9, 1.15)), memberId: office.id, hasReceipt: true, paymentMethod: "ach" }),
    () => ({ category: "marketing", vendor: rng.pick(["Nextdoor Ads", "Yelp Ads", "Vistaprint", "Local Services Ads"]), description: rng.pick(["Neighborhood sponsorship", "Enhanced profile and call tracking", "Yard signs and door hangers", "Truck magnets and business cards"]), amount: cents(rng.float(60, 420)), memberId: team.owner.id, hasReceipt: rng.chance(0.9), paymentMethod: "card" }),
    () => ({ category: "other", vendor: rng.pick(["State Contractors Board", "Chamber of Commerce", "Trade Skills Academy"]), description: rng.pick(["License renewal", "Annual membership dues", "Continuing-education course, two technicians"]), amount: cents(rng.float(95, 520)), memberId: team.owner.id, hasReceipt: true, paymentMethod: rng.chance(0.5) ? "check" : "card" }),
    () => ({ category: "office", vendor: rng.pick(["Chick-fil-A", "Jersey Mike's", "Panera Bread"]), description: "Team lunch, monthly safety meeting", amount: cents(rng.float(64, 240)), memberId: office.id, hasReceipt: rng.chance(0.8), paymentMethod: "card" }),
  ];
  const oneOffCount = Math.max(0, budget - weeks - fills - 2);
  for (let i = 0; i < oneOffCount; i += 1) add(someDay(), oneOffs[i % oneOffs.length]());

  // The two newest: bought in the last few working hours and logged from the truck.
  add(clock.activeAgo(rng.int(190, 420), OFFICE_HOURS), oneOffs[1](), { sliding: true });
  add(clock.activeAgo(rng.int(25, 170), OFFICE_HOURS), fuel(), { sliding: true });

  /* ── payables: payroll, trucks, fuel cards, suppliers and subs — the rest of the business ── */

  const payables = ctx.rng("expenses/payables");
  const monthName = (month: PlannedMonth): string => label.month(month.start);
  /** A pay or billing date, moved back to the Friday before when it falls on a weekend. */
  const businessDay = (ms: number): number => {
    const weekday = new Date(ms).getDay();
    return weekday === 6 ? ms - DAY : weekday === 0 ? ms - 2 * DAY : ms;
  };
  const payable = (ms: number, entry: Entry, topUp = false): void => {
    if (ms >= horizon && ms < yesterday && entry.amount > 0) add(ms, entry, { fixed: true, topUp });
  };
  const subsLines = trades.filter((trade) => trade.profile.subs.length > 0 && trade.profile.costMix.subcontractors > 0);
  const officeCount = team.office.length + team.sales.length;
  for (const month of plan.months.filter((m) => m.end > horizon)) {
    const first = new Date(month.start);
    const days = Math.round((month.end - month.start) / DAY);
    const at = (day: number, minutes: number): number => new Date(first.getFullYear(), first.getMonth(), day, 0, minutes).getTime();
    const short = label.monthShort(month.start);
    // Semi-monthly payroll: the 1st–15th, then the rest of the month.
    for (const [from, to] of [[1, 15], [16, days]] as const) {
      const share = (to - from + 1) / days;
      const payday = businessDay(at(to, 9 * 60 + payables.int(0, 50)));
      const period = `${short} ${from}–${to}`;
      if (team.techs.length > 0) {
        payable(
          payday,
          {
            category: "labor",
            vendor: "Gusto Payroll",
            description: `Field payroll, ${period} · ${team.techs.length} ${team.techs.length === 1 ? "technician" : "technicians"}`,
            amount: cents(month.fullJobCosts * plan.costMix.labor * share),
            memberId: office.id,
            hasReceipt: true,
            paymentMethod: "ach",
          },
          true,
        );
      }
      if (officeCount > 0) {
        payable(payday + 5 * 60_000, {
          category: "office",
          vendor: "Gusto Payroll",
          description: `Office and sales payroll, ${period} · ${officeCount} staff`,
          amount: cents(month.overhead.officePayroll * share),
          memberId: team.owner.id,
          hasReceipt: true,
          paymentMethod: "ach",
        });
      }
      const subsShare = subsLines.reduce((sum, t) => sum + (plan.revenueShare[t.id] ?? 0), 0);
      for (const trade of subsLines) {
        const specialty = payables.pick(trade.profile.subs.map((line) => line.value));
        payable(
          businessDay(at(to, 14 * 60 + payables.int(0, 50))),
          {
            category: "subcontractor",
            vendor: `${payables.pick(metro.landmarks)} ${specialty}`,
            description: `${specialty} subcontracts, ${period}`,
            amount: cents((month.fullJobCosts * plan.costMix.subcontractors * share * (plan.revenueShare[trade.id] ?? 0)) / Math.max(0.01, subsShare)),
            memberId: office.id,
            hasReceipt: true,
            paymentMethod: "check",
          },
          true,
        );
      }
    }
    // Monthly: truck leases, the fleet fuel card, disposal and permits beyond the jobs on record.
    if (drivers.length > 0) {
      payable(businessDay(at(5, 8 * 60 + payables.int(0, 50))), {
        category: "fuel",
        vendor: "Enterprise Fleet Management",
        description: `Truck and van leases, ${monthName(month)} · ${drivers.length} vehicles`,
        amount: cents(month.overhead.vehicles),
        memberId: team.owner.id,
        hasReceipt: true,
        paymentMethod: "ach",
      });
      payable(businessDay(at(Math.min(days, 28), 8 * 60 + payables.int(0, 50))), {
        category: "fuel",
        vendor: "WEX Fleet Card",
        description: `Fleet fuel cards, ${monthName(month)}`,
        amount: cents(month.overhead.fuel * 0.8),
        memberId: office.id,
        hasReceipt: true,
        paymentMethod: "ach",
      });
    }
    payable(
      businessDay(at(Math.min(days, 27), 11 * 60 + payables.int(0, 50))),
      {
        category: "other",
        vendor: metro.hauler,
        description: `Dumpsters, haul-away and permits, ${monthName(month)}`,
        amount: cents(month.fullJobCosts * plan.costMix.other * 0.7),
        memberId: office.id,
        hasReceipt: true,
        paymentMethod: "ach",
      },
      true,
    );
    // Supplier invoices every Tuesday: the materials of all the work.
    for (let day = ((2 - first.getDay() + 7) % 7) + 1; day <= days; day += 7) {
      const ms = at(day, 10 * 60 + payables.int(0, 50));
      const trade = trades.length > 0 ? payables.weighted(trades, (t) => plan.revenueShare[t.id] ?? 0) : undefined;
      const vendors = trade ? trade.profile.vendors.filter((vendor) => SPECIALISTS[vendor] === undefined) : [];
      payable(
        ms,
        {
          category: "materials",
          vendor: vendors.length > 0 ? vendors[0] : (trade?.profile.vendors[0] ?? "Home Depot Pro"),
          description: `Materials on account, week of ${label.date(ms - DAY)}`,
          amount: cents(((month.fullJobCosts * plan.costMix.materials * 7) / days) * payables.float(0.85, 1.15)),
          memberId: office.id,
          hasReceipt: true,
          paymentMethod: "ach",
        },
        true,
      );
    }
  }

  /* ── statuses and ids ── */

  drafts.sort((a, b) => a.ms - b.ms);
  const expenses: Expense[] = drafts.map(({ ms, fixed: _fixed, sliding: _sliding, topUp: _topUp, ...draft }, index) => ({
    ...draft,
    id: `exp_${ctx.tag}_${String(index + 1).padStart(3, "0")}`,
    companyId: company.id,
    date: clock.iso(ms),
    status: "approved",
  }));

  // The newest field purchases are still waiting for approval; a couple of older ones were turned down.
  const status = ctx.rng("expenses/status");
  const fieldSpend = (e: Expense): boolean => e.paymentMethod === "card" && e.category !== "software" && e.category !== "insurance";
  const lastWeek = expenses.filter((e, i) => clock.dayOf(drafts[i].ms) >= -6 && fieldSpend(e));
  for (const expense of status.sample(lastWeek, Math.round(3 + 4 * volumes.scale))) expense.status = "pending";
  const older = expenses.filter((e, i) => clock.dayOf(drafts[i].ms) < -9 && e.jobId === undefined && (e.category === "fuel" || e.category === "office") && !drafts[i].fixed);
  for (const expense of status.sample(older, volumes.expenses >= 150 ? 2 : 1)) {
    expense.status = "rejected";
    expense.hasReceipt = false;
  }

  /* ── each month adds up to the plan: the payables (the rest of the work's job costs) take up the difference ── */

  for (const month of plan.months.filter((m) => m.end > horizon)) {
    // The month in progress is billed up to yesterday; the oldest month from the start of the history.
    const from = Math.max(month.start, horizon);
    const until = Math.min(month.end, yesterday);
    if (until <= from) continue;
    const target = month.fullExpenses * ((until - from) / (month.end - month.start));
    let logged = 0;
    const owing: Expense[] = [];
    expenses.forEach((expense, index) => {
      const draft = drafts[index];
      if (draft.sliding || draft.ms < from || draft.ms >= until || expense.status === "rejected") return;
      if (draft.topUp) owing.push(expense);
      else logged += expense.amount;
    });
    const natural = owing.reduce((sum, expense) => sum + expense.amount, 0);
    if (natural <= 0) continue;
    // A month whose jobs on record bought a lot leaves the rest of the work less to pay for (never under a quarter).
    const owed = Math.max(natural * 0.25, target - logged);
    let left = cents(owed);
    owing.forEach((expense, index) => {
      expense.amount = index === owing.length - 1 ? cents(left) : cents((owed * expense.amount) / natural);
      left -= expense.amount;
    });
  }

  /* ── recent history ── */

  expenses.forEach((expense, index) => {
    const ms = drafts[index].ms;
    if (clock.nowMs - ms > 5 * DAY || drafts[index].fixed || expense.category === "labor") return;
    const label = EXPENSE_CATEGORY[expense.category].label.toLowerCase();
    ctx.record({
      at: ms,
      activity: { kind: "expense", actorId: expense.memberId, text: `logged a ${label} expense at ${expense.vendor}`, href: paths.app.finance },
      notify:
        expense.status === "pending" && expense.amount >= 250
          ? { kind: "expense", title: "Expense awaiting approval", body: `${expense.vendor} · ${money(expense.amount, { cents: true })}`, href: paths.app.finance }
          : undefined,
    });
  });

  return expenses.reverse();
}

/**
 * Customers are created on demand, by whatever needs one: a new lead brings a
 * new contact, a past job belongs to an established customer. Once every other
 * record exists, `finish` fills in what depends on them — job counts, lifetime
 * value, last contact and tags.
 */
import { initials } from "@/lib/format";
import type { Appointment, Customer, Estimate, Job, Lead, LeadSource, ModuleId } from "@/types";
import type { TradeModule } from "./catalog";
import type { GenContext } from "./context";
import type { HomeDraws } from "./homes";
import { businessEmail, hueOf, personalEmail } from "./names";
import { forSelling } from "./phrases";
import type { Rng } from "./rng";

export interface NewCustomer {
  createdMs: number;
  source: LeadSource;
  /** The trade the customer came in for: their home is noted for it until their work says otherwise. */
  trade?: TradeModule;
  commercial?: boolean;
}

/** Everything on record about a customer once the other records exist: their work fills in their property notes. */
export interface CustomerRecords {
  jobs: Job[];
  leads: Lead[];
  appointments: Appointment[];
  estimates: Estimate[];
}

export interface CustomerBook {
  create: (input: NewCustomer) => Customer;
  /** Note a moment of contact (a message, a visit, a status change). */
  touch: (customerId: string, ms: number) => void;
  /** Customers who are on a maintenance plan — the pool for maintenance visits. */
  members: Customer[];
  list: Customer[];
  /** Fill in property notes, counts, lifetime value, last contact and tags. Returns the list newest first. */
  finish: (records: CustomerRecords) => Customer[];
}

const thousands = new Intl.NumberFormat("en-US");

const RESIDENTIAL_EXTRAS = ["Prefers text", "Gate code on file", "Senior discount", "Military discount", "Prefers email"];

/** The source mix of customers who came in before the leads on the board. */
const HISTORIC_SOURCES: [LeadSource, number][] = [
  ["referral", 3],
  ["google_ads", 3],
  ["website", 2],
  ["phone", 2],
  ["facebook", 1],
  ["calculator", 1],
];

export function historicSource(rng: Rng): LeadSource {
  return rng.weighted(HISTORIC_SOURCES, ([, weight]) => weight)[0];
}

/** The customer book for one workspace. */
export function createCustomerBook(ctx: GenContext): CustomerBook {
  const rng = ctx.rng("customers");
  const list: Customer[] = [];
  const members: Customer[] = [];
  const lastTouch = new Map<string, number>();
  const hasMaintenance = ctx.trades.some((t) => t.maintenance !== undefined);
  /** A home's draws and the trade its owner came in for, until `finish` knows the work its note has to fit. */
  const homes = new Map<string, { draws: HomeDraws; trade: TradeModule }>();

  const create = (input: NewCustomer): Customer => {
    const commercial = input.commercial ?? false;
    const trade = input.trade ?? ctx.trades[0];
    const person = commercial ? undefined : ctx.names.person();
    const name = person ? person.name : ctx.names.business(ctx.metro.landmarks);
    const id = `cus_${ctx.tag}_${String(list.length + 1).padStart(3, "0")}`;
    let property = "";
    if (trade && commercial) {
      // A site is described by what the company would work on there: a bathroom remodeler notes the restrooms.
      const size = `Commercial · ${thousands.format(Math.round(rng.int(1800, 12000) / 100) * 100)} sq ft`;
      const sites = forSelling(trade.profile.commercial, trade.selling);
      property = sites.length > 0 ? `${size} · ${rng.pick(sites)}` : size;
    } else if (trade) {
      // Drawn now and always four, so the note — written in `finish`, once the work is known — never shifts the draws after it.
      homes.set(id, { draws: [rng.next(), rng.next(), rng.next(), rng.next()], trade });
    }
    const customer: Customer = {
      id,
      companyId: ctx.company.id,
      name,
      initials: initials(name),
      hue: hueOf(name),
      email: person ? personalEmail(person, rng) : businessEmail(name, rng),
      phone: ctx.addresses.phone(),
      address: commercial ? ctx.addresses.business() : ctx.addresses.home(),
      type: commercial ? "commercial" : "residential",
      tags: [],
      source: input.source,
      createdAt: ctx.clock.iso(input.createdMs),
      lastContactAt: ctx.clock.iso(input.createdMs),
      lifetimeValue: 0,
      jobsCount: 0,
      property,
      ghlContactId: rng.ghlId(),
    };
    list.push(customer);
    lastTouch.set(customer.id, input.createdMs);
    return customer;
  };

  const touch = (customerId: string, ms: number): void => {
    if (ms > ctx.clock.nowMs) return;
    if (ms > (lastTouch.get(customerId) ?? 0)) lastTouch.set(customerId, ms);
  };

  /**
   * Each home is noted for the trade its owner has the most work in (by value, then by count) — or the one they came
   * in for — and fits that work and everything else on record: a furnace job's house has a furnace, a calculator
   * lead's home is the size they gave, and no house is younger than a system it is having replaced.
   */
  const describeHomes = ({ jobs, leads, appointments, estimates }: CustomerRecords): void => {
    const records = new Map<string, { moduleId: ModuleId; text: string; weight: number }[]>();
    const note = (customerId: string, moduleId: ModuleId, text: string, value: number): void => {
      const theirs = records.get(customerId);
      const record = { moduleId, text, weight: value + 1 };
      if (theirs) theirs.push(record);
      else records.set(customerId, [record]);
    };
    for (const job of jobs) note(job.customerId, job.moduleId, job.title, job.revenue);
    for (const lead of leads) note(lead.customerId, lead.moduleId, `${lead.title}. ${lead.notes}`, lead.value);
    for (const visit of appointments) if (visit.type === "maintenance") note(visit.customerId, visit.moduleId, visit.title, 0);
    for (const estimate of estimates) note(estimate.customerId, estimate.moduleId, estimate.title, 0);
    const year = new Date(ctx.clock.nowMs).getFullYear();

    for (const customer of list) {
      const home = homes.get(customer.id);
      if (!home) continue;
      const theirs = records.get(customer.id) ?? [];
      const weights = new Map<ModuleId, number>();
      for (const record of theirs) weights.set(record.moduleId, (weights.get(record.moduleId) ?? 0) + record.weight);
      const main = [...weights].sort((a, b) => b[1] - a[1])[0]?.[0];
      const trade = ctx.trades.find((t) => t.id === main) ?? home.trade;
      customer.property = trade.profile.property(home.draws, {
        selling: trade.selling,
        work: theirs.filter((record) => record.moduleId === trade.id).map((record) => record.text).join(" · "),
        said: theirs.map((record) => record.text).join(" · "),
        climate: ctx.metro.climate,
        year,
      });
    }
  };

  const finish = (records: CustomerRecords): Customer[] => {
    const { jobs, leads } = records;
    describeHomes(records);
    const jobsOf = new Map<string, Job[]>();
    for (const job of jobs) jobsOf.set(job.customerId, [...(jobsOf.get(job.customerId) ?? []), job]);
    const leadsOf = new Map<string, Lead[]>();
    for (const lead of leads) leadsOf.set(lead.customerId, [...(leadsOf.get(lead.customerId) ?? []), lead]);
    const memberIds = new Set(members.map((m) => m.id));

    for (const customer of list) {
      const theirJobs = jobsOf.get(customer.id) ?? [];
      const theirLeads = leadsOf.get(customer.id) ?? [];
      customer.jobsCount = theirJobs.length;
      // Value of the work delivered so far.
      customer.lifetimeValue = theirJobs
        .filter((job) => job.status === "completed" || job.status === "invoiced")
        .reduce((sum, job) => sum + job.revenue, 0);
      customer.lastContactAt = ctx.clock.iso(lastTouch.get(customer.id) ?? Date.parse(customer.createdAt));

      const tags: string[] = [];
      if (memberIds.has(customer.id)) tags.push("Maintenance plan");
      if (theirJobs.length >= 2 || customer.lifetimeValue >= 18000) tags.push("VIP");
      if (customer.type === "commercial") {
        tags.push(/property management|apartments|hoa|association|condominiums|realty/i.test(customer.name) ? "Property manager" : "Commercial account");
        if (rng.chance(0.35)) tags.push("Referral partner");
      }
      if (theirLeads.some((lead) => lead.tags.includes("Financing")) || (theirJobs.some((job) => job.revenue >= 12000) && rng.chance(0.4))) {
        tags.push("Financing");
      }
      if (theirJobs.some((job) => job.completedAt !== undefined) && rng.chance(0.3)) tags.push("Warranty active");
      if (customer.type === "residential" && tags.length < 3 && rng.chance(0.3)) tags.push(rng.pick(RESIDENTIAL_EXTRAS));
      customer.tags = tags.slice(0, 4);
    }
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  };

  return {
    create: (input) => {
      const customer = create(input);
      // Established residential customers are the ones on a plan, in trades that sell one.
      // (Drawn for everyone and judged by calendar day, so the random stream never depends on the time of day.)
      const joins = rng.chance(0.62);
      if (joins && hasMaintenance && customer.type === "residential" && ctx.clock.dayOf(input.createdMs) < -45) members.push(customer);
      return customer;
    },
    touch,
    members,
    list,
    finish,
  };
}

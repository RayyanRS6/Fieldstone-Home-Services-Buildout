/**
 * Everything the generator steps share for one run: the company, the clock,
 * the seeded random streams, the local catalog and how much of everything a
 * company of this size should have.
 */
import type {
  ActivityKind,
  Company,
  SyncEntity,
} from "@/types";
import { buildTrades, type TradeModule } from "./catalog";
import { type Clock, createClock } from "./clock";
import { type AddressBook, createAddressBook, type Metro, metroFor } from "./geo";
import { createNameBook, type NameBook } from "./names";
import { clamp, createRng, type Rng } from "./rng";

/** How many of each record a company of a given size gets. */
export interface Volumes {
  /** 0 (the smallest seeded team) to 1 (the largest). */
  scale: number;
  customers: number;
  leads: number;
  estimates: number;
  jobs: number;
  expenses: number;
  conversations: number;
  /** Appointments on today's schedule. */
  today: number;
  syncEvents: number;
  activity: number;
  notifications: number;
}

/* ── Things that happened: one list feeds the sync log, the activity feed and notifications ── */

export interface SyncSeed {
  direction: "push" | "pull";
  entity: SyncEntity;
  action: string;
  summary: string;
  detail: string;
  /**
   * The app record it is about, as the store records it (`SyncEvent.recordId`): the customer for contact, conversation
   * and contact-note events, the lead for a lead's opportunity, the job for a job's, the appointment, the estimate, the
   * automation for a workflow run.
   */
  recordId?: string;
  /** Worth keeping when the log is thinned to its target size. */
  key?: boolean;
}

export interface ActivitySeed {
  kind: ActivityKind;
  /** Team member who did it; absent for system and customer events. */
  actorId?: string;
  text: string;
  href?: string;
}

export interface NotifySeed {
  kind: ActivityKind;
  title: string;
  body: string;
  href?: string;
}

/** One moment in the company's recent history and how each surface reports it. */
export interface Happening {
  at: number;
  sync?: SyncSeed;
  activity?: ActivitySeed;
  notify?: NotifySeed;
}

export interface GenContext {
  company: Company;
  /** Company id without its "co_" prefix — used inside record ids. */
  tag: string;
  /** First word of the company name, the way staff sign their texts: "Summit". */
  shortName: string;
  /** Email domain of the company. */
  domain: string;
  clock: Clock;
  /** An independent random stream per area of the generator. */
  rng: (label: string) => Rng;
  metro: Metro;
  trades: TradeModule[];
  volumes: Volumes;
  names: NameBook;
  addresses: AddressBook;
  /** November to March. */
  coldSeason: boolean;
  /** Record something that happened recently. Only the last ten days are kept. */
  record: (happening: Happening) => void;
  happenings: Happening[];
}

/**
 * Size the workspace from the seat count. The seeded companies run from 4 to
 * 22 seats; anything smaller (a company just created in the admin console)
 * shrinks towards a near-empty workspace instead of stopping at the floor.
 */
export function planVolumes(company: Pick<Company, "seatsUsed" | "modules">): Volumes {
  const seats = Math.max(1, company.seatsUsed);
  const scale = clamp((seats - 4) / 18, 0, 1);
  const micro = Math.min(1, seats / 4);
  const sells = company.modules.length > 0;
  const size = (min: number, max: number): number => Math.round((min + (max - min) * scale) * micro);
  const work = (min: number, max: number): number => (sells ? size(min, max) : 0);
  return {
    scale,
    customers: work(35, 90),
    leads: work(25, 60),
    estimates: work(20, 50),
    jobs: work(15, 40),
    expenses: size(80, 260),
    conversations: work(8, 20),
    today: sells ? Math.max(1, size(4, 11)) : 0,
    syncEvents: Math.round((42 + 26 * scale) * Math.max(0.5, micro)),
    activity: 40,
    notifications: 12,
  };
}

/** Assemble the shared context for one company at one moment. */
export function createContext(company: Company, now: Date): GenContext {
  const seed = `fieldstone/${company.id}`;
  const metro = metroFor(company);
  const volumes = planVolumes(company);
  const clock = createClock(now);
  const happenings: Happening[] = [];
  const horizon = clock.nowMs - 10 * 24 * 3_600_000;
  const month = now.getMonth();

  return {
    company,
    tag: company.id.replace(/^co_/, ""),
    shortName: company.name.trim().split(/\s+/)[0] ?? company.name,
    domain: company.email.split("@")[1] ?? `${company.slug}.com`,
    clock,
    rng: (label) => createRng(`${seed}/${label}`),
    metro,
    trades: buildTrades(company, metro, volumes.scale),
    volumes,
    names: createNameBook(createRng(`${seed}/names`), metro.nameMix),
    addresses: createAddressBook(metro, company.state, createRng(`${seed}/addresses`), company.phone),
    coldSeason: month >= 10 || month <= 2,
    record: (happening) => {
      if (happening.at >= horizon && happening.at <= clock.nowMs) happenings.push(happening);
    },
    happenings,
  };
}

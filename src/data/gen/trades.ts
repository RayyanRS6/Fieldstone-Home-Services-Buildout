/**
 * What each trade sounds like: job titles, the notes a dispatcher leaves, what
 * a technician finds on site, the questions customers text, who the suppliers
 * are and how the year's workload moves. The module catalog (src/data/modules)
 * says what a trade sells; this file gives the generator its voice.
 *
 * Most lines are tagged with the job titles they fit (see phrases.ts), so a
 * water-heater job never gets a sewer-line note. Each profile also carries a
 * small fallback catalog and workflow, used only when a module has not defined
 * its own.
 */
import type { JobCosts, JobType, ModuleId, ServiceCategory, WorkflowStage } from "@/types";
import { BUSINESS_HOURS } from "./clock";
import type { Climate } from "./geo";
import { chooseSetup, describeHome, type HomeDraws, type HomeWork, pickAt, type Setup } from "./homes";
import { any, except, fitsSubject, on, type Pool } from "./phrases";

/** What one maintenance visit turns up, written as a whole so the findings and the next step agree. */
export interface MaintenanceOutcome {
  summary: string;
  findings: string[];
  next: string;
}

/**
 * Plan visits. Checklist lines and outcomes are tagged with the visits they belong to; they are matched
 * against the visit title followed by the season ("Comfort Club maintenance visit heating").
 */
export interface MaintenanceProfile {
  /** Visit titles, e.g. "AC tune-up". */
  titles: string[];
  checklist: Pool;
  outcomes: Pool<MaintenanceOutcome>;
  /** How the office offers it over text: "seasonal tune-up". */
  offer: string;
}

export interface TradeProfile {
  ownerTitle: string;
  /** Senior to junior; technicians of this trade take them in order. */
  techTitles: string[];
  salesTitles: string[];
  /** What this trade calls a sales visit: "Roof inspection". */
  visitNoun: string;
  /** Minutes a sales visit takes. */
  visitMinutes: number;
  /** Crew size on project work, lead included. */
  crew: [min: number, max: number];
  /** How a job's costs split when there is no itemised estimate behind it (sums to 1). */
  costMix: JobCosts;
  /** Share of estimated labor that is really subcontracted. */
  subShare: number;
  /** Gross margin range used when pricing without a price book. */
  margin: [min: number, max: number];
  /** Job titles whose estimates carry a permit and haul-away. */
  permitted: RegExp;
  /**
   * The work a company that does nothing else in this trade is known for: a bathroom studio sells remodels and
   * tub-to-shower conversions more than vanity swaps. Only weighs on a company whose main trade is narrowed.
   */
  signature?: RegExp;
  /** What an estimate calls everything the company supplies for a job, when it is one line: "Equipment and materials". */
  supplies: string;
  /** Monthly demand, January first, around 1. */
  seasonality: Record<Climate, number[]>;
  /**
   * Work that belongs to a part of the year, tagged with the job titles it fits: furnaces in winter, ACs in summer,
   * each tune-up just before its season (see `seasonalDemand`). Work without a tag is the same all year.
   */
  seasons?: Pool<WorkSeason>;
  /**
   * Property notes for a home: "2,400 sq ft · built 1998 · 3-ton split system, gas furnace" — written from four draws
   * once the customer's work is known (homes.ts), so they fit it: a furnace job goes to a house with a furnace, a
   * bathroom remodeler notes the bathrooms, and a house built in 2019 has no 40-year-old system.
   */
  property: (draws: HomeDraws, home: HomeWork) => string;
  /** Property details for a commercial site, tagged with the lines of work they suit (matched against what the company sells). */
  commercial: Pool;
  leadNotes: Pool;
  /** Tags a lead can carry, each with the work it fits: "HOA approval" on a sunroom, never on a vanity swap. */
  leadTags: Pool;
  /**
   * A new service lead's first text after the instant reply, about the breakdown behind it — or nothing when the
   * job (by its job type name) is not that kind of breakdown, or not in this season: nobody texts that their AC quit
   * about a duct repair, or in December.
   */
  urgentAsk: (coldSeason: boolean, job: string) => string | undefined;
  dispatchNotes: Pool;
  findings: Pool;
  visitSummaries: Pool;
  nextSteps: Pool;
  maintenance?: MaintenanceProfile;
  /** Titles of the visits that follow a finished job, tagged with the jobs they follow. */
  followUps: Pool;
  /** Crew updates, written in the order a job goes: a long job picks the day's update by how far along the work is. */
  jobUpdates: Pool;
  jobIssues: Pool;
  /** Why a job is paused: the internal note, and the clause used when texting the customer. */
  holdReasons: Pool<{ note: string; sms: string }>;
  /** Photo captions. Progress shots are listed in the order the work happens. */
  photos: { before: Pool; progress: Pool; after: Pool };
  vendors: string[];
  /** Subcontractor specialties, completed with a local name ("Hill Country Glass & Mirror"), each with the jobs that call one in. */
  subs: Pool;
  tools: string[];
  /** What customers ask about an estimate, and the answer a good salesperson gives. */
  estimateQA: Pool<{ q: string; a: string }>;
  holdQA: { q: string; a: string };
  /** Mid-job updates from the crew and the small requests customers answer with. */
  progress: Pool<{ update: string; ask: string }>;
  warranty: Pool<{ thing: string; symptom: string }>;
  /** An add-on customers ask to see priced both ways. */
  option: Pool;
  /** How a happy customer refers to the finished job. */
  referralNoun: Pool;
  fallback: { categories: ServiceCategory[]; workflow: WorkflowStage[] };
}

/* ── Seasons ───────────────────────────────────────────────────────────── */

/** The part of the year a kind of work belongs to: heating or cooling equipment, or the tune-up before its season. */
export type WorkSeason = "heating" | "cooling" | "heatingUpkeep" | "coolingUpkeep";

/**
 * How much of each seasonal kind of work there is in a month (January first) against the year's average, by
 * climate. Furnaces quit and get replaced in the cold, ACs in the heat; tune-ups come in the weeks before. A hot
 * climate still has a heating season, just a short one — and a cold one a short, sharp cooling season.
 */
const SEASON_CURVES: Record<WorkSeason, Record<Climate, number[]>> = {
  heating: {
    cold: [2.2, 2.0, 1.5, 0.8, 0.35, 0.12, 0.08, 0.12, 0.45, 1.2, 1.9, 2.3],
    mild: [2.0, 1.7, 1.2, 0.6, 0.3, 0.12, 0.08, 0.12, 0.4, 1.0, 1.6, 2.0],
    hot: [1.6, 1.3, 0.8, 0.4, 0.2, 0.1, 0.08, 0.1, 0.25, 0.6, 1.1, 1.6],
  },
  cooling: {
    cold: [0.05, 0.06, 0.2, 0.6, 1.4, 2.1, 2.4, 2.1, 1.2, 0.4, 0.1, 0.05],
    mild: [0.12, 0.15, 0.4, 0.8, 1.5, 2.0, 2.3, 2.1, 1.5, 0.7, 0.25, 0.12],
    hot: [0.3, 0.4, 0.8, 1.2, 1.7, 2.0, 2.2, 2.1, 1.7, 1.2, 0.6, 0.3],
  },
  heatingUpkeep: {
    cold: [1.2, 0.7, 0.35, 0.2, 0.12, 0.08, 0.1, 0.3, 1.4, 2.4, 2.3, 1.8],
    mild: [1.1, 0.6, 0.35, 0.2, 0.12, 0.08, 0.1, 0.3, 1.2, 2.2, 2.2, 1.7],
    hot: [1.0, 0.6, 0.3, 0.15, 0.1, 0.06, 0.08, 0.2, 0.9, 1.9, 2.0, 1.5],
  },
  coolingUpkeep: {
    cold: [0.05, 0.1, 0.6, 1.8, 2.4, 2.0, 1.3, 0.8, 0.3, 0.12, 0.06, 0.05],
    mild: [0.1, 0.25, 0.9, 1.9, 2.2, 1.9, 1.3, 0.9, 0.4, 0.2, 0.1, 0.1],
    hot: [0.25, 0.45, 1.2, 1.9, 2.1, 1.8, 1.4, 1.1, 0.7, 0.4, 0.25, 0.25],
  },
};

/** Each profile's seasons by title, worked out once: the same few dozen titles are weighed for every lead and job. */
const seasonsByTitle = new WeakMap<TradeProfile, Map<string, WorkSeason | null>>();

/** The season a piece of work belongs to, if any ("Gas furnace replacement" → "heating"). */
export function seasonOf(profile: TradeProfile, title: string): WorkSeason | undefined {
  let known = seasonsByTitle.get(profile);
  if (!known) {
    known = new Map();
    seasonsByTitle.set(profile, known);
  }
  let season = known.get(title);
  if (season === undefined) {
    season = profile.seasons?.find((line) => fitsSubject(line, title))?.value ?? null;
    known.set(title, season);
  }
  return season ?? undefined;
}

/** How much of this work there is in month `monthIndex` (0 = January) against the year's average — 1 when it knows no season. */
export function seasonalDemand(profile: TradeProfile, title: string, monthIndex: number, climate: Climate): number {
  const season = seasonOf(profile, title);
  return season ? (SEASON_CURVES[season][climate][monthIndex] ?? 1) : 1;
}

/* ── Helpers ───────────────────────────────────────────────────────────── */

const jobType =(id: string, name: string, typicalHours: number, priceFrom: number, priceTo: number): JobType => ({
  id,
  name,
  typicalHours,
  priceFrom,
  priceTo,
});

const category = (id: string, name: string, description: string, jobTypes: JobType[]): ServiceCategory => ({
  id,
  name,
  description,
  jobTypes,
});

const stage = (id: string, name: string, description: string, checklist: string[]): WorkflowStage => ({
  id,
  name,
  description,
  checklist,
});

/* ── HVAC ──────────────────────────────────────────────────────────────── */

const COOLING = /\bac\b|air condition|heat pump|full system/i;
const HVAC_EQUIPMENT = /\bac\b|air condition|heat pump|full system|furnace|boiler|air handler/i;
const DUCTLESS = /mini-?split|ductless/i;
const REFRIGERANT_SIDE = /\bac\b|air condition|heat pump|full system|mini-?split|ductless|coil|compressor/i;
/** Ducted air distribution — which "ductless" is not. */
const DUCTS = /\bducts?\b|ductwork/i;
/** Jobs that swap out the main equipment and need a mechanical permit. */
const HVAC_CHANGEOUT = /(ac|heat pump|furnace|system|boiler|air handler) replacement|mini-?split|ductless/i;
/** Forced-air equipment (a boiler has no airflow to measure). */
const FORCED_AIR = /\bac\b|air condition|heat pump|full system|furnace|air handler/i;
const AC_SERVICE = /ac repair|diagnostic/i;
const FURNACE_SERVICE = /furnace repair|diagnostic/i;
const COOLING_TUNE_UP = /ac tune-?up|heat pump tune-?up|membership|coil cleaning/i;
/** Plan visits are matched with the season appended to the title: "Comfort Club maintenance visit heating". */
const COOLING_VISIT = /\bac\b|cooling$/i;
const HEATING_VISIT = /furnace|heating$/i;
/** Short HVAC visits: nothing is replaced, so copy about new equipment stays off them. */
const hvacInstall = except(/repair|tune-?up|diagnostic|service call|leak search|recharge|cleaning|membership|maintenance/i);

/** Work only a gas furnace can be the subject of. */
const GAS_FURNACE_WORK = /gas furnace|furnace (repair|tune-?up)|replace furnace|furnace short-cycles|flame sensor|heat exchanger|propane|natural gas/i;
/** Work done on, or on top of, ducted forced air. */
const DUCTED_WORK = /\bducts?\b|ductwork|zoning|humidifier|air cleaner|purifier|\buv\b|full system/i;

/** How a house is heated and cooled, and the work each setup rules out: no furnace job at a heat-pump house. */
const HVAC_HOMES: Setup[] = [
  { value: "3-ton split system, gas furnace", fits: /furnace|central ac|\bac\b|full system/i, unless: /heat pump|boiler|air handler|electric/i },
  { value: "two split systems with gas furnaces, upstairs and down", fits: /furnace|central ac|full system/i, unless: /heat pump|boiler|air handler|electric/i },
  { value: "2.5-ton AC, 80% furnace in the garage closet", fits: /furnace|central ac|\bac\b/i, unless: /heat pump|boiler|air handler|electric/i, built: [1952, 2012] },
  { value: "5-ton AC, 100K BTU furnace", fits: /furnace|central ac|\bac\b|full system/i, unless: /heat pump|boiler|air handler|electric/i },
  { value: "3-ton heat pump with a gas furnace for backup", fits: /heat pump/i, unless: /boiler|central ac|air handler|electric/i, climates: ["cold", "mild"] },
  { value: "4-ton heat pump, air handler in the attic", fits: /heat pump|air handler/i, unless: new RegExp(`${GAS_FURNACE_WORK.source}|boiler`, "i"), climates: ["hot", "mild"] },
  { value: "3.5-ton heat pump with electric backup", fits: /heat pump|air handler|electric/i, unless: new RegExp(`${GAS_FURNACE_WORK.source}|boiler`, "i") },
  { value: "2.5-ton AC, electric furnace in the hall closet", fits: /air handler|electric/i, unless: /gas|heat pump|boiler|furnace (repair|tune-?up)|flame sensor/i, climates: ["hot", "mild"] },
  { value: "packaged unit on the roof", fits: /central ac/i, unless: /furnace|boiler|air handler|heat pump|humidifier/i, climates: ["hot"] },
  {
    value: "hot-water boiler, baseboard heat",
    fits: /boiler/i,
    unless: new RegExp(`${GAS_FURNACE_WORK.source}|furnace|heat pump|air handler|central ac|\\bac\\b|coil|compressor|refrigerant|${DUCTED_WORK.source}`, "i"),
    built: [1920, 1975],
    climates: ["cold", "mild"],
  },
  { value: "gas boiler for heat, 2.5-ton central AC in the attic", fits: /boiler/i, unless: /furnace|heat pump/i, built: [1930, 1985], climates: ["cold", "mild"] },
  { value: "ductless mini-splits, three zones", unless: new RegExp(`furnace|boiler|heat pump replacement|central ac|air handler|coil replacement|${DUCTED_WORK.source}`, "i") },
];

const hvac: TradeProfile = {
  ownerTitle: "Owner & General Manager",
  techTitles: [
    "Lead HVAC Technician",
    "Senior Install Technician",
    "HVAC Service Technician",
    "HVAC Installer",
    "Maintenance Technician",
    "HVAC Service Technician",
    "HVAC Installer",
    "HVAC Apprentice",
  ],
  salesTitles: ["Comfort Advisor", "Senior Comfort Advisor"],
  visitNoun: "Comfort consultation",
  visitMinutes: 90,
  crew: [2, 2],
  costMix: { labor: 0.34, materials: 0.58, subcontractors: 0, other: 0.08 },
  subShare: 0,
  margin: [0.36, 0.5],
  permitted: /(ac|heat pump|furnace|system|boiler|air handler|duct) replacement|mini-?split|ductless/i,
  signature: /system replacement|heat pump replacement|central ac|furnace replacement|mini-?split|duct replacement/i,
  supplies: "Equipment and materials",
  seasonality: {
    hot: [0.84, 0.8, 0.9, 1.02, 1.16, 1.3, 1.36, 1.3, 1.1, 0.92, 0.82, 0.86],
    cold: [1.2, 1.08, 0.9, 0.84, 0.94, 1.1, 1.18, 1.1, 0.94, 1.0, 1.1, 1.22],
    mild: [1.0, 0.92, 0.88, 0.94, 1.06, 1.2, 1.26, 1.2, 1.02, 0.92, 0.94, 1.02],
  },
  // Heat pumps, full systems, ducts and filtration are bought all year.
  seasons: [
    on(/furnace tune-?up/i, "heatingUpkeep"),
    on(/ac tune-?up|coil cleaning/i, "coolingUpkeep"),
    except(/tune-?up/i)(/furnace|boiler|heater|air handler|\bhumidifier/i, "heating"),
    except(/tune-?up|cleaning/i)(/\bac\b|air condition|compressor|coil replacement|refrigerant|dehumidifier/i, "cooling"),
  ],
  property: (draws, home) => describeHome(draws, home, HVAC_HOMES),
  commercial: [any("two rooftop package units"), any("5-ton split system and a server-room mini-split"), any("four zones on a shared rooftop unit")],
  leadNotes: [
    hvacInstall(COOLING, "AC is 17 years old and still on R-22. Wants replacement options before it gives out."),
    hvacInstall(/\bac\b|heat pump|full system|zoning/i, "Upstairs won't cool below 78 in the afternoon. Thinks the unit is undersized."),
    on(/gas furnace|full system/i, "Furnace short-cycles and the flame sensor has been cleaned twice this year. Leaning toward replacement."),
    on(/coil replacement|compressor/i, "Second opinion: another company quoted a full system. Wants to know if a coil swap would do."),
    on(DUCTLESS, "Finishing the garage as a home gym and needs heating and cooling out there."),
    on(/\bac (replacement|repair)|heat pump|compressor/i, "Compressor is loud on startup and the electric bill jumped about $90 last month."),
    on(/gas furnace|full system/i, "Selling the house in the spring. Inspector flagged the furnace heat exchanger."),
    on(/air cleaner|purifier|filter/i, "Has allergies. Asked about better filtration for the system they already have."),
    on(HVAC_CHANGEOUT, "Landlord with two units on one lot. Wants both systems quoted and staged over two years."),
    on(/heat pump/i, "Wants a heat pump to get off gas. Asked about the federal tax credit and the utility rebate."),
    on(DUCTS, "Old ductwork in the crawlspace is falling apart. Rooms at the end of the run get almost no air."),
    on(/zoning|\bducts?\b/i, "Thermostat reads 72 but the back bedrooms run five degrees warmer. Interested in zoning."),
    on(/boiler/i, "Boiler is original to the house and one zone no longer heats. Wants a high-efficiency replacement priced."),
    on(DUCTLESS, "Sunroom addition has no ductwork. Wants a quiet unit that can heat it in winter too."),
    on(/whole-home humidifier/i, "Wood floors are gapping every winter. Asked about a whole-home humidifier."),
    on(/dehumidifier/i, "Musty smell in the basement all summer. Wants the humidity under control before finishing the space."),
    on(/leak search|recharge|ac repair/i, "System was topped off with refrigerant last year and is low again. Wants the leak found this time."),
    on(/ac repair|diagnostic/i, "AC runs but blows warm air since yesterday. The outdoor fan spins, but the compressor never seems to kick on."),
    on(/furnace repair|diagnostic/i, "No heat this morning. The furnace clicks but never lights, and there's an elderly parent in the home."),
    on(/tune-?up|membership/i, "System hasn't been serviced in three years. Wants a tune-up before the season and asked what the maintenance plan covers."),
    on(/coil cleaning/i, "Outdoor unit is packed with cottonwood fluff and runs constantly. Asked for a coil cleaning."),
    on(/electric furnace|air handler/i, "All-electric home. Air handler is 20 years old and the heat strips keep tripping the breaker."),
    on(/heater installation/i, "Works on cars in a detached shop all winter. Wants a gas unit heater hung from the ceiling."),
    on(/uv/i, "Kids have asthma. Their pediatrician suggested a UV purifier in the ductwork."),
  ],
  leadTags: [on(/replacement|installation|mini-split/i, "Rebate eligible"), on(/\bac\b|heat pump|full system|refrigerant|compressor|coil replacement/i, "R-22 system"), any("Two systems")],
  urgentAsk: (cold, job) =>
    cold
      ? /furnace repair|diagnostic/i.test(job)
        ? "Text is easier, I'm at work. The furnace started blowing cold air this morning and it's 61 in the house. How soon can someone come look?"
        : undefined
      : /ac repair|diagnostic|refrigerant|compressor|coil replacement/i.test(job)
        ? "Text is easier, I'm at work. Our AC quit last night and it's 84 upstairs. How soon can someone come look?"
        : undefined,
  dispatchNotes: [
    on(FORCED_AIR, "Unit is in the attic. Bring the 8 ft ladder and knee boards."),
    on(REFRIGERANT_SIDE, "Condenser is behind a locked side gate. Customer will leave it open."),
    any("Customer works from home. Text when you're 20 minutes out."),
    any("Two dogs in the backyard, friendly. Keep the gate latched."),
    any("Breaker panel is in the garage behind the shelving."),
    on(HVAC_CHANGEOUT, "Second-opinion call. Don't knock the other company's quote, just show the numbers."),
    any("Tenant-occupied. Property manager approved entry between 9 and 12."),
    any("Comfort Club member, no dispatch fee."),
    any("Elderly homeowner. Her daughter Maria wants a call with the findings before any work."),
    any("Park in the driveway, not the street. The HOA tows work trucks."),
  ],
  findings: [
    hvacInstall(COOLING, "Existing 3-ton R-22 condenser from 2006; compressor is drawing 19 amps against a 14.1 RLA"),
    hvacInstall(/\bac\b|heat pump|full system|\bducts?\b|zoning/i, "Return is undersized: total static pressure measured 0.92 in. w.c."),
    on(HVAC_EQUIPMENT, "Air handler sits in the attic on a pull-down stair with 22 in. of clearance at the hatch"),
    on(/heat pump|mini-?split|ductless|electric furnace/i, "100-amp panel with no spare 240 V breaker for the new equipment"),
    on(/\bducts?\b|zoning|full system/i, "Supply ducts are in good shape; two runs are disconnected in the crawlspace"),
    hvacInstall(/\bac\b|heat pump|full system|furnace/i, "Thermostat cable has only four conductors, so a two-stage system needs new cable"),
    on(/\bac (replacement|repair)|coil replacement|leak|heat pump|full system/i, "Evaporator coil is leaking at the U-bends; oil stains in the drain pan"),
    on(/gas furnace|full system/i, "Furnace heat exchanger shows hairline cracks on cells 2 and 3"),
    hvacInstall(COOLING, "Home measures 2,180 sq ft conditioned; Manual J comes out at 3.5 tons"),
    hvacInstall(COOLING, "Condenser pad has settled about 2 in. toward the house"),
    on(/gas furnace|full system|boiler/i, "Flue is single-wall through the attic, which is not to code for the replacement"),
    on(/leak search|recharge|ac repair|compressor/i, "Temperature split is only 11°F; the system is about 2 lb low on charge"),
    on(AC_SERVICE, "Run capacitor tested at 28 µF against a 45 µF rating; the contactor points are pitted"),
    on(FURNACE_SERVICE, "Hot-surface igniter is cracked and the flame sensor is coated; flame drops out after four seconds"),
    on(DUCTLESS, "Best spot for the indoor unit is the north wall; the line set run to the outdoor unit is about 18 ft"),
    on(DUCTLESS, "Room is 340 sq ft with two exterior walls; a 12,000 BTU unit covers it"),
    on(/boiler/i, "Cast-iron boiler from the 80s; the zone 2 circulator has failed and the expansion tank is waterlogged"),
    on(/air cleaner|purifier|filter/i, "Return plenum has room for a 4 in. media cabinet; the current slot takes a 1 in. filter"),
    on(/humidifier/i, "Indoor humidity measured 61% with the system running"),
    on(DUCTS, "Flex duct in the attic is crushed in three places and the trunk is unsealed at the plenum"),
    on(/zoning/i, "One return upstairs and one thermostat downstairs; the trunk splits cleanly into two zones"),
    on(/heater installation/i, "Shop is 24 × 30 ft with a 10 ft ceiling; a 45,000 BTU unit heater covers it, vented through the side wall"),
    any("Equipment access is clear; a two-person crew can do the job in a day"),
    any("Photographed the data plates and the electrical disconnect for the estimate"),
    any("Customer wants the work finished before family visits next month"),
  ],
  visitSummaries: [
    any("Walked the system with the homeowner, took measurements and photos, and talked through the options."),
    any("Confirmed what the home needs and what the existing equipment can still do. Customer wants pricing at two levels."),
    hvacInstall(HVAC_EQUIPMENT, "Confirmed the existing equipment is at the end of its life. Customer wants good, better and best pricing."),
    on(/heat pump/i, "Sized the home and checked electrical and duct capacity for a heat pump conversion."),
    on(/\bducts?\b|zoning/i, "The comfort complaint is an airflow problem, not equipment age. Mapped the duct runs and measured static pressure."),
    on(/repair|diagnostic|leak search/i, "Found the fault, showed the customer the failed part and priced the repair on the spot."),
  ],
  nextSteps: [
    any("Send the estimate today; the customer is collecting two other bids this week"),
    any("Send the estimate with monthly financing shown"),
    hvacInstall(HVAC_EQUIPMENT, "Send a good / better / best estimate with the return upgrade as an option"),
    on(/heat pump/i, "Price a heat pump option and include the utility rebate paperwork"),
    on(/\bducts?\b|zoning|full system/i, "Quote the equipment and the duct repairs as separate line items"),
    on(/repair|diagnostic|leak search/i, "Send the repair estimate with a replacement price for comparison"),
  ],
  maintenance: {
    titles: ["AC tune-up", "Furnace tune-up and safety check", "Comfort Club maintenance visit"],
    checklist: [
      on(COOLING_VISIT, "Check refrigerant pressures and temperature split"),
      on(COOLING_VISIT, "Test capacitor, contactor and amp draws"),
      on(COOLING_VISIT, "Clean the outdoor coil and clear the drain line"),
      on(HEATING_VISIT, "Inspect burners, igniter and flame sensor"),
      on(HEATING_VISIT, "Test for carbon monoxide and check the flue"),
      on(HEATING_VISIT, "Measure heat rise and blower amp draw"),
      any("Replace the filter and check airflow"),
      any("Review findings and photos with the customer"),
    ],
    outcomes: [
      on(COOLING_VISIT, {
        summary: "Cooling tune-up complete. The system is running within spec.",
        findings: [
          "Temperature split is 19°F after cleaning the coil",
          "Capacitor tested at 38.2 µF against a 40 µF rating, within tolerance",
          "Condensate line flushed and treated with tablets",
        ],
        next: "No action needed. Next visit is due in six months",
      }),
      on(COOLING_VISIT, {
        summary: "Tune-up complete. One part is wearing and worth replacing before peak season.",
        findings: [
          "Contactor points are pitted",
          "Refrigerant pressures and superheat are in range",
          "Replaced the 16×25×1 filter; customer is on a 90-day reminder",
        ],
        next: "Quote a contactor replacement ($185) and send it with the visit report",
      }),
      on(COOLING_VISIT, {
        summary: "Maintenance visit complete. Replaced a weak capacitor while we were there.",
        findings: [
          "Run capacitor tested at 31 µF against a 45 µF rating",
          "Customer approved the replacement on the spot",
          "Amp draws are back within spec",
        ],
        next: "No further action. Next visit is due in six months",
      }),
      on(HEATING_VISIT, {
        summary: "Heating tune-up and safety check complete. The furnace is ready for winter.",
        findings: [
          "Flame sensor cleaned; microamps are back up to 3.8",
          "Heat rise is 52°F, inside the nameplate range",
          "No carbon monoxide at the registers",
        ],
        next: "No action needed. Next visit is due in six months",
      }),
      on(HEATING_VISIT, {
        summary: "Tune-up complete. One part should be replaced before it fails.",
        findings: [
          "Inducer motor bearings are getting loud",
          "Burners and heat exchanger look clean on camera",
          "Replaced the 16×25×1 filter; customer is on a 90-day reminder",
        ],
        next: "Quote an inducer motor replacement and send it with the visit report",
      }),
      on(HEATING_VISIT, {
        summary: "Safety check complete. Cleaned the burners and corrected a venting problem.",
        findings: [
          "Flue pipe had separated at one joint in the attic; reconnected and sealed",
          "Combustion analysis is clean after the burner cleaning",
          "CO detector in the hallway is past its date",
        ],
        next: "Customer is replacing the hallway CO detector this week",
      }),
    ],
    offer: "seasonal tune-up",
  },
  followUps: [
    hvacInstall(/./, "Post-install check"),
    hvacInstall(FORCED_AIR, "Thermostat setup follow-up"),
    on(HVAC_CHANGEOUT, "Final inspection with the city"),
    on(/repair|diagnostic|leak search|recharge/i, "Post-repair check"),
    any("Warranty callback"),
  ],
  // Written in the order a job goes: on a long job, the day's update is picked by how far along the work is.
  jobUpdates: [
    hvacInstall(/\bac\b|heat pump|full system|coil|compressor/i, "Recovered 6.5 lb of refrigerant from the old system and logged it."),
    hvacInstall(COOLING, "Old system is out and the pad is leveled. New condenser is set and strapped."),
    on(/boiler/i, "Old boiler is out. The new unit is hung and the near-boiler piping is about half done."),
    on(DUCTLESS, "Indoor unit is mounted and the line set is through the wall. Outdoor unit goes on the pad tomorrow."),
    on(/gas furnace|full system/i, "Furnace and coil are set and the transitions are sealed with mastic. Gas line tested, no leaks."),
    on(/duct replacement/i, "New trunk line is hung and sealed. Starting the branch runs to the bedrooms after lunch."),
    hvacInstall(REFRIGERANT_SIDE, "Line set is brazed and holding 450 psi on nitrogen. Pulling the vacuum first thing tomorrow."),
    on(HVAC_CHANGEOUT, "Permit is posted in the window. City inspection is booked for Thursday morning."),
    on(/duct (sealing|replacement)/i, "Every joint is sealed with mastic. Duct leakage tested at 4%, down from 22%."),
    on(DUCTLESS, "Both units are in and the system held vacuum at 300 microns. Showed the customer the remote and the app."),
    on(/boiler/i, "New boiler is fired and purged. All three zones are heating and the supply is holding 180°F."),
    hvacInstall(FORCED_AIR, "System started up clean: 18°F split, static at 0.52 in. w.c. Walking the customer through the thermostat now."),
    on(/duct repair|added run/i, "Reconnected the two loose runs in the crawlspace and added a supply to the back bedroom. Airflow is balanced room to room."),
    on(/air cleaner|purifier|humidifier|filter/i, "Unit is installed at the return and wired to the furnace control. Showed the customer how to service it."),
    on(/leak search|recharge|ac repair|coil replacement/i, "Found the leak at the evaporator coil with the electronic detector. System is repaired and holding pressure."),
    on(/leak search|recharge/i, "Leak was at a flare fitting on the suction line. Repaired it, pulled a vacuum and weighed in 3 lb of refrigerant."),
    on(/ac repair/i, "Replaced the failed run capacitor and the pitted contactor. Amp draws are back in spec and the house is cooling."),
    on(/furnace repair/i, "Replaced the cracked igniter and cleaned the flame sensor. Furnace lit on the first try through five cycles."),
    on(/diagnostic/i, "Traced the fault to a failed pressure switch. Showed the customer the reading and priced the repair before leaving."),
    on(/ac tune-?up|heat pump tune-?up|membership/i, "Tune-up is complete. Coil is clean, the drain is flushed and every reading is within spec."),
    on(/furnace tune-?up/i, "Tune-up and safety check are done. Burners are clean, CO reads zero at the registers and the filter is new."),
    on(/coil cleaning/i, "Pulled the top and washed the outdoor coil from the inside out. Head pressure dropped 40 psi."),
    on(/heater installation/i, "Unit heater is hung, vented and piped. Gas line tested tight and the thermostat is on the wall by the door."),
    on(/zoning/i, "Zone dampers are in and the panel is wired. Both thermostats are calling correctly."),
    any("Floor protection is down and the work area is set up. Walked the customer through today's plan."),
    any("On schedule. Sent the customer photos of today's progress."),
  ],
  jobIssues: [
    hvacInstall(HVAC_EQUIPMENT, "Plenum is rusted through at the base. Needs a new sheet-metal transition, about two extra hours."),
    hvacInstall(HVAC_EQUIPMENT, "Found knob-and-tube wiring in the attic near the air handler. An electrician needs to look before we energize."),
    hvacInstall(HVAC_EQUIPMENT, "Platform in the attic won't take the new air handler. Rebuilding it added half a day."),
    hvacInstall(REFRIGERANT_SIDE, "Existing line set is kinked inside the wall. Running a new one on the exterior with a cover."),
    on(DUCTS, "Found a section of duct wrapped in old asbestos tape. Stopped work in that area until it is tested."),
    on(/repair|diagnostic|leak search|tune-?up/i, "The part this system takes wasn't on the truck. The run to the supply house added about an hour."),
    any("A part arrived damaged from the distributor. The replacement is on tomorrow's truck."),
    any("Customer asked for a change after work started. Sent a change order for approval."),
  ],
  holdReasons: [
    hvacInstall(/\bac\b|heat pump|full system|coil/i, {
      note: "Evaporator coil is backordered at the distributor. ETA is next Wednesday; job is paused until it lands.",
      sms: "the matched indoor coil is backordered and should arrive next Wednesday",
    }),
    on(HVAC_CHANGEOUT, {
      note: "City asked for a revised load calculation before issuing the mechanical permit. Resubmitted this morning.",
      sms: "the city asked for one more document before issuing the permit",
    }),
    on(/heat pump|mini-?split|ductless|electric furnace/i, {
      note: "Customer asked to pause until the electrician upgrades the panel to 200 amps.",
      sms: "we're waiting on the panel upgrade before we can power the new system",
    }),
    any({
      note: "Equipment is backordered at the distributor. ETA is next Wednesday; job is paused until it lands.",
      sms: "the equipment is backordered and should arrive next Wednesday",
    }),
    any({
      note: "Customer asked to pause the work until they are back from a trip.",
      sms: "we're holding until you're back in town",
    }),
  ],
  photos: {
    before: [
      hvacInstall(COOLING, "Old condenser and pad"),
      on(/furnace|full system/i, "Data plate, existing furnace"),
      hvacInstall(FORCED_AIR, "Attic air handler"),
      on(/\bac (replacement|repair)|coil|full system|heat pump|leak/i, "Rusted drain pan"),
      on(DUCTS, "Crushed flex duct in the attic"),
      on(DUCTLESS, "Wall where the indoor unit will go"),
      on(/boiler/i, "Existing boiler and near-boiler piping"),
      on(AC_SERVICE, "Swollen capacitor and burnt contactor"),
      on(FURNACE_SERVICE, "Cracked hot-surface igniter"),
      on(/leak search|recharge/i, "Oil stain at the leak"),
      on(COOLING_TUNE_UP, "Outdoor coil before cleaning"),
      on(/furnace tune-?up/i, "Burners before cleaning"),
      on(/air cleaner|purifier|humidifier/i, "Return plenum before"),
      any("Existing thermostat wiring"),
      any("Existing equipment, wide shot"),
    ],
    progress: [
      on(/(ac|heat pump|furnace|system|boiler|air handler) replacement/i, "Old equipment removed"),
      hvacInstall(COOLING, "New pad set and leveled"),
      hvacInstall(REFRIGERANT_SIDE, "Line set brazed"),
      hvacInstall(/furnace|full system/i, "Furnace and coil set"),
      hvacInstall(REFRIGERANT_SIDE, "Vacuum at 320 microns"),
      on(/leak search|recharge/i, "Micron gauge after the repair"),
      hvacInstall(/furnace|full system|\bac\b|heat pump|duct replacement/i, "Sheet-metal transition"),
      on(/duct replacement/i, "New trunk line hung and sealed"),
      on(/duct sealing/i, "Mastic on every joint"),
      on(DUCTLESS, "Indoor unit mounted"),
      on(/boiler/i, "Near-boiler piping"),
      on(/zoning/i, "Zone dampers installed"),
      on(/ac repair|furnace repair/i, "New part installed"),
      on(/diagnostic/i, "Meter reading at the failed part"),
      on(COOLING_TUNE_UP, "Coil rinsed clean"),
      on(/furnace tune-?up/i, "Combustion analyzer reading"),
      any("Work area protected"),
      any("Materials staged"),
    ],
    after: [
      hvacInstall(COOLING, "New condenser installed"),
      hvacInstall(/furnace|full system/i, "Finished furnace closet"),
      hvacInstall(HVAC_EQUIPMENT, "Thermostat programmed"),
      on(DUCTS, "Sealed duct connections"),
      on(DUCTLESS, "Finished line-set cover"),
      on(/boiler/i, "New boiler installed"),
      on(/zoning/i, "Zone panel and thermostats"),
      on(/air cleaner|purifier|humidifier/i, "Unit mounted at the return"),
      on(/heater installation/i, "Unit heater hung and vented"),
      any("Final readings"),
      any("Finished work"),
      any("Clean work area"),
    ],
  },
  vendors: ["Johnstone Supply", "Ferguson HVAC", "Carrier Enterprise", "Lennox Stores", "Gemaire Distributors"],
  subs: [on(/replacement|installation|mini-split|heater/i, "Electric"), on(/duct|system|furnace|air handler|zoning|dehumidifier/i, "Sheet Metal"), on(/duct sealing|full duct/i, "Insulation")],
  tools: ["Refrigerant recovery machine", "Digital manifold gauges", "Vacuum pump and micron gauge", "Combustion analyzer"],
  estimateQA: [
    on(HVAC_CHANGEOUT, {
      q: "does that price include hauling away the old unit and pulling the permit?",
      a: "Yes, removal, disposal and the mechanical permit are all in that number. No surprises on install day.",
    }),
    on(HVAC_CHANGEOUT, {
      q: "is the 10-year warranty parts only, or does it cover labor too?",
      a: "It's 10 years on parts from the manufacturer, and we cover labor for the first two. I can add the 10-year labor plan as an option if you'd like to see it.",
    }),
    hvacInstall(HVAC_EQUIPMENT, {
      q: "how much would the higher-efficiency option really save us each month?",
      a: "For a home your size it's usually $15 to $25 a month in peak season. It also qualifies for the utility rebate, which I noted on the estimate.",
    }),
    hvacInstall(HVAC_EQUIPMENT, {
      q: "how long will we be without heating or cooling during the install?",
      a: "Plan on one day. We start around 8 and you'll have the system running again by dinner. If anything runs long we leave portable units.",
    }),
    on(/repair|diagnostic|leak search|recharge/i, {
      q: "is it worth repairing, or are we throwing good money after bad?",
      a: "At its age and with this repair it should give you several more seasons. I put a replacement price on the estimate too, so you can compare the two.",
    }),
    any({
      q: "is the price on the estimate final, or could it change once you start?",
      a: "That's the final price for the scope listed. If we find something unexpected we stop and show you before doing any extra work.",
    }),
  ],
  holdQA: {
    q: "Is it safe to keep running the old system until then?",
    a: "Yes, it's limping but safe to run. If it quits before then, call us and we'll drop off portable units at no charge.",
  },
  progress: [
    hvacInstall(/\bac\b|heat pump|full system|furnace|air handler/i, {
      update: "the old system is out and the new air handler is set. Line set and electrical tomorrow, then startup",
      ask: "could you move the thermostat to the hallway while you're at it?",
    }),
    hvacInstall(REFRIGERANT_SIDE, {
      update: "the equipment is in and the system is under vacuum overnight. Startup and the walkthrough are tomorrow morning",
      ask: "will someone show us how to change the filter before you leave?",
    }),
    on(/duct replacement|zoning/i, {
      update: "the new trunk line is in and sealed. Branch runs and the registers go in tomorrow",
      ask: "could you add a return in the upstairs hallway while the attic is open?",
    }),
    any({
      update: "we're on schedule and today's work is wrapped up",
      ask: "could the crew start a little after 9 tomorrow? The baby naps until then.",
    }),
  ],
  warranty: [
    hvacInstall(HVAC_EQUIPMENT, { thing: "the thermostat you installed", symptom: "showing a blank screen this morning" }),
    any({ thing: "the system you worked on", symptom: "making a rattling noise when it starts up" }),
  ],
  option: [hvacInstall(HVAC_EQUIPMENT, "the UV air purifier"), any("the extended labor warranty")],
  referralNoun: [
    hvacInstall(/\bac\b|air condition|full system/i, "our new AC"),
    hvacInstall(/heat pump/i, "our new heat pump"),
    hvacInstall(/furnace/i, "our new furnace"),
    on(/boiler/i, "our new boiler"),
    on(DUCTLESS, "our new mini-split"),
    any("the work on our system"),
  ],
  fallback: {
    categories: [
      category("hvac-fallback-install", "Installation & replacement", "New and replacement heating and cooling systems.", [
        jobType("hvac-fallback-ac", "Central AC replacement", 8, 5900, 11500),
        jobType("hvac-fallback-furnace", "Gas furnace replacement", 7, 3600, 8500),
      ]),
      category("hvac-fallback-service", "Repairs & maintenance", "Repairs, diagnostics and seasonal tune-ups.", [
        jobType("hvac-fallback-repair", "AC repair", 1.5, 180, 650),
        jobType("hvac-fallback-tune-up", "Seasonal tune-up", 1, 89, 149),
      ]),
    ],
    workflow: [
      stage("hvac-fallback-stage-assessment", "Site assessment", "Confirm the existing system and what the new one needs.", [
        "Photograph existing equipment and data plates",
        "Check ductwork, electrical and clearances",
      ]),
      stage("hvac-fallback-stage-install", "Installation", "Remove the old equipment and set the new system.", [
        "Recover refrigerant and remove old equipment",
        "Set and connect the new equipment",
        "Pressure test and pull a vacuum",
      ]),
      stage("hvac-fallback-stage-closeout", "Startup & closeout", "Commission the system and hand it over.", [
        "Record startup readings",
        "Walk the customer through the thermostat",
        "Clean up and collect final payment",
      ]),
    ],
  },
};

/* ── Plumbing ──────────────────────────────────────────────────────────── */

const WATER_HEATER = /water heater|tankless/i;
const GAS_WATER_HEATER = /tank water heater|tankless/i;
const REPIPE = /repipe|re-pipe|water line|supply line|piping/i;
/** The main line out to the street: sewer repairs, clearing, jetting and camera work. */
const SEWER = /sewer|main line|camera|hydro|jetting/i;
/** A stopped-up fixture drain inside the house. */
const CLOG = /drain clearing|clog|slow drain/i;
const FIXTURES = /faucet|toilet|fixture|disposal|sink|shower valve|hose bib/i;
const WATER_TREATMENT = /softener|filtration|water treatment|reverse osmosis/i;
const GAS_LINE = /gas line/i;
/** Pipe replaced in an open trench. */
const OPEN_TRENCH = /water line|sewer line (repair|replacement)|sewer replacement|excavat/i;
/** Pipe relined or burst in place from two small pits. */
const TRENCHLESS = /trenchless|lining|pipe bursting/i;
const UNDERGROUND = /trenchless|lining|pipe bursting|water line|sewer line (repair|replacement)|sewer replacement|excavat/i;
/** Short plumbing calls: a repair or a cleaning, with no new equipment and no permit. */
const plumbingInstall = except(
  /water heater repair|flush|anode|clearing|drain cleaning|jetting|camera inspection|leak detection|pipe leak repair|filter service|gas line repair|plumbing inspection/i,
);

/** A slab leak is under a slab: the only note for that house is the one that says so. */
const SLAB_WORK = /slab/i;
const notOnSlab = (unless: RegExp): RegExp => new RegExp(`${unless.source}|${SLAB_WORK.source}`, "i");

/** A house's water heater, pipes and sewer, and the work each rules out: no repipe of a house repiped in PEX last year. */
const PLUMBING_HOMES: Setup[] = [
  { value: "50-gal gas water heater, copper supply", fits: /water heater|tankless|flush|anode|gas line/i, unless: notOnSlab(/electric|40-gallon|galvanized|polybutylene|repipe/), built: [1960, 2016] },
  { value: "40-gal gas water heater, copper supply", fits: /water heater|tankless|flush|anode|gas line|40-gallon/i, unless: notOnSlab(/electric|galvanized|polybutylene|repipe/), built: [1960, 2016] },
  { value: "40-gal electric water heater in the garage", fits: /water heater|flush|anode|40-gallon/i, unless: notOnSlab(/gas|pilot|tankless|propane/), climates: ["hot", "mild"] },
  { value: "galvanized supply lines, cast-iron drains", fits: /repipe|galvanized|low pressure/i, unless: notOnSlab(/polybutylene|tankless/), built: [1930, 1965] },
  { value: "polybutylene supply lines, 50-gal gas water heater", fits: /repipe|polybutylene/i, unless: notOnSlab(/galvanized|electric/), built: [1978, 1995] },
  {
    value: "PEX repipe in 2019, tankless water heater",
    fits: /softener|filtration|water treatment/i,
    unless: notOnSlab(/repipe|galvanized|polybutylene|tank\b|tankless|water heater|flush|anode|pilot|40-gallon|years old/),
    built: [1950, 1995],
  },
  { value: "slab foundation, copper under the slab", fits: SLAB_WORK, unless: /galvanized|polybutylene|septic|\bwell\b/i, built: [1960, 2005] },
  { value: "2.5 baths, clay sewer line to the street", fits: /sewer|main line|camera|jetting|trenchless/i, unless: notOnSlab(/septic|\bwell\b/), built: [1930, 1985] },
  { value: "3 baths with a recirculation loop", fits: /recirc/i, unless: notOnSlab(/galvanized|polybutylene|repipe/), built: [1990, 2022] },
  { value: "septic system and a well pump", fits: /\bwell\b|softener|filtration|water treatment/i, unless: notOnSlab(/sewer|main line|trenchless|jetting|camera|city|water line/) },
];

const plumbing: TradeProfile = {
  ownerTitle: "Owner & Master Plumber",
  techTitles: ["Master Plumber", "Journeyman Plumber", "Service Plumber", "Drain Technician", "Journeyman Plumber", "Apprentice Plumber"],
  salesTitles: ["Service Advisor", "Project Estimator"],
  visitNoun: "On-site estimate",
  visitMinutes: 60,
  crew: [1, 2],
  costMix: { labor: 0.5, materials: 0.4, subcontractors: 0, other: 0.1 },
  subShare: 0.08,
  margin: [0.38, 0.52],
  permitted: /tank water heater|tankless|heat pump water heater|repipe|sewer repair|sewer line repair|trenchless|gas line (for|upsizing)|slab leak|water line/i,
  signature: /water heater (replacement|installation)|repipe|trenchless|softener installation/i,
  supplies: "Fixtures and materials",
  seasonality: {
    hot: [1.02, 1.0, 0.99, 0.98, 0.99, 1.02, 1.04, 1.03, 0.99, 0.98, 0.98, 1.0],
    cold: [1.14, 1.08, 0.98, 0.95, 0.96, 0.98, 0.99, 0.98, 0.96, 0.98, 1.02, 1.1],
    mild: [1.06, 1.03, 0.99, 0.97, 0.98, 1.0, 1.0, 0.99, 0.97, 0.98, 1.0, 1.05],
  },
  property: (draws, home) => describeHome(draws, home, PLUMBING_HOMES),
  commercial: [any("two restrooms and a grease trap"), any("tankless water heaters and a backflow preventer"), any("six fixtures on a 2 in. main")],
  leadNotes: [
    on(GAS_WATER_HEATER, "Water heater is 14 years old and leaking at the base. Asked about going tankless."),
    on(/heat pump water heater/i, "Gas water heater still works, but they want a heat pump model for the rebate. Asked what the garage needs electrically."),
    on(/water heater repair/i, "No hot water since last night. The pilot won't stay lit on an 8-year-old gas water heater."),
    on(/flush|anode/i, "Water heater rumbles and pops when it heats. It has never been flushed in nine years."),
    on(REPIPE, "Low pressure at every fixture upstairs. House still has the original galvanized lines."),
    on(SEWER, "Main line backs up every few months. Wants a camera inspection and a permanent fix."),
    on(CLOG, "Kitchen sink drains slowly and gurgles when the dishwasher runs. Store-bought drain cleaner didn't help."),
    on(/hydro|jetting/i, "Grease keeps building up in the kitchen line of a rental. Snaking only lasts a month, so they asked about jetting."),
    on(/slab|leak detection/i, "Water bill doubled and they suspect a slab leak. Meter spins with everything off."),
    on(/gas line (for|upsizing)/i, "Remodeling the kitchen and needs the gas line moved to the island for a new range."),
    on(/sewer|camera/i, "Sewer smell in the hall bath that comes and goes. Two other plumbers couldn't find it."),
    plumbingInstall(WATER_TREATMENT, "Wants a whole-home filtration system and a softener. Water is very hard."),
    on(/filter service|softener service/i, "Tap water tastes like chlorine again and the softener has stopped using salt. Neither has been serviced in two years."),
    on(REPIPE, "Buying the house next month. Inspector found polybutylene supply lines."),
    on(/sewer repair|trenchless|sewer line repair/i, "Tree roots in the sewer line, confirmed by the city. Needs the repair done before closing."),
    on(/gas line (for|upsizing)/i, "Outdoor kitchen going in. Needs gas run to a built-in grill about 40 ft from the house."),
    on(/gas line repair/i, "Smelled gas near the meter and the utility shut it off. Needs the leak repaired and a pressure test to get service back."),
    on(/toilet/i, "Toilet in the primary bath rocks and there's a stain on the ceiling below it."),
    on(WATER_HEATER, "Hot water runs out after one shower. Family of five on a 40-gallon tank."),
    on(/sump/i, "Basement took on water in the last storm. Sump pump is 15 years old and has no backup."),
    on(/faucet|fixture|sink/i, "Replacing every faucet in the house before listing it. Has the fixtures on site already."),
    on(/disposal/i, "Disposal hums but won't spin, and it's leaking from the bottom. Wants a quieter one put in."),
    on(/shower valve/i, "Shower goes scalding when someone flushes. Wants a pressure-balancing valve and new trim."),
    on(/hose bib/i, "Hose bib split over the winter and sprays inside the wall whenever it's turned on."),
    on(/water line|main water/i, "Soggy spot in the front yard between the meter and the house. Pressure has dropped."),
    on(/pipe leak repair|leak detection/i, "Stain is spreading on the kitchen ceiling under the upstairs bath. Not sure where it's coming from."),
  ],
  leadTags: [on(/slab leak/i, "Slab leak"), on(/leak|repipe|water heater/i, "Insurance claim"), on(/water heater/i, "Tankless")],
  urgentAsk: (_cold, job) =>
    /water heater/i.test(job) ? "Text is best. The water heater is leaking from the bottom and I shut off the valve. How soon can someone come out?" : undefined,
  dispatchNotes: [
    any("Main shut-off is at the curb. Bring the meter key."),
    plumbingInstall(WATER_HEATER, "Water heater is in the attic. Two-person carry on the way down."),
    on(/leak|repipe|water heater|water line/i, "Customer shut the water off at the street last night and needs it back on today if possible."),
    on(SEWER, "Cleanout is in the front flower bed, left of the walkway."),
    any("Tenant works nights. Knock loudly and don't use the bell."),
    on(/repipe|slab|leak|water line/i, "Crawlspace access is through the hall closet floor. Bring the low-profile lights."),
    on(SEWER, "Bring the camera and the locator. Customer wants the footage emailed."),
    any("Gate code 4471#. Park by the garage, not on the grass."),
    any("Customer is on a well. The pressure tank is in the pump house out back."),
    on(UNDERGROUND, "HOA requires 24 hours' notice before any street excavation."),
  ],
  findings: [
    on(WATER_HEATER, "50-gallon gas water heater from 2011; rust at the base and a slow drip at the T&P line"),
    on(REPIPE, "Galvanized supply lines throughout; static pressure is 82 psi with no pressure regulator"),
    on(SEWER, "Camera found root intrusion at 38 ft and an offset joint at 52 ft in the clay line"),
    on(/slab|leak/i, "Leak located under the hall bath with the acoustic sensor, on the hot side"),
    on(SEWER, "Main cleanout is buried about 6 in. below grade by the front bed"),
    on(WATER_TREATMENT, "Water hardness tested at 18 grains per gallon"),
    on(/tankless/i, "Gas meter is sized for 250K BTU; a tankless unit needs a 3/4 in. line upgrade"),
    on(GAS_LINE, "Gas meter is sized for 250K BTU; the new appliance brings the house to 310K, so the utility has to upsize the meter"),
    on(/toilet/i, "Toilet flange is cracked and the subfloor is soft around it"),
    on(WATER_HEATER, "No expansion tank on the water heater; code requires one on this closed system"),
    on(/heat pump water heater/i, "Garage has the 700 cu ft of air a heat pump unit needs, but the nearest 240 V circuit is the dryer's"),
    on(/drain clearing|clog|slow drain|sink|disposal/i, "Kitchen drain is 1-1/2 in. galvanized with heavy scale, so flow is about half"),
    on(REPIPE, "Polybutylene supply lines with plastic fittings in the attic"),
    on(/sewer/i, "Sewer line has a 12 ft belly holding water near the property line"),
    on(/sump/i, "Sump pit is undersized and the discharge line dumps right at the foundation"),
    on(/water line|main water/i, "Service line is 3/4 in. copper with a pinhole leak about 14 ft from the meter"),
    on(FIXTURES, "Shut-off valves under the sinks are original multi-turn stops and two are seized"),
    any("Water pressure at the hose bib is 68 psi"),
    any("Access is good; no cabinets or finished walls need to come out"),
    any("Customer wants the work done while they are out of town next week"),
  ],
  visitSummaries: [
    any("Walked the house with the customer, took photos and measurements, and explained the options."),
    on(/leak|repair|clog|drain|sewer|repipe/i, "Found the cause, showed the customer and talked through a repair versus a longer-term fix."),
    on(WATER_HEATER, "Inspected the water heater and supply lines and talked through tank versus tankless."),
    on(SEWER, "Ran the camera from the cleanout to the city tap and showed the customer the footage."),
    on(/slab|leak/i, "Traced the leak and marked the spot. Customer wants a reroute priced against a spot repair."),
    on(REPIPE, "Measured for a full repipe and counted fixtures: 2.5 baths, kitchen, laundry and two hose bibs."),
    on(FIXTURES, "Went room by room, counted fixtures and checked every shut-off valve."),
    on(WATER_TREATMENT, "Tested the water, found the spot to tie in at the main and showed the customer two system sizes."),
    on(GAS_LINE, "Measured the run, added up the BTU load and checked the meter and regulator."),
  ],
  nextSteps: [
    any("Send the estimate today; the customer wants the work scheduled this week"),
    any("Send the estimate with the optional items listed separately"),
    on(/water heater repair|leak|sewer|slab/i, "Send the estimate with a repair option and a replacement option"),
    on(GAS_WATER_HEATER, "Send estimates for a like-for-like tank and a tankless conversion"),
    on(/sewer repair|trenchless|sewer line repair/i, "Quote a trenchless sewer repair and a traditional dig for comparison"),
    on(/repipe/i, "Price the whole-home repipe with drywall patching as a separate line"),
    on(SEWER, "Send the estimate with the camera footage link; the customer is sharing it with the seller"),
  ],
  maintenance: {
    titles: ["Annual plumbing inspection", "Water heater flush and inspection", "Drain maintenance visit"],
    checklist: [
      any("Test water pressure and the pressure regulator"),
      on(/water heater|annual/i, "Flush the water heater and check the anode rod"),
      on(/water heater/i, "Test the T&P valve and check the venting"),
      on(/annual/i, "Check under-sink supply lines and shut-off valves"),
      on(/annual/i, "Dye-test toilets for silent leaks"),
      on(/drain|annual/i, "Run the main line and check the cleanout"),
      on(/drain/i, "Cable the kitchen and laundry lines"),
      any("Review findings with the customer"),
    ],
    outcomes: [
      on(/annual/i, {
        summary: "Annual inspection complete. No active leaks found.",
        findings: [
          "Static pressure is 64 psi with the regulator holding steady",
          "Every fixture shut-off turns freely",
          "Water heater is venting and draining correctly",
        ],
        next: "No action needed. Next inspection in 12 months",
      }),
      on(/annual/i, {
        summary: "Inspection complete. Two small things fixed on the spot, one to quote.",
        findings: [
          "Two toilets failed the dye test; flappers replaced",
          "Washing machine hoses are the original rubber ones",
          "Static pressure is 71 psi",
        ],
        next: "Quote braided supply lines for the laundry ($145)",
      }),
      on(/water heater/i, {
        summary: "Flushed the water heater and inspected the anode. The tank is in good shape for its age.",
        findings: [
          "Flushed roughly 3 gallons of sediment from the tank",
          "Anode rod is about 60% consumed",
          "T&P valve tested and reseated",
        ],
        next: "Plan an anode rod replacement at the next visit",
      }),
      on(/water heater/i, {
        summary: "Water heater flush complete. The tank is getting near the end of its life.",
        findings: [
          "Rust at the base of the tank and on the cold nipple",
          "Burner flame is clean after the flush",
          "The unit is 12 years old",
        ],
        next: "Send replacement options so they can plan ahead",
      }),
      on(/drain/i, {
        summary: "Ran the main and the kitchen line. Both are flowing well.",
        findings: [
          "Light root growth at the first joint, cleared with the cutter",
          "Kitchen line had moderate grease; cabled and flushed",
          "Cleanout cap was cracked and has been replaced",
        ],
        next: "No action needed. Repeat in 12 months",
      }),
      on(/drain/i, {
        summary: "Drain maintenance complete. The main line needs watching.",
        findings: [
          "Roots are back at 38 ft, eight months after the last clearing",
          "Camera shows an offset joint at the same spot",
          "The line is flowing fully after cabling",
        ],
        next: "Quote a spot repair at the offset joint",
      }),
    ],
    offer: "annual plumbing inspection",
  },
  followUps: [
    except(/sewer/i)(/leak|repair|hose bib/i, "Post-repair leak check"),
    plumbingInstall(/water heater|tankless|repipe|faucet|toilet|shower valve|disposal|gas line|softener|filtration/i, "Leak check on the new connections"),
    plumbingInstall(/water heater|tankless|repipe|sewer|gas line|slab|water line/i, "Final inspection with the city"),
    on(/repipe|slab|shower valve|pipe leak/i, "Drywall patch walkthrough"),
    on(/sewer|clearing|jetting|clog|slow drain/i, "Follow-up camera check"),
    any("Warranty callback"),
  ],
  // Written in the order a job goes: on a long job, the day's update is picked by how far along the work is.
  jobUpdates: [
    plumbingInstall(WATER_HEATER, "Old tank is drained and out. New unit is set on the stand with the pan and drain line run."),
    on(/water heater repair/i, "Replaced the thermocouple and the gas control valve. Burner lit on the first try and the tank is recovering."),
    on(/flush|anode/i, "Flushed about four gallons of sediment and swapped the anode rod. The T&P valve tested fine."),
    on(/repipe/i, "Walls are open at every fixture and the old lines are cut out. The new manifold is mounted in the garage."),
    on(/repipe/i, "Upstairs is fully repiped and under pressure. Starting on the main floor tomorrow."),
    on(OPEN_TRENCH, "Trench is open to the property line. New pipe goes in after the inspector signs off on the bedding."),
    on(TRENCHLESS, "Both access pits are dug and the old line is cleaned and descaled. The liner goes in tomorrow morning."),
    on(TRENCHLESS, "Liner is cured and the branch connections are reinstated. Camera shows a smooth pipe from the house to the city tap."),
    on(/slab|pipe leak/i, "Leak is exposed and repaired. Leaving it open overnight under pressure before we close up."),
    on(/repipe|water line|slab/i, "Pressure test held at 100 psi for 30 minutes. Insulating the hot lines now."),
    on(/tankless/i, "Gas line upgraded to 3/4 in. and soap-tested. The unit is mounted and vented."),
    plumbingInstall(GAS_LINE, "New gas line is run, strapped and tied in. Holding 15 psi on the gauge for the inspector."),
    on(/gas line repair/i, "Replaced the leaking union at the meter and retested the whole system. It held 10 psi for 15 minutes, and the utility relit the appliances."),
    on(SEWER, "Camera confirmed the line is clean end to end. Footage is saved to the job."),
    on(/sewer line clearing|main line/i, "Line is open. Cut out a mass of roots at 40 ft and ran water for ten minutes to confirm full flow."),
    on(/hydro|jetting/i, "Jetted the line at 4,000 psi from the cleanout to the city tap. Pipe walls are clean on camera and the flow is back."),
    on(CLOG, "Cleared a grease and hair clog about 12 ft down the line. Sink drains fast now and the trap is back together with new washers."),
    on(/pipe leak repair/i, "Cut out the pinholed section and sweated in new copper. Dry under pressure after an hour."),
    on(/leak detection/i, "Pinpointed the leak with the acoustic sensor and marked the floor. Sent the customer the report with photos."),
    on(FIXTURES, "Old fixtures are out and the new ones are set. Checking every connection for drips before we leave."),
    plumbingInstall(WATER_TREATMENT, "System is plumbed in at the main with a bypass. Running the first regeneration cycle now."),
    on(/filter service/i, "Swapped the filter cartridges and topped off the salt. Hardness at the kitchen tap is back under one grain."),
    on(/sump/i, "New pump and check valve are in. Tested the float three times; discharge now runs 10 ft from the house."),
    any("Water is back on for the night. Work area is cleaned up and protected."),
    any("On schedule. Sent the customer photos of today's progress."),
  ],
  jobIssues: [
    on(/slab|leak|repipe/i, "Found a second leak on the cold side once we had it open. Repair is done but it added three hours."),
    on(/fixture|faucet|toilet|disposal|shower valve|repipe|water heater/i, "Old shut-off valves crumbled when we touched them. Replaced four angle stops that weren't on the estimate."),
    on(OPEN_TRENCH, "The line is 2 ft deeper than the locate showed. Need the larger excavator tomorrow."),
    on(TRENCHLESS, "Camera found a collapsed section the liner can't bridge. That six feet has to be dug up and replaced first."),
    on(/repipe|toilet|shower valve/i, "Vent stack is cracked inside the wall. A section has to be replaced before we can close up."),
    on(GAS_WATER_HEATER, "Flue doesn't meet current code for the new heater. Rerouting it adds about two hours and a few fittings."),
    on(/heat pump water heater/i, "The closet doesn't have the air volume a heat pump unit needs. Adding a louvered door, which the customer approved."),
    any("A fitting we need is out of stock locally. Picking it up from the supply house across town in the morning."),
  ],
  holdReasons: [
    on(UNDERGROUND, {
      note: "Waiting on the city to mark utilities before we dig. The locate ticket is due Thursday.",
      sms: "we're waiting on the city to mark the underground utilities before we dig",
    }),
    plumbingInstall(WATER_HEATER, {
      note: "The unit arrived damaged in shipping. Replacement ships tomorrow.",
      sms: "the new unit arrived damaged and the replacement is on its way",
    }),
    on(/slab/i, {
      note: "Customer is deciding between a spot repair and a full reroute after seeing where the leak is.",
      sms: "we're holding until you decide between the reroute and the spot repair",
    }),
    any({
      note: "Waiting on the city inspector. The earliest slot is next Tuesday.",
      sms: "the city's earliest inspection slot is next Tuesday",
    }),
    any({
      note: "Special-order part is a week out from the supplier. Job is paused until it arrives.",
      sms: "a special-order part is about a week out from our supplier",
    }),
  ],
  photos: {
    before: [
      on(WATER_HEATER, "Existing water heater and flue"),
      on(REPIPE, "Corroded galvanized line"),
      on(SEWER, "Camera view, root intrusion"),
      on(/slab/i, "Wet slab at the hall bath"),
      on(/pipe leak|leak detection/i, "Water stain on the ceiling"),
      on(FIXTURES, "Existing fixtures"),
      on(CLOG, "Standing water in the sink"),
      plumbingInstall(WATER_TREATMENT, "Main line where the system ties in"),
      on(GAS_LINE, "Gas meter and regulator"),
      any("Existing conditions"),
      any("Work area before we started"),
    ],
    progress: [
      plumbingInstall(WATER_HEATER, "Old tank removed"),
      on(/repipe/i, "Walls open, old lines out"),
      on(/pex/i, "PEX manifold installed"),
      on(/copper/i, "New copper, soldered and strapped"),
      on(OPEN_TRENCH, "Trench to the property line"),
      on(TRENCHLESS, "Access pit at the cleanout"),
      on(TRENCHLESS, "Liner ready to pull"),
      on(/slab|pipe leak/i, "Leak exposed"),
      plumbingInstall(/tankless|gas line/i, "New gas line run"),
      on(/repipe|water line|slab|pipe leak|gas line/i, "Pressure test gauge"),
      on(/clearing|clog|slow drain/i, "Cable through the cleanout"),
      on(/hydro|jetting/i, "Jetter hose in the cleanout"),
      any("Work area protected"),
      any("Materials staged"),
    ],
    after: [
      plumbingInstall(WATER_HEATER, "New water heater installed"),
      on(/repipe/i, "Finished repipe, attic runs"),
      on(OPEN_TRENCH, "Backfilled trench"),
      on(TRENCHLESS, "Access pits backfilled"),
      on(SEWER, "Clean camera pass"),
      on(FIXTURES, "New fixtures installed"),
      plumbingInstall(WATER_TREATMENT, "System installed with bypass"),
      plumbingInstall(GAS_LINE, "Finished gas line, tagged"),
      any("Finished work"),
      any("Work area cleaned up"),
    ],
  },
  vendors: ["Ferguson", "Winsupply", "Hajoca", "Home Depot Pro", "Moore Supply Co."],
  subs: [on(/sewer|trenchless|water line|gas line/i, "Excavation"), on(/repipe|leak|shower valve/i, "Drywall"), on(/slab/i, "Concrete")],
  tools: ["Sewer inspection camera", "Sectional drain machine", "Press tool and jaws", "Pipe locator"],
  estimateQA: [
    on(/repipe|slab|leak repair|shower valve/i, {
      q: "does the price include patching the drywall where you open the walls?",
      a: "It includes closing every opening with new drywall, taped and ready for paint. Texture and paint are listed as an option below the total.",
    }),
    plumbingInstall(/water heater|tankless|repipe|sewer|gas line|slab|water line/i, {
      q: "are the permit and the city inspection included?",
      a: "Yes, both are in the price. We schedule the inspection and meet the inspector, so you don't need to be home for it.",
    }),
    on(/water heater|tankless|repipe|slab|leak|faucet|fixture|toilet|softener|filtration|shower valve|hose bib/i, {
      q: "how long will the water be off?",
      a: "A few hours while we make the connections. You'll have water back the same evening.",
    }),
    plumbingInstall(WATER_HEATER, {
      q: "what's the warranty on the new water heater?",
      a: "The manufacturer covers the tank for 12 years and parts for 5, and our labor is covered for 2 years on top of that.",
    }),
    on(UNDERGROUND, {
      q: "will you have to dig up the driveway?",
      a: "No. We can pull the new line through from two small pits, one by the house and one by the street. The driveway stays as it is.",
    }),
    on(/clearing|jetting|clog|slow drain/i, {
      q: "if it backs up again, do we pay for another visit?",
      a: "Not within 90 days. If the same line stops up again in that window, we come back and clear it at no charge.",
    }),
    any({
      q: "is that the total, or could there be extra charges once you start?",
      a: "That's the total for the scope on the estimate. If we open something up and find more, you get photos and a price before we touch it.",
    }),
    any({
      q: "how soon could you get us on the schedule if we say yes?",
      a: "I have openings early next week. Approve the estimate online and the office will call you the same day with a time.",
    }),
  ],
  holdQA: {
    q: "Is it OK to keep using the water in the meantime?",
    a: "Yes, normal use is fine. Just keep that one valve closed, and call us right away if you see any new water.",
  },
  progress: [
    on(/repipe/i, {
      update: "the upstairs is fully repiped and holding pressure. The main floor is next",
      ask: "can you add a shut-off for the fridge line while the wall is open?",
    }),
    on(OPEN_TRENCH, {
      update: "the new line is in the trench and passed inspection. We backfill and clean up tomorrow",
      ask: "will the sprinkler line you found get reconnected too?",
    }),
    on(TRENCHLESS, {
      update: "the old line is cleaned out and the liner goes in tomorrow morning. You can use the water normally tonight",
      ask: "will the two pits in the yard be filled back in when you're done?",
    }),
    plumbingInstall(WATER_HEATER, {
      update: "the old heater is out and the new one is mounted. Gas and venting get finished tomorrow, then we fire it up",
      ask: "can you set the temperature to 125? We have little kids.",
    }),
    any({
      update: "today's work is done and the water is back on. We finish up tomorrow morning",
      ask: "could you take a quick look at the hose bib out back while you're here?",
    }),
  ],
  warranty: [
    on(/faucet|sink|fixture|repipe/i, { thing: "the kitchen faucet you installed", symptom: "dripping at the base again" }),
    plumbingInstall(WATER_HEATER, { thing: "the new water heater", symptom: "making a popping noise when it heats up" }),
    on(/sewer|clearing|jetting|clog|slow drain/i, { thing: "the line you cleared", symptom: "draining slowly again" }),
    any({ thing: "the work you did last month", symptom: "showing a little moisture again" }),
  ],
  option: [
    plumbingInstall(WATER_HEATER, "the recirculation pump"),
    on(/sewer|clearing|jetting|clog|slow drain/i, "the two-way cleanout"),
    any("the whole-home shut-off valve upgrade"),
  ],
  referralNoun: [on(WATER_HEATER, "our water heater"), on(/repipe/i, "our repipe"), on(/sewer/i, "our sewer line"), any("our plumbing work")],
  fallback: {
    categories: [
      category("plumbing-fallback-water-heaters", "Water heaters", "Tank and tankless water heaters, replaced and installed to code.", [
        jobType("plumbing-fallback-tank", "Tank water heater replacement", 4, 1800, 3600),
        jobType("plumbing-fallback-tankless", "Tankless water heater installation", 7, 3800, 6500),
      ]),
      category("plumbing-fallback-repipe", "Repipes & water lines", "Whole-home repipes, main lines and slab leaks.", [
        jobType("plumbing-fallback-repipe-whole-home", "Whole-home repipe", 24, 6500, 14000),
        jobType("plumbing-fallback-main-line", "Main water line replacement", 10, 2800, 6500),
        jobType("plumbing-fallback-slab-leak", "Slab leak repair", 6, 1400, 3800),
      ]),
      category("plumbing-fallback-drains", "Drains & sewer", "Sewer repairs, drain cleaning and camera inspections.", [
        jobType("plumbing-fallback-sewer", "Sewer line repair", 12, 3500, 9500),
        jobType("plumbing-fallback-drain-cleaning", "Main line drain cleaning", 1.5, 180, 450),
        jobType("plumbing-fallback-camera", "Sewer camera inspection", 1, 150, 350),
      ]),
      category("plumbing-fallback-fixtures", "Fixtures & repairs", "Faucets, toilets and leak repairs.", [
        jobType("plumbing-fallback-faucet", "Faucet or fixture replacement", 1.5, 220, 650),
        jobType("plumbing-fallback-toilet", "Toilet replacement", 2, 380, 850),
        jobType("plumbing-fallback-leak", "Leak repair", 1.5, 180, 600),
      ]),
      category("plumbing-fallback-maintenance", "Maintenance", "Annual inspections and water heater service.", [
        jobType("plumbing-fallback-inspection", "Annual plumbing inspection", 1, 99, 189),
        jobType("plumbing-fallback-flush", "Water heater flush", 1, 119, 199),
      ]),
    ],
    workflow: [
      stage("plumbing-fallback-stage-assessment", "Assessment", "Confirm the scope and protect the home before work starts.", [
        "Locate shut-offs and confirm the scope",
        "Photograph existing piping and fixtures",
        "Protect floors and the work area",
      ]),
      stage("plumbing-fallback-stage-permit", "Permit & materials", "Line up the permit and everything the job needs.", [
        "Pull the plumbing permit",
        "Order and stage materials",
      ]),
      stage("plumbing-fallback-stage-rough", "Rough work", "Take out the old and install the new.", [
        "Shut off and drain the system",
        "Remove old piping or equipment",
        "Install new piping, fittings and supports",
      ]),
      stage("plumbing-fallback-stage-testing", "Testing & inspection", "Prove the work holds before anything is closed up.", [
        "Pressure test and check every joint",
        "Meet the inspector and record the result",
      ]),
      stage("plumbing-fallback-stage-closeout", "Finish & closeout", "Put the home back together and hand over.", [
        "Restore water and purge air from the lines",
        "Patch access openings and clean up",
        "Walk the customer through the work and collect final payment",
      ]),
    ],
  },
};

/* ── Roofing ───────────────────────────────────────────────────────────── */

/** Any full roof replacement, steep or flat. */
const REROOF = /roof replacement|re-?roof|replace my roof|metal roof|tile roof|flat roof|tpo|roof install|new roof|full roof/i;
/** Pitched roofs: slopes, ridges and valleys. */
const STEEP = /roof replacement|re-?roof|replace my roof|shingle|metal roof|tile roof/i;
const SHINGLE = /shingle/i;
const FLAT = /flat roof|tpo|low-slope|membrane/i;
const ROOF_REPAIR = /leak repair|flashing|storm damage repair|chimney|patch|repair a leak/i;
const TARP = /tarp|emergency/i;
/** Storm and hail work that runs through an insurance claim. */
const CLAIM = /storm|hail|shingle|replace my roof/i;
/** Work done up on the roof itself (gutters and siding are not). */
const ON_ROOF = /roof|flashing|skylight|ridge vent|attic fan|pipe boot|tarp|storm/i;
const ATTIC_VENT = /ridge vent|attic fan/i;
const GUTTERS = /gutter|downspout/i;
const NEW_GUTTERS = /gutter installation|seamless/i;
const FASCIA = /fascia|soffit/i;
const SIDING = /siding/i;
/** Chimney and wall flashing; a pipe boot is its own small repair. */
const chimney = except(/pipe boot/i);

/** What a roof is covered with, and the work each rules out: a shingle roof gets no tile repair. */
const ROOF_HOMES: Setup[] = [
  { value: "architectural shingle", fits: /shingle|replace my roof|storm|hail|metal roof/i, unless: /tile/i },
  { value: "3-tab shingle", fits: /shingle|replace my roof|storm|hail|metal roof/i, unless: /tile/i },
  { value: "architectural shingle over one old layer", fits: /shingle|replace my roof/i, unless: /tile|metal roof/i },
  { value: "concrete tile", fits: /tile/i, unless: /shingle|metal roof/i, climates: ["hot", "mild"] },
  { value: "standing-seam metal", unless: /shingle|tile|metal roof|roof replacement|replace my roof/i },
];
/** A roof that is being replaced, or is said to be near the end, has had its years. */
const OLD_ROOF = /roof replacement|replace my roof|years left|same age/i;
const ROOF_AGE_WORDS: Record<string, number> = { ten: 10 };

/**
 * "28 squares · architectural shingle · 19-year-old roof · 6/12 pitch": the size the customer gave the calculator, a
 * covering their work fits, and an age that agrees with what they said about it.
 */
function describeRoof(draws: HomeDraws, home: HomeWork): string {
  const material = chooseSetup(ROOF_HOMES, home, draws[3])?.value ?? "architectural shingle";
  const size = /Roof size: (\d+) squares/.exec(home.said);
  const squares = size ? Number(size[1]) : 18 + Math.floor(draws[0] * 29);
  let [from, to] = /over one old layer/.test(material) ? [16, 30] : /3-tab/.test(material) ? [12, 28] : [6, 24];
  if (OLD_ROOF.test(home.work)) [from, to] = [Math.max(from, 16), Math.max(to, 28)];
  if (/original from the 90s/i.test(home.said)) [from, to] = [home.year - 1999, home.year - 1990];
  const stated = /Roof is (?:about )?(\d+|ten) years old|Roof age: (\d+) years/i.exec(home.said);
  const told = stated ? (ROOF_AGE_WORDS[(stated[1] ?? "").toLowerCase()] ?? Number(stated[1] ?? stated[2])) : Number.NaN;
  const age = Number.isFinite(told) ? told : from + Math.floor(draws[1] * (to - from + 1));
  return `${squares} squares · ${material} · ${age}-year-old roof · ${pickAt(["4/12", "5/12", "6/12", "8/12", "10/12"], draws[2])} pitch`;
}

const roofing: TradeProfile = {
  ownerTitle: "Owner",
  techTitles: ["Roofing Crew Lead", "Roofing Foreman", "Roofer", "Roofing Installer", "Repair Technician", "Roofer", "Gutter Installer", "Roofing Laborer"],
  salesTitles: ["Roofing Estimator", "Project Consultant", "Storm Damage Specialist"],
  visitNoun: "Roof inspection",
  visitMinutes: 60,
  crew: [3, 4],
  costMix: { labor: 0.3, materials: 0.47, subcontractors: 0.15, other: 0.08 },
  subShare: 0.25,
  margin: [0.3, 0.44],
  permitted: /roof replacement|roof installation|flat roof|tpo|fiber cement|siding installation/i,
  signature: /roof replacement|flat roof|siding installation|gutter installation|storm damage repair/i,
  supplies: "Materials and supplies",
  seasonality: {
    hot: [0.86, 0.9, 1.02, 1.1, 1.12, 1.06, 0.98, 1.02, 1.1, 1.1, 0.94, 0.8],
    cold: [0.5, 0.55, 0.82, 1.12, 1.3, 1.36, 1.28, 1.26, 1.22, 1.1, 0.8, 0.52],
    mild: [0.7, 0.76, 0.95, 1.12, 1.22, 1.24, 1.14, 1.12, 1.12, 1.06, 0.88, 0.7],
  },
  property: (draws, home) => describeRoof(draws, home),
  commercial: [any("TPO flat roof, about 60 squares"), any("metal roof with parapet walls"), any("modified bitumen over the back half")],
  leadNotes: [
    on(/leak repair|repair a leak|storm damage repair|shingle/i, "Water stain on the bedroom ceiling after last week's storm. Roof is about 18 years old."),
    on(/shingle|replace my roof/i, "Insurance adjuster approved a full replacement for hail. Wants our scope to match the claim."),
    on(REROOF, "Neighbor is getting a new roof and theirs is the same age. Wants a price to plan for."),
    on(/storm damage repair|tarp|emergency/i, "Lost a dozen shingles on the back slope in the wind. A tarp is on for now."),
    on(REROOF, "Selling in the spring. Buyer's inspector says the roof has two or three years left."),
    on(/metal/i, "Wants to switch from shingle to standing-seam metal and asked about the price difference."),
    on(/gutter installation|seamless|gutters & downspouts/i, "Gutters overflow at the front entry every time it rains. Fascia is starting to rot."),
    chimney(/flashing|chimney|leak repair/i, "Leak around the chimney that two repairs haven't fixed."),
    on(/pipe boot/i, "Small stain on the bathroom ceiling right under a plumbing vent. Suspects the rubber boot has cracked."),
    on(SHINGLE, "HOA sent a notice about curling shingles. Needs an approved color from their list."),
    on(FLAT, "Flat roof over the back porch ponds water for days after a rain. Wants it torn off and redone with proper slope."),
    on(REROOF, "Solar is going on in March and the installer says the roof needs replacing first."),
    on(/ridge vent|attic fan|shingle/i, "Attic is hot and the shingles are blistering. Asked about ventilation."),
    on(ATTIC_VENT, "Upstairs runs ten degrees hotter than downstairs all summer. An energy audit recommended more attic ventilation."),
    on(/skylight/i, "Skylight in the hall bath fogs up and drips in heavy rain. Wants it replaced, not resealed."),
    on(/tile/i, "A dozen cracked tiles after the tree crew dropped a limb. Underlayment is original from the 90s."),
    on(/roof inspection/i, "Buying the house and wants an independent roof inspection before the option period ends."),
    on(/certification/i, "Lender wants a roof certification letter before closing on the 28th."),
    on(/storm damage report|insurance claim/i, "Hail came through Tuesday night. Wants the roof documented before calling the insurance company."),
    on(/roof maintenance|roof tune-?up/i, "Roof is ten years old and has never been looked at. Wants a tune-up before the rainy season."),
    on(/gutter cleaning/i, "Two-story with big oaks. Gutters are packed and one downspout pours over the front steps."),
    on(/downspout/i, "Downspout by the garage dumps right at the foundation and that corner of the slab stays wet."),
    on(/re-hang|reseal/i, "Gutter over the back patio has pulled loose and leaks at two seams."),
    on(/siding repair/i, "Woodpeckers opened three holes in the siding on the chimney chase, and one board is rotted at the bottom."),
    on(/fiber cement|siding installation/i, "Original hardboard siding is swelling at every butt joint. Wants fiber cement, new trim and a color change."),
    on(FASCIA, "Soffit panels are sagging at two corners and wasps are getting into the attic. Fascia paint is peeling to bare wood."),
  ],
  leadTags: [on(/roof|storm|leak/i, "Insurance claim"), on(/roof replacement|flat roof|storm|leak/i, "Storm damage"), on(/roof replacement|flat roof|siding|gutter installation|skylight/i, "HOA approval")],
  urgentAsk: (_cold, job) =>
    /leak|storm|tarp|flashing/i.test(job)
      ? "Text works. We found a wet spot on the bedroom ceiling after the storm last night. Can someone come look before it rains again?"
      : undefined,
  dispatchNotes: [
    on(ON_ROOF, "Steep 10/12 pitch on the front. Bring harnesses and roof jacks."),
    any("Two-story with a walk-out. Ladder access is best from the back deck."),
    on(CLAIM, "Adjuster is meeting us on site at 10. Bring the hail gauge and chalk."),
    on(ON_ROOF, "Customer wants drone photos before anyone walks the roof."),
    on(/roof replacement|replace my roof|flat roof|fiber cement/i, "Dumpster goes on the driveway. Lay plywood first, the concrete is new."),
    any("Dog is inside. The side gate will be unlocked for backyard access."),
    on(/roof replacement|replace my roof|flat roof|fiber cement/i, "Material drop is scheduled for 7:30. Keep the driveway clear."),
    on(ROOF_REPAIR, "Leak is over the kitchen. Customer has photos of the ceiling stain to show you."),
    any("HOA limits work hours to 8 to 5. No Saturday work in this neighborhood."),
    any("Power lines run close to the east eave. Stay clear with the ladder."),
  ],
  findings: [
    on(SHINGLE, "Measured 28 squares with a 6/12 pitch; one layer of 3-tab over felt"),
    on(/shingle|leak repair|storm damage repair/i, "Soft decking near the rear valley; plan on replacing about two sheets"),
    on(/shingle|storm/i, "Hail bruising on the north and west slopes; nine hits in the test square"),
    chimney(/flashing|chimney|leak repair|shingle/i, "Chimney flashing is lifted and there is no cricket behind it"),
    on(/ridge vent|attic fan|shingle/i, "Only two box vents for 1,900 sq ft of attic, so ventilation is short of code"),
    on(/pipe boot|leak repair|shingle|roof maintenance|roof inspection/i, "Pipe boots are cracked on all three plumbing vents"),
    on(SHINGLE, "Granule loss is heavy on the south slope; the fiberglass mat is showing"),
    on(/shingle|leak repair/i, "Drip edge is missing along the rakes"),
    on(/gutter|fascia/i, "Gutters are pulling away at the front entry; fascia is soft for about 12 ft"),
    chimney(/leak repair|shingle|flashing/i, "Valley is woven, with exposed nails along the lower 6 ft"),
    on(SHINGLE, "Two layers of shingle on the back addition; tear-off will add a dump load"),
    on(/skylight/i, "Skylight curb flashing has failed and the glass is fogged"),
    on(GUTTERS, "Measured 164 ft of gutter and six downspouts; two discharge at the foundation"),
    on(FLAT, "Flat section has no taper to the scupper; water is ponding 1 in. deep in the middle"),
    on(/tile/i, "Tile is in good shape but the underlayment is brittle and torn at the eaves"),
    on(/metal/i, "Roof deck is 1 × 6 plank with gaps; it needs sheathing before standing seam can go down"),
    on(/fiber cement|siding installation/i, "Siding is swollen at the butt joints on the south and west walls; the housewrap behind it is torn in places"),
    on(/siding repair/i, "Three boards on the chimney chase are holed and one is rotted at the bottom edge; the sheathing behind them is dry"),
    on(FASCIA, "Fascia is rotted behind the gutter for about 16 ft and the soffit vents are painted shut"),
    on(TARP, "A limb went through the decking on the rear slope; the opening is about 3 ft across"),
    on(/storm damage report|insurance claim/i, "Chalked 11 hail hits in the north test square and creased shingles along the west rake"),
    on(ON_ROOF, "Attic is dry today; daylight is visible at one pipe penetration"),
    any("Took 42 photos and a drone pass for the estimate"),
    any("Customer wants the work scheduled around a trip later this month"),
  ],
  visitSummaries: [
    any("Walked the property with the homeowner, took measurements and documented everything with photos."),
    on(ON_ROOF, "Walked the roof and the attic, took measurements and documented everything with photos."),
    on(ON_ROOF, "Inspected every slope while the homeowner followed along on the drone feed."),
    on(CLAIM, "Met the adjuster on site and agreed on the damaged slopes and the decking allowance."),
    on(ROOF_REPAIR, "Found the leak source at the flashing and checked the rest of the roof for remaining life."),
    on(GUTTERS, "Measured the gutter runs, checked the fascia and marked where the downspouts should move."),
    on(/siding|fascia|soffit/i, "Measured every wall, checked the sheathing at the worst spots and went through color and trim options."),
  ],
  nextSteps: [
    any("Send the estimate with photos of everything we found"),
    any("Send the estimate today; the customer is meeting another contractor tomorrow"),
    on(SHINGLE, "Send a full replacement estimate with a decking allowance and two shingle options"),
    on(/metal roof|tile roof|flat roof|tpo/i, "Send a full replacement estimate with a decking allowance and the underlayment upgrade as an option"),
    on(ROOF_REPAIR, "Send a repair estimate and a replacement price for comparison"),
    on(CLAIM, "Submit our scope to the insurance adjuster and send the customer a copy"),
    on(/metal/i, "Price architectural shingle and standing-seam metal side by side"),
  ],
  maintenance: {
    titles: ["Roof maintenance inspection", "Gutter cleaning and roof check", "Annual roof tune-up"],
    checklist: [
      any("Walk every slope and check for lifted or missing shingles"),
      any("Inspect flashing, pipe boots and sealant"),
      any("Clear gutters, downspouts and valleys"),
      on(/inspection|tune-?up/i, "Check the attic for moisture and daylight"),
      any("Photograph anything that needs repair"),
      any("Review photos with the customer"),
    ],
    outcomes: [
      on(/inspection|tune-?up/i, {
        summary: "Maintenance inspection complete. The roof is in good condition for its age.",
        findings: [
          "Resealed three exposed nail heads along the ridge",
          "Attic is dry with no daylight at the penetrations",
          "Flashing and pipe boots are tight",
        ],
        next: "No action needed. Next inspection in 12 months",
      }),
      on(/inspection|tune-?up/i, {
        summary: "Inspection complete. One repair is recommended before the rainy season.",
        findings: [
          "One pipe boot is cracked on the rear slope",
          "Shingles on the west slope show early granule loss",
          "Valleys are clear",
        ],
        next: "Quote a pipe boot and flashing repair",
      }),
      on(/tune-?up/i, {
        summary: "Tune-up complete. The roof has a few good years left.",
        findings: [
          "Replaced a cracked pipe boot and sealed two lifted shingles",
          "Granule loss is moderate on the south slope",
          "Ridge vent is clear",
        ],
        next: "Plan for a replacement in three to four years",
      }),
      on(/gutter/i, {
        summary: "Cleared the gutters and checked the roof. No active leaks.",
        findings: [
          "Cleared roughly 40 ft of gutter and both rear downspouts",
          "Two hangers were loose at the front corner; refastened",
          "The roof looks sound from the eaves",
        ],
        next: "No action needed. Clean again once the leaves are down",
      }),
      on(/gutter/i, {
        summary: "Gutters are clear. One downspout needs rerouting.",
        findings: [
          "Front gutters were packed solid over the entry",
          "The downspout by the garage discharges at the foundation",
          "Fascia is sound along every run",
        ],
        next: "Quote a downspout extension for the garage corner",
      }),
    ],
    offer: "annual roof inspection",
  },
  followUps: [
    any("Final walkthrough"),
    on(/roof replacement|replace my roof|flat roof|fiber cement/i, "Warranty registration visit"),
    on(ON_ROOF, "Post-storm check"),
    any("Punch-list touch-ups"),
    on(CLAIM, "Insurance supplement review"),
  ],
  // Written in the order a job goes: on a long job, the day's update is picked by how far along the work is.
  jobUpdates: [
    on(STEEP, "Tear-off is done on the front and both sides. Decking looks solid except two sheets by the valley."),
    on(FLAT, "Old membrane is off and the tapered insulation is down. TPO goes on and gets welded tomorrow."),
    on(/tile/i, "Old tile is stacked for reuse and the new underlayment is down. Battens go on in the morning."),
    on(SHINGLE, "Underlayment and drip edge are on. Shingles start at 7 tomorrow."),
    on(REROOF, "Roof is dried in ahead of tonight's rain. Tarps are on the landscaping."),
    on(SHINGLE, "Back slope is finished and the ridge vent is cut in. Front slope after lunch."),
    on(/metal/i, "Panels are on the back slope and the ridge cap is cut. Front slope and the valley trim are next."),
    on(FLAT, "Seams are welded and probed, and the new scupper is flashed in. Flood test held for an hour."),
    on(REROOF, "Magnet sweep done twice around the house and the driveway. The dumpster is booked for pickup."),
    chimney(/flashing|chimney|leak repair/i, "New flashing and a cricket are in at the chimney. Water-tested for 15 minutes with no leaks."),
    chimney(ROOF_REPAIR, "Damaged shingles are replaced and sealed. Checked the attic under the repair and it's dry."),
    on(/pipe boot/i, "Replaced the cracked boot with a silicone one and resealed the shingles around it. Attic is dry underneath."),
    on(TARP, "Tarp is on and battened down over the damaged slope. It will hold until the repair is scheduled."),
    on(/roof inspection|certification|storm damage report|insurance claim/i, "Walked every slope, chalked what we found and photographed each spot. The report goes out to the customer today."),
    on(/roof maintenance|roof tune-?up/i, "Resealed the exposed nail heads and both pipe boots, cleared the valleys and replaced four lifted shingles."),
    on(NEW_GUTTERS, "Old gutters are down and the fascia is repaired and primed. New runs go up tomorrow."),
    on(/gutter installation|seamless|re-hang/i, "Gutters and downspouts are hung and pitched. Ran a hose test on every run."),
    on(/gutter cleaning/i, "Gutters and downspouts are cleared and flushed. Tightened six loose hangers while we were up there."),
    on(/downspout/i, "New downspout is in and piped 8 ft away from the foundation. Ran the hose to check the flow."),
    on(/re-hang|reseal/i, "Re-hung the loose run on hidden hangers and resealed every seam and end cap. No drips on the hose test."),
    on(/skylight/i, "New skylight is set and flashed. Interior trim goes back on in the morning."),
    on(/ridge vent/i, "Ridge is cut and the new vent is capped. Cleared the soffit vents so the attic can actually draw."),
    on(/attic fan/i, "Fan is flashed in on the south slope with the thermostat set to 100°F. It kicked on within a minute of sun."),
    on(/siding repair/i, "Rotted boards are out and the new ones are primed on all six sides. Caulked and ready for paint."),
    on(/fiber cement|siding installation/i, "Old siding is off the south and west walls and the new housewrap is taped. Siding starts going up tomorrow."),
    on(FASCIA, "Rotted fascia is replaced and wrapped, and the new vented soffit is up along the front."),
    any("Site is cleaned up for the night and the ladders are down."),
    any("On schedule. Sent the customer photos of today's progress."),
  ],
  jobIssues: [
    on(STEEP, "Found rotted decking under the old skylight: six sheets instead of the two we allowed for."),
    on(SHINGLE, "A second layer of shingle on the back addition wasn't visible from the ground. Extra dump fee and half a day."),
    on(/gutter installation|seamless|re-hang/i, "Fascia behind the gutter is rotted along the front. It has to be replaced before the new gutter goes up."),
    any("Afternoon storm stopped work at 2. Everything is watertight and we're back on site tomorrow."),
    chimney(ROOF_REPAIR, "Damage runs further under the shingles than it looked. Opened up another 4 ft and found wet decking."),
    on(SIDING, "Sheathing behind the old siding is rotted at the chimney chase. Replacing two sheets before the new siding goes on."),
  ],
  holdReasons: [
    on(/shingle|storm|replace my roof/i, {
      note: "Waiting on the insurance supplement for the extra decking before we continue.",
      sms: "we're waiting on your insurance company to approve the extra decking",
    }),
    on(/roof replacement|replace my roof|fiber cement/i, {
      note: "HOA architectural review has not approved the color yet. Next meeting is Tuesday.",
      sms: "the HOA still needs to approve the color at Tuesday's meeting",
    }),
    on(/roof replacement|replace my roof|fiber cement/i, {
      note: "The color the customer picked is on a two-week backorder from the distributor.",
      sms: "the color you picked is on a short backorder",
    }),
    any({
      note: "Rain in the forecast through Thursday. Job is paused until we have two dry days.",
      sms: "we're waiting for two dry days in a row before we open anything up",
    }),
    any({
      note: "Material delivery slipped a week at the supplier. Job is paused until it lands.",
      sms: "the material delivery slipped by about a week",
    }),
  ],
  photos: {
    before: [
      any("Front elevation"),
      on(/storm|shingle/i, "Hail damage, north slope"),
      chimney(/flashing|chimney|leak repair/i, "Lifted chimney flashing"),
      on(/shingle|leak repair/i, "Soft decking at the valley"),
      on(/gutter installation|seamless|re-hang/i, "Old gutters pulling away"),
      on(/gutter cleaning/i, "Packed gutters, front run"),
      on(/pipe boot/i, "Cracked pipe boot"),
      on(TARP, "Damaged slope before the tarp"),
      on(/fiber cement|siding installation/i, "Swollen siding at the butt joints"),
      on(/siding repair/i, "Damaged boards on the chimney chase"),
      on(FASCIA, "Rotted fascia at the corner"),
      on(/skylight/i, "Fogged skylight from inside"),
      on(ON_ROOF, "Existing roof, drone view"),
      any("Existing conditions"),
    ],
    progress: [
      on(STEEP, "Tear-off, front slope"),
      on(FLAT, "Old membrane off"),
      on(REROOF, "New decking installed"),
      on(STEEP, "Underlayment and drip edge"),
      on(SHINGLE, "Shingles going on"),
      on(/shingle|ridge vent/i, "Ridge vent cut in"),
      on(/metal/i, "Panels going on"),
      on(FLAT, "Seams welded"),
      chimney(ROOF_REPAIR, "Damaged area opened up"),
      on(/gutter installation|seamless|fascia/i, "Fascia repaired and primed"),
      on(/fiber cement|siding installation/i, "Housewrap taped"),
      on(/siding repair/i, "New boards primed"),
      any("Landscaping protected"),
      any("Materials staged"),
    ],
    after: [
      on(STEEP, "Finished front elevation"),
      chimney(/flashing|chimney|leak repair/i, "New chimney flashing"),
      on(STEEP, "Ridge detail"),
      on(/gutter installation|seamless|downspout/i, "New gutters and downspouts"),
      on(/gutter cleaning/i, "Clean gutters, front run"),
      on(/repair/i, "Finished repair"),
      on(TARP, "Tarp secured"),
      on(/fiber cement|siding installation/i, "Finished siding, front elevation"),
      on(/skylight/i, "New skylight, flashed and trimmed"),
      on(/roof replacement|replace my roof|leak repair|flashing|storm damage repair/i, "Clean yard after the magnet sweep"),
      on(REROOF, "Finished roof, drone view"),
      any("Finished work"),
      any("Site cleaned up"),
    ],
  },
  vendors: ["ABC Supply Co.", "Beacon Building Products", "SRS Distribution", "Home Depot Pro", "Gulfeagle Supply"],
  subs: [on(/gutter|roof replacement|flat roof/i, "Gutter"), on(/roof replacement|flat roof|siding installation/i, "Tear-Off Crew"), on(/flashing|metal|tile roof|roof replacement|skylight/i, "Sheet Metal")],
  tools: ["Roofing nailers", "Fall-protection harness kit", "Magnetic sweeper", "40 ft extension ladder"],
  estimateQA: [
    on(REROOF, {
      q: "does that price include replacing any rotted decking you find?",
      a: "It includes up to two sheets. Anything beyond that is $95 a sheet, and we send you photos before we replace it.",
    }),
    on(REROOF, {
      q: "what warranty comes with the new roof?",
      a: "A limited lifetime warranty from the manufacturer, with the first 10 years non-prorated, plus our own 5-year workmanship warranty.",
    }),
    on(SHINGLE, {
      q: "how long will the whole job take?",
      a: "Two days for a roof your size, weather permitting. Tear-off and dry-in on day one, the new roof and cleanup on day two.",
    }),
    on(CLAIM, {
      q: "will you work directly with my insurance company?",
      a: "Yes. We send our scope straight to your adjuster and handle any supplement. You only owe your deductible.",
    }),
    on(/roof|repair|flashing|skylight|siding/i, {
      q: "do you clean up the nails and debris when you're done?",
      a: "Every day. We tarp the landscaping, run a magnetic sweeper around the house and driveway, and haul everything away.",
    }),
    on(GUTTERS, {
      q: "are the gutters one piece, or will there be seams?",
      a: "One piece per run. We form them on site from a coil, so the only seams are at the corners, and those are sealed and riveted.",
    }),
    on(/fiber cement|siding installation/i, {
      q: "does that include painting the new siding?",
      a: "The fiber cement comes factory-finished in the color you pick, with a 15-year finish warranty. The trim gets two coats on site.",
    }),
    any({
      q: "is the price final, or can it change once you're up there?",
      a: "It's final for the scope on the estimate. If we uncover something hidden, we send photos and a price before touching it.",
    }),
    any({
      q: "how soon could you start?",
      a: "We're scheduling about two weeks out right now. Once you approve, the office calls you with the first open dry day.",
    }),
  ],
  holdQA: {
    q: "Is the house OK to sit like this if it rains?",
    a: "Yes, everything we opened is dried in and watertight. We'll come by and check it after any heavy rain.",
  },
  progress: [
    on(REROOF, {
      update: "tear-off is done and the roof is dried in. The new roof starts going on first thing tomorrow",
      ask: "could the crew move the dumpster a few feet so we can get the car out?",
    }),
    on(SHINGLE, {
      update: "the back slope is finished and the ridge vent is in. Front slope and cleanup tomorrow",
      ask: "can you leave a bundle of the leftover shingles in the garage for us?",
    }),
    on(SIDING, {
      update: "the old siding is off two walls and the new housewrap is on. Siding starts going up tomorrow",
      ask: "can you save the old house numbers by the front door? We want to put them back up.",
    }),
    any({
      update: "today's work is finished and everything is watertight. We wrap up tomorrow morning",
      ask: "can someone check the gutter by the garage while the ladders are up?",
    }),
  ],
  warranty: [
    on(GUTTERS, { thing: "the new gutter on the back", symptom: "overflowing at the corner when it rains hard" }),
    on(SIDING, { thing: "one of the new siding boards", symptom: "pulling away at the corner" }),
    on(ON_ROOF, { thing: "the roof work you did", symptom: "showing a small stain on the ceiling again after last night's rain" }),
    any({ thing: "the work you did for us", symptom: "coming loose in one spot" }),
  ],
  option: [on(SHINGLE, "the upgraded ridge vent"), any("the gutter guards")],
  referralNoun: [on(GUTTERS, "our new gutters"), on(SIDING, "our siding"), on(FASCIA, "our fascia and soffit"), any("our roof")],
  fallback: {
    categories: [
      category("roofing-fallback-replacement", "Roof replacement", "Full tear-off and replacement in shingle, metal or tile.", [
        jobType("roofing-fallback-shingle", "Asphalt shingle roof replacement", 20, 9500, 24000),
        jobType("roofing-fallback-metal", "Metal roof installation", 36, 22000, 48000),
        jobType("roofing-fallback-tile", "Tile roof replacement", 40, 24000, 52000),
      ]),
      category("roofing-fallback-repair", "Roof repair", "Leaks, flashing and storm damage.", [
        jobType("roofing-fallback-leak", "Roof leak repair", 3, 450, 1800),
        jobType("roofing-fallback-flashing", "Flashing and chimney repair", 4, 600, 2200),
        jobType("roofing-fallback-storm", "Storm damage repair", 6, 900, 4500),
      ]),
      category("roofing-fallback-gutters", "Gutters & exteriors", "Seamless gutters, fascia and soffit.", [
        jobType("roofing-fallback-gutter-install", "Seamless gutter installation", 6, 1400, 3800),
        jobType("roofing-fallback-fascia", "Fascia and soffit repair", 5, 800, 2600),
      ]),
      category("roofing-fallback-maintenance", "Inspections & maintenance", "Inspections and tune-ups that extend the life of a roof.", [
        jobType("roofing-fallback-inspection", "Roof inspection and report", 1.5, 150, 350),
        jobType("roofing-fallback-tune-up", "Roof tune-up", 2, 250, 550),
      ]),
    ],
    workflow: [
      stage("roofing-fallback-stage-inspection", "Inspection & measure", "Document the roof and confirm the scope.", [
        "Measure every slope and count penetrations",
        "Photograph damage and existing conditions",
        "Confirm material and color with the customer",
      ]),
      stage("roofing-fallback-stage-permit", "Permit & materials", "Get the permit and the materials on site.", [
        "Pull the roofing permit",
        "Schedule the material drop and dumpster",
      ]),
      stage("roofing-fallback-stage-tear-off", "Tear-off & decking", "Strip the roof and repair what is underneath.", [
        "Protect landscaping and set up tarps",
        "Tear off existing roofing to the deck",
        "Replace damaged decking and photograph it",
      ]),
      stage("roofing-fallback-stage-install", "Dry-in & install", "Make it watertight, then lay the new roof.", [
        "Install drip edge, underlayment and flashing",
        "Install shingles, ridge cap and ventilation",
      ]),
      stage("roofing-fallback-stage-closeout", "Cleanup & walkthrough", "Leave the property clean and hand over the warranty.", [
        "Run the magnetic sweeper around the property",
        "Walk the roof with the customer and register the warranty",
        "Collect final payment",
      ]),
    ],
  },
};

/* ── Renovation ────────────────────────────────────────────────────────── */

const BATH = /bath|shower|tub|powder|vanity/i;
const FULL_BATH = /full bathroom|bathroom remodel|remodel my bathroom|primary bath|hall bath/i;
/** Bathrooms that get a tiled shower: pan, waterproofing, tile and glass. */
const SHOWER = /full bathroom|bathroom remodel|remodel my bathroom|primary bath|hall bath|tub-to-shower|shower|basement bathroom/i;
const VANITY = /full bathroom|bathroom remodel|remodel my bathroom|primary bath|hall bath|vanity|powder|basement bathroom/i;
const KITCHEN = /kitchen\b|cabinet|counter|backsplash/i;
const FULL_KITCHEN = /full kitchen|kitchen remodel|remodel my kitchen/i;
const NEW_CABINETS = /full kitchen|kitchen remodel|remodel my kitchen|kitchen refresh|island|wet bar|kitchenette/i;
const COUNTERTOPS = /counter|full kitchen|kitchen remodel|remodel my kitchen|island|wet bar/i;
const TILE = /full bathroom|bathroom remodel|remodel my bathroom|primary bath|hall bath|tub-to-shower|basement bathroom|powder|backsplash|tile floor/i;
/** Rooms taken down to the studs and rebuilt. */
const GUT = /full bathroom|bathroom remodel|remodel my bathroom|primary bath|hall bath|tub-to-shower|powder room|full kitchen|kitchen remodel|remodel my kitchen/i;
/** Jobs with framing, rough-ins, inspections and a permit. */
const BUILD = /remodel|tub-to-shower|basement finish|finish my basement|basement bathroom|bump-out|sunroom|four-season|garage conversion/i;
const NEW_FLOOR = /vinyl plank|hardwood flooring|tile floor|flooring installation|new flooring/i;
const REFINISH = /refinish|sanding/i;
const BUILT_INS = /built-in|shelving|closet|mudroom/i;
const TRIM = /molding|baseboard|trim|door replacement/i;

/** What a remodeler notes about a home, tagged with the line of work that cares (matched against what the company sells). */
/** Bathroom work, as against a basement bathroom (which is the basement's). */
const BATH_WORK = /bath|shower|tub|vanity|powder|accessib/i;

/**
 * The room a remodeler notes: one the company works on (`sells`, against its category names — a bathroom studio
 * notes the bathrooms, never the kitchen), and the one the customer's work is in.
 */
const RENOVATION_HOMES: Setup[] = [
  { value: "primary bath 9 × 12 ft", sells: /bath/i, fits: BATH_WORK, unless: /basement|powder/i },
  { value: "hall bath 5 × 8 ft, original tile", sells: /bath/i, fits: BATH_WORK, unless: /basement|powder/i, built: [1955, 2000] },
  { value: "primary bath with a garden tub", sells: /bath/i, fits: /tub|full bathroom|remodel my bathroom|accessib/i, unless: /basement|powder/i, built: [1985, 2012] },
  { value: "two baths, both original", sells: /bath/i, fits: BATH_WORK, unless: /basement|powder/i, built: [1955, 2000] },
  { value: "guest bath 6 × 9 ft", sells: /bath/i, fits: BATH_WORK, unless: /basement|powder/i },
  { value: "powder room off the entry", sells: /bath/i, fits: /powder/i, unless: /basement/i },
  { value: "primary bath and closet share a wall", sells: /bath/i, fits: /full bathroom|remodel my bathroom|closet/i, unless: /basement|powder/i },
  { value: "galley kitchen, 11 × 13 ft", sells: /kitchen/i, fits: /kitchen|counter|backsplash|cabinet|island/i },
  { value: "kitchen opens to the family room", sells: /kitchen/i, fits: /kitchen|counter|backsplash|cabinet|island/i },
  { value: "oak floors under the carpet", sells: /floor/i, fits: /floor|plank|hardwood|refinish|sanding/i, built: [1940, 1990] },
  { value: "unfinished basement with 8 ft walls", sells: /basement/i, fits: /basement|egress|wet bar|kitchenette/i, climates: ["cold", "mild"] },
  { value: "builder-grade trim throughout", sells: /carpentry/i, fits: /molding|baseboard|trim|door|built-in|shelving|closet|mudroom/i, built: [1985, 2022] },
  { value: "screened porch off the back", sells: /addition/i, fits: /sunroom|four-season|bump-out|porch/i },
];

const renovation: TradeProfile = {
  ownerTitle: "Owner & Principal Designer",
  techTitles: [
    "Project Manager",
    "Lead Carpenter",
    "Tile Setter",
    "Finish Carpenter",
    "Remodel Technician",
    "Site Supervisor",
    "Drywall & Paint Specialist",
    "Carpenter's Apprentice",
  ],
  salesTitles: ["Design Consultant", "Senior Design Consultant", "Project Estimator"],
  visitNoun: "Design consultation",
  visitMinutes: 90,
  crew: [2, 3],
  costMix: { labor: 0.34, materials: 0.38, subcontractors: 0.22, other: 0.06 },
  subShare: 0.35,
  margin: [0.3, 0.42],
  permitted: BUILD,
  signature: /full bathroom|tub-to-shower|full kitchen|cabinet refacing|basement finish|hardwood flooring|built-in|bump-out|sunroom|garage conversion/i,
  supplies: "Materials and finishes",
  seasonality: {
    hot: [0.9, 0.95, 1.06, 1.1, 1.08, 0.98, 0.92, 0.96, 1.08, 1.12, 1.02, 0.86],
    cold: [0.78, 0.86, 1.02, 1.12, 1.16, 1.1, 1.02, 1.04, 1.12, 1.1, 0.94, 0.76],
    mild: [0.84, 0.9, 1.04, 1.12, 1.14, 1.06, 0.98, 1.0, 1.1, 1.12, 0.98, 0.8],
  },
  property: (draws, home) => describeHome(draws, home, RENOVATION_HOMES),
  commercial: [
    on(/bath/i, "tenant improvement with two restrooms"),
    on(/kitchen|floor|carpentry/i, "lobby and break room refresh"),
    on(/bath/i, "four-unit building, baths between tenants"),
  ],
  leadNotes: [
    on(/tub-to-shower|full bathroom|remodel my bathroom/i, "Wants to convert the tub in the primary bath to a walk-in shower with a bench."),
    on(FULL_BATH, "Hall bath is original to the house. Full gut: tile, vanity, tub and lighting."),
    on(/counter|backsplash|refacing|kitchen remodel|remodel my kitchen/i, "Saw our work at a neighbor's. Kitchen refresh with new counters, backsplash and painted cabinets."),
    on(/accessib|tub-to-shower/i, "Aging in place: curbless shower, grab bars and a wider door for her mother."),
    on(FULL_BATH, "Budget is around $30K for the primary bath. Has a Pinterest board and tile samples picked."),
    on(/full bathroom|remodel my bathroom|tub-to-shower/i, "A leak behind the shower wall ruined the subfloor. Insurance is covering part of it."),
    on(/full kitchen|remodel my kitchen|kitchen island/i, "Wants to take out the wall between the kitchen and the dining room. Needs to know if it's load-bearing."),
    on(/full bathroom|remodel my bathroom|vanity/i, "Buying the house next month and wants both bathrooms done before moving in."),
    on(/basement finish|finish my basement/i, "Basement finish: bedroom, bath and a rec room. Has plans from an architect."),
    on(GUT, "Interviewing three contractors. Timeline matters more than price, with a baby due in May."),
    on(FULL_BATH, "Wants a freestanding tub and heated floors. Asked if the joists can take a cast-iron tub."),
    on(/vanity|refresh/i, "Rental unit between tenants. Needs a durable, quick bath refresh in under two weeks."),
    on(/vanity/i, "Bathroom layout is fine but everything in it is dated. New vanity, top, faucets, mirror and lights."),
    on(/powder/i, "Powder room off the entry still has the 90s pedestal sink and wallpaper. Wants it redone before the holidays."),
    on(/island|full kitchen|remodel my kitchen/i, "Cabinets are in good shape but the layout doesn't work. Wants an island and the range moved to the back wall."),
    on(/countertop replacement/i, "Laminate counters are peeling at the seams. Wants quartz and an undermount sink, keeping the cabinets."),
    on(/backsplash/i, "New counters went in last year and the wall behind them is still painted drywall. Wants tile up to the cabinets."),
    on(/vinyl plank|hardwood flooring|new flooring/i, "Carpet is coming out of the whole first floor. Wants hardwood to match the entry, or a good LVP."),
    on(/tile floor/i, "Wants the kitchen and mudroom floors tiled. The vinyl is curling and the dog has scratched it up."),
    on(REFINISH, "Oak floors under the carpet are in decent shape. Wants them sanded and finished in a matte natural tone."),
    on(/paint/i, "Just closed on the house. Wants every room painted before the furniture arrives on the 18th."),
    on(/cabinet/i, "Likes the cabinet boxes but hates the doors. Asked about refacing versus replacing."),
    on(/egress/i, "Wants to use the basement room as a legal bedroom. Needs an egress window where the small hopper window is now."),
    on(/wet bar|kitchenette/i, "Finished basement has a rough-in for a sink. Wants a wet bar with a beverage fridge and floating shelves."),
    on(/basement bathroom/i, "Basement has a plumbing rough-in under a floor cap. Wants a three-quarter bath for the guest room down there."),
    on(/built-in|shelving/i, "Wants built-in bookcases on both sides of the fireplace, with cabinet bases and a painted finish."),
    on(/molding|baseboard|trim/i, "Builder-grade trim throughout. Wants taller baseboards, cased openings and crown in the main rooms."),
    on(/door replacement/i, "Hollow-core doors throughout the upstairs. Wants solid-core doors with new hardware, nine openings."),
    on(/closet|mudroom/i, "Garage entry is a pile of shoes and backpacks. Wants a mudroom bench with cubbies and hooks."),
    on(/bump-out/i, "Dining room is too tight for the family. Wants to bump the back wall out about six feet."),
    on(/sunroom|four-season/i, "Screened porch only gets used four months a year. Wants it rebuilt as a four-season room with real windows and heat."),
    on(/garage conversion/i, "Wants to turn the two-car garage into an in-law suite with a bathroom and kitchenette."),
  ],
  leadTags: [on(/remodel|conversion|refresh|kitchen|refacing|basement|bump-out|sunroom|garage conversion/i, "Design selections pending"), on(/bump-out|sunroom|four-season|garage conversion|egress/i, "HOA approval"), on(/bath|shower|powder|vanity|accessibility/i, "Aging in place")],
  urgentAsk: () =>
    "Text is great. We're finally ready to start on the house and would love to get going in the next couple of months. When could someone come take a look?",
  dispatchNotes: [
    on(BATH, "Bring the tile sample boards and the vanity catalog."),
    any("Both customers work from home. Run floor protection from the front door to the work area."),
    on(BUILD, "Dumpster permit is taped to the front window. Keep the sidewalk clear."),
    any("Park on the street. The driveway is shared with the neighbor."),
    any("Use the side door off the driveway. Lockbox code is 2580."),
    on(/bath|shower|powder|vanity|kitchen|wet bar/i, "Water shut-off for that room is behind the access panel in the hall closet."),
    any("The cat stays in the back bedroom. Keep that door closed."),
    on(BUILD, "Quiet hours until 9 for the baby's nap. Demo starts after."),
    any("Homeowner wants a daily text with photos by 5 pm."),
    on(TILE, "Tile delivery is 600 lb. Bring the stair dolly."),
  ],
  findings: [
    on(/full bathroom|remodel my bathroom|tub-to-shower|vanity|accessib/i, "Bathroom measures 9 ft × 12 ft with an 8 ft ceiling and a window on the tub wall"),
    on(VANITY, "Subfloor is soft near the toilet flange, likely from an old wax ring leak"),
    on(SHOWER, "Existing tile is set over a mud bed; plan on a full demo to the studs"),
    on(/full bathroom|remodel my bathroom|tub-to-shower|powder/i, "Vent fan ducts into the attic instead of outside"),
    on(/full kitchen|remodel my kitchen|kitchen island|bump-out/i, "Wall between the kitchen and dining room is load-bearing and needs an engineered header"),
    on(SHOWER, "Shower valve is on an exterior wall with no insulation behind it"),
    on(FULL_BATH, "One 15-amp circuit serves the whole bathroom; a heated floor needs a dedicated circuit"),
    on(/tub-to-shower|full bathroom|remodel my bathroom|accessib/i, "Drain is 1-1/2 in.; a curbless shower with a linear drain needs 2 in."),
    on(/full bathroom|remodel my bathroom|vanity/i, "Vanity wall has room for a 60 in. double vanity if the door swing is flipped"),
    on(/refacing|counter|backsplash/i, "Cabinets are solid maple and in good shape for refinishing"),
    on(/full kitchen|remodel my kitchen|counter|island/i, "Kitchen is 11 ft × 14 ft; the sink can stay put, which keeps plumbing costs down"),
    on(/full kitchen|remodel my kitchen|island/i, "Only two countertop circuits; code needs more for the planned appliance layout"),
    on(/countertop replacement/i, "Cabinets are level within 1/8 in. and sturdy enough for stone; 46 sq ft of top with one seam at the sink"),
    on(/backsplash/i, "Backsplash area is 32 sq ft with four outlets; the wall is flat enough for large-format tile"),
    on(/basement finish|finish my basement|egress/i, "Basement ceiling height is 7 ft 4 in. after ductwork; egress window is needed for the bedroom"),
    on(/egress/i, "Foundation wall is poured concrete, 8 in. thick; the spot for the window well is clear of utilities"),
    on(/wet bar|kitchenette|basement bathroom/i, "Plumbing rough-in is capped under the slab about 3 ft from the planned wall; the ejector pit is already in"),
    on(NEW_FLOOR, "Subfloor is 3/4 in. plywood in good condition; two squeaky areas to screw down first"),
    on(REFINISH, "Oak strip floor has enough wear layer for a full sand; pet stains by the back door will need new boards"),
    on(BUILT_INS, "Wall is 11 ft 4 in. wide and out of plumb by 1/2 in., so the unit gets scribed to fit"),
    on(TRIM, "Counted 412 linear ft of baseboard and nine door openings; walls are wavy at the stair, so the trim will need scribing"),
    on(/bump-out|sunroom|four-season/i, "Rear setback leaves 14 ft to work with; the footing and roofline make a 6 ft extension straightforward"),
    on(/garage conversion/i, "Garage slab sits 4 in. below the house floor with no vapor barrier; the overhead door opening needs a footing and framing"),
    on(/paint/i, "Walls are in good shape; two ceilings have old water stains that need stain-blocking primer"),
    on(BUILD, "Ceiling drywall shows an old water stain from the floor above"),
    any("Floor is out of level by 3/4 in. across the room"),
    any("Customer wants to live in the house during the work"),
    any("Photographed every wall and took laser measurements for the drawings"),
  ],
  visitSummaries: [
    any("Measured the space, photographed existing conditions and went through the customer's inspiration photos."),
    on(/bath|kitchen|wet bar|powder|vanity/i, "Walked the space with both homeowners and agreed on a layout that keeps the plumbing where it is."),
    any("Reviewed finish levels and where to spend versus save. They are leaning toward the mid-range selections."),
    on(BUILD, "Checked framing, plumbing and electrical so the estimate has no surprises."),
    on(/floor|refinish|sanding/i, "Measured every room, checked the subfloor and left three samples for them to live with for a few days."),
    on(/built-in|shelving|closet|mudroom|molding|baseboard|trim|door/i, "Measured the walls and openings, sketched the design on site and agreed on the profile and finish."),
  ],
  nextSteps: [
    on(BUILD, "Send the estimate with two finish allowances and a 3D layout"),
    any("Schedule a showroom visit to finalize selections"),
    on(/full kitchen|remodel my kitchen|kitchen island|bump-out|garage conversion/i, "Get the structural engineer's letter before pricing the wall removal"),
    on(FULL_BATH, "Send a phased estimate so they can do the hall bath first"),
    any("Send the estimate by Friday; they are deciding between us and one other contractor"),
    any("Send the estimate with material samples and the lead time for each"),
  ],
  followUps: [any("Punch-list walkthrough"), any("Final walkthrough"), any("Warranty touch-ups"), any("30-day check-in")],
  // Written in the order a job goes: on a long job, the day's update is picked by how far along the work is.
  jobUpdates: [
    on(GUT, "Demo is done to the studs. Subfloor by the plumbing wall was rotted, so we replaced a 4 × 4 section."),
    on(/bump-out|sunroom|four-season/i, "Foundation is poured and stripped. Framing lumber is on site and the floor system is next."),
    on(/bump-out|sunroom|four-season/i, "Walls are framed and sheathed and the roof is dried in. Windows arrive Thursday."),
    on(/basement finish|finish my basement|basement bathroom|garage conversion/i, "Framing passed inspection. Electrician starts the rough-in tomorrow."),
    on(BUILD, "Rough plumbing and electrical passed inspection this morning. Insulation and board go up tomorrow."),
    on(BUILD, "Drywall is hung and the first coat of mud is on. Sanding and primer by the end of the week."),
    on(SHOWER, "Shower pan is flood-testing overnight. Tile starts in the morning if it holds."),
    on(SHOWER, "Tile is set in the shower and on the floor. Grout tomorrow, then the glass can be measured."),
    on(VANITY, "Vanity and top are in. Plumber is back Thursday for trim-out."),
    on(SHOWER, "Paint is done and the fixtures are hung. Glass install is booked for Monday."),
    on(/accessib/i, "Blocking is in and the grab bars are anchored. Comfort-height toilet is set and the door now swings out."),
    on(NEW_CABINETS, "Cabinets are set and leveled. The fabricator templates the countertops on Wednesday."),
    on(FULL_KITCHEN, "Countertops are in and the backsplash is half set. Appliances are delivered Friday."),
    on(/countertop replacement/i, "New quartz is set, seamed and siliconed. Sink and faucet are reconnected and the old tops are hauled away."),
    on(/refacing/i, "New doors and drawer fronts are hung on the lower run. Uppers and the end panels are next."),
    on(/backsplash/i, "Tile is set and grouted up to the cabinets, with every outlet cut in clean. Sealer is on and the counters are wiped down."),
    on(/basement finish|finish my basement|garage conversion|bump-out|sunroom|four-season/i, "Flooring is down and the doors and trim are hung. Painters are in for the final coat."),
    on(/egress/i, "Wall is cut and the lintel is in. Window is set and foamed; the well and drain go in next."),
    on(/wet bar|kitchenette/i, "Base cabinets and the bar sink are in. Drain is tied into the rough-in and tested."),
    on(/vinyl plank|hardwood flooring|flooring installation|new flooring/i, "Old flooring is out and the subfloor is prepped. About 60% of the new floor is down."),
    on(/tile floor/i, "Backer board is down and the layout is snapped. The first third of the tile is set from the center line out."),
    on(REFINISH, "Three passes with the sander are done and the stain sample is approved. First coat of finish goes down tonight."),
    on(BUILT_INS, "Cabinet bases are scribed to the wall and anchored. Uppers and face frames go on next."),
    on(/molding|baseboard|trim/i, "Baseboard and casing are up in the main rooms. Crown is cut and coped for the living room."),
    on(/door replacement/i, "All nine doors are hung and swinging true. New hardware is on and the old doors are loaded for haul-away."),
    on(/paint/i, "Prep and prime are done throughout. First finish coat is on in the bedrooms."),
    any("Site is swept and the dust barrier is back up for the night."),
    any("On schedule. Sent the customer photos of today's progress."),
  ],
  jobIssues: [
    on(GUT, "Found mold on the studs behind the old wall tile. Treating it and replacing two studs added a day."),
    on(/counter|vanity|full kitchen|remodel my kitchen|island|wet bar|full bathroom|remodel my bathroom/i, "The top arrived with a chipped corner. Fabricator is remaking it, five business days."),
    on(/full bathroom|remodel my bathroom|tub-to-shower|basement bathroom/i, "Floor joists were notched by a previous plumber. Sistered three joists before we go any further."),
    on(TILE, "Tile came from two dye lots. Returning eight boxes; the swap arrives Friday."),
    on(/vinyl plank|hardwood flooring|new flooring|basement finish/i, "Moisture reading in the slab is too high for the adhesive. Running dehumidifiers for 48 hours."),
    on(REFINISH, "Pet stains go deeper than the wear layer. Replacing eleven boards before the final sand."),
    on(/built-in|shelving|closet|mudroom|molding|baseboard|trim|door/i, "Wall is further out of plumb than it measured. Rebuilt the face frame on site to hide the taper."),
    on(BUILD, "Found unpermitted wiring inside the wall. Electrician has to correct it before the inspection."),
    any("Customer changed a selection after it was ordered. Sent a change order and the new lead time."),
  ],
  holdReasons: [
    on(SHOWER, {
      note: "Custom shower glass is two weeks out from the fabricator. Everything else is complete.",
      sms: "the custom shower glass is still two weeks out at the fabricator",
    }),
    on(TILE, {
      note: "Customer is choosing a replacement tile after the first selection was discontinued.",
      sms: "we're holding until you pick the replacement tile",
    }),
    on(COUNTERTOPS, {
      note: "Countertop fabricator pushed the install by ten days. Cabinets are in and protected.",
      sms: "the countertop fabricator pushed the install by ten days",
    }),
    on(BUILD, {
      note: "Waiting on the city for the rough-in inspection. The earliest slot is next Tuesday.",
      sms: "the city's earliest slot for the rough-in inspection is next Tuesday",
    }),
    any({
      note: "A long-lead item is delayed at the supplier. Job is paused until it ships.",
      sms: "one of the long-lead items is delayed at the supplier",
    }),
    any({
      note: "Customer asked to pause the work until they are back from a trip.",
      sms: "we're holding until you're back in town",
    }),
  ],
  photos: {
    before: [
      on(/full bathroom|remodel my bathroom|vanity|powder/i, "Existing vanity wall"),
      on(/full bathroom|remodel my bathroom|tub-to-shower/i, "Old tub and surround"),
      on(/full bathroom|remodel my bathroom|powder|tile floor/i, "Original floor tile"),
      on(KITCHEN, "Existing cabinets and counters"),
      on(/basement/i, "Unfinished basement"),
      on(/floor/i, "Existing flooring"),
      on(/built-in|shelving|closet|mudroom|molding|baseboard|trim|door/i, "Wall before the build"),
      on(/bump-out|sunroom|four-season/i, "Back of the house before the build"),
      on(/garage conversion/i, "Garage before the conversion"),
      any("Existing layout"),
      any("Room before we started"),
    ],
    progress: [
      // In the order the work happens: a job in progress shows the stages it has reached.
      on(GUT, "Demo to the studs"),
      on(/basement finish|finish my basement|basement bathroom|bump-out|sunroom|four-season|garage conversion/i, "Framing complete"),
      on(/full bathroom|remodel my bathroom|tub-to-shower|full kitchen|remodel my kitchen|basement bathroom|wet bar/i, "Rough plumbing"),
      on(BUILD, "Drywall hung and taped"),
      on(SHOWER, "Shower pan flood test"),
      on(/full bathroom|remodel my bathroom|tub-to-shower|basement bathroom|tile floor/i, "Backer board and waterproofing"),
      on(SHOWER, "Tile set, shower walls"),
      on(VANITY, "Vanity installed"),
      on(NEW_CABINETS, "Cabinets set and leveled"),
      on(/counter/i, "Template on the cabinets"),
      on(/backsplash|tile floor/i, "Layout lines snapped"),
      on(NEW_FLOOR, "Subfloor prepped"),
      on(REFINISH, "Floor sanded to bare wood"),
      on(BUILT_INS, "Cabinet boxes set and scribed"),
      on(TRIM, "Trim cut and coped"),
      on(/egress/i, "Opening cut in the foundation wall"),
      any("Dust barrier and floor protection"),
      any("Materials staged"),
    ],
    after: [
      on(SHOWER, "Finished shower"),
      on(VANITY, "Vanity and mirrors"),
      on(/full bathroom|remodel my bathroom|powder|tile floor|basement bathroom/i, "Floor tile and baseboard"),
      on(KITCHEN, "Finished kitchen, wide shot"),
      on(/counter|backsplash|full kitchen|remodel my kitchen/i, "Countertops and backsplash"),
      on(/floor/i, "Finished floor, wide shot"),
      on(BUILT_INS, "Finished built-in"),
      on(TRIM, "Finished trim detail"),
      on(/egress/i, "Egress window and well"),
      on(/wet bar|kitchenette/i, "Finished wet bar"),
      on(/basement finish|finish my basement/i, "Finished rec room"),
      on(/accessib/i, "Grab bars and comfort-height toilet"),
      on(/remodel|basement finish|finish my basement|basement bathroom|vanity|sunroom|four-season|garage conversion|bump-out/i, "Lighting and fixtures"),
      any("Finished room"),
      any("Final clean"),
    ],
  },
  vendors: ["Floor & Decor", "The Tile Shop", "Ferguson Showroom", "Home Depot Pro", "Daltile", "Sherwin-Williams"],
  subs: [on(/bath|powder|tub-to-shower|vanity|kitchen|wet bar/i, "Plumbing"), on(/bath|powder|kitchen|island|basement|bump-out|sunroom|garage conversion/i, "Electric"), on(/bath|tub-to-shower|shower|powder|vanity/i, "Glass & Mirror"), on(/kitchen|countertop|island|wet bar|vanity|bath/i, "Stone Fabrication"), on(/bath|powder|kitchen|basement|bump-out|sunroom|garage conversion/i, "Drywall")],
  tools: ["Wet tile saw", "Rotary laser level", "Dust extractor", "Track saw"],
  estimateQA: [
    on(TILE, {
      q: "is the tile itself included, or just the labor to install it?",
      a: "Both. The estimate carries a $9 per sq ft tile allowance. If you pick something under that, the difference comes off the final invoice.",
    }),
    on(GUT, {
      q: "how long will we be without the room?",
      a: "About three weeks from demo to final clean. Long-lead pieces come last, but the room is usable before then.",
    }),
    on(/counter|backsplash|floor|vanity|door|molding|built-in|closet|mudroom|refacing/i, {
      q: "how long will the work take once you start?",
      a: "Three to four working days on site. We order everything first, so the crew doesn't start until every piece is in our shop.",
    }),
    on(BUILD, {
      q: "do you handle the permit, or do we?",
      a: "We pull the permit and meet the inspector for every inspection. It's included in the price.",
    }),
    on(/full bathroom|remodel my bathroom|vanity|powder/i, {
      q: "can we supply our own vanity?",
      a: "Absolutely. I'll take the vanity line off and leave the install labor, which saves you about $1,400.",
    }),
    on(/full kitchen|remodel my kitchen|counter|refacing|island/i, {
      q: "can we keep using the kitchen while you work?",
      a: "For most of it. We set up a temporary sink and counter in the dining room, and the range is only disconnected for about a week.",
    }),
    on(BUILD, {
      q: "what happens if you open a wall and find a problem?",
      a: "We stop, show you photos and give you a written price before doing anything extra. The estimate also carries a small allowance for exactly that.",
    }),
    any({
      q: "is the price fixed, or is it an estimate that can move?",
      a: "It's a fixed price for the scope and selections listed. It only changes if you change a selection or add work, and then only with a signed change order.",
    }),
    any({
      q: "when could you start?",
      a: "Our next opening is about three weeks out, which lines up with the lead time on your materials.",
    }),
  ],
  holdQA: {
    q: "Can we use the room in the meantime?",
    a: "Yes, everything that's installed is finished and sealed, so normal use is fine. We'll protect it again when we come back.",
  },
  progress: [
    on(SHOWER, {
      update: "tile is set and grout goes in tomorrow. The vanity delivery is confirmed for Thursday",
      ask: "can we raise the shower niche about four inches before you grout?",
    }),
    on(GUT, {
      update: "rough plumbing and electrical passed inspection, so the walls close up tomorrow",
      ask: "is it too late to add one more outlet on that wall?",
    }),
    on(NEW_CABINETS, {
      update: "cabinets are set and the countertop template is done. Tops go in next Wednesday",
      ask: "can we add a pull-out trash cabinet next to the sink?",
    }),
    on(NEW_FLOOR, {
      update: "the old flooring is out and about half of the new floor is down. We finish the main room tomorrow",
      ask: "can you run the planks the long way down the hallway?",
    }),
    on(BUILT_INS, {
      update: "the cabinet bases are in and scribed to the wall. Shelves and face frames go on tomorrow",
      ask: "could one shelf be adjustable for the taller books?",
    }),
    on(/basement finish|finish my basement|bump-out|sunroom|four-season|garage conversion/i, {
      update: "framing passed inspection today. Electrical and plumbing rough-in start tomorrow",
      ask: "can we add two more outlets on the long wall before the drywall goes up?",
    }),
    any({
      update: "today's work is wrapped up and the site is clean. We're right on schedule",
      ask: "could you send a few more photos? We're out of town until Friday.",
    }),
  ],
  warranty: [
    on(SHOWER, { thing: "the shower door", symptom: "not closing all the way" }),
    on(/full kitchen|remodel my kitchen|refacing|island|wet bar/i, { thing: "one of the new cabinet doors", symptom: "rubbing against the frame" }),
    on(/floor/i, { thing: "one of the new floor boards", symptom: "lifting at the edge by the back door" }),
    on(/bath|kitchen|counter|backsplash|powder|vanity/i, { thing: "the caulk line you finished last month", symptom: "pulling away in one corner" }),
    any({ thing: "one of the pieces you installed", symptom: "coming loose at one end" }),
  ],
  option: [
    on(/full bathroom|remodel my bathroom|tub-to-shower/i, "the heated floor"),
    on(/vanity|powder/i, "the matching mirror and lights"),
    on(/accessib/i, "the curbless entry"),
    on(KITCHEN, "the under-cabinet lighting"),
    on(NEW_FLOOR, "the new baseboard"),
    on(/basement finish|finish my basement|bump-out|sunroom|four-season|garage conversion|built-in|shelving|door replacement/i, "the upgraded trim package"),
    any("the upgraded finish package"),
  ],
  referralNoun: [on(BATH, "our bathroom"), on(KITCHEN, "our kitchen"), on(/floor/i, "our floors"), on(/basement/i, "our basement"), any("our remodel")],
  fallback: {
    categories: [
      category("renovation-fallback-bath", "Bathroom remodeling", "Full remodels, shower conversions and quick refreshes.", [
        jobType("renovation-fallback-primary-bath", "Primary bathroom remodel", 120, 24000, 52000),
        jobType("renovation-fallback-hall-bath", "Hall bathroom remodel", 80, 14000, 28000),
        jobType("renovation-fallback-tub-to-shower", "Tub-to-shower conversion", 40, 8500, 16500),
        jobType("renovation-fallback-powder-room", "Powder room refresh", 24, 4500, 9500),
      ]),
      category("renovation-fallback-kitchen", "Kitchen remodeling", "Full kitchens, refreshes and cabinet work.", [
        jobType("renovation-fallback-kitchen-full", "Full kitchen remodel", 200, 42000, 95000),
        jobType("renovation-fallback-kitchen-refresh", "Kitchen refresh", 48, 12000, 26000),
        jobType("renovation-fallback-cabinets", "Cabinet refacing", 40, 9000, 18000),
      ]),
      category("renovation-fallback-interior", "Interior projects", "Flooring, paint and finished basements.", [
        jobType("renovation-fallback-flooring", "Flooring installation", 24, 4500, 14000),
        jobType("renovation-fallback-painting", "Interior painting", 30, 3200, 9500),
        jobType("renovation-fallback-basement", "Basement finishing", 240, 38000, 85000),
      ]),
    ],
    workflow: [
      stage("renovation-fallback-stage-design", "Design & selections", "Lock the layout and finishes before anything is ordered.", [
        "Confirm the layout and finish selections",
        "Order long-lead items",
        "Pull permits",
      ]),
      stage("renovation-fallback-stage-demo", "Demo & prep", "Protect the home and strip the room.", [
        "Protect floors and set up dust control",
        "Demo and haul away debris",
        "Inspect framing and subfloor",
      ]),
      stage("renovation-fallback-stage-rough-in", "Rough-in", "Plumbing and electrical inside the walls.", [
        "Complete rough plumbing",
        "Complete rough electrical",
        "Pass rough inspections",
      ]),
      stage("renovation-fallback-stage-finishes", "Surfaces & finishes", "Surfaces, cabinetry and paint.", [
        "Hang, tape and finish drywall",
        "Install tile, flooring and cabinetry",
        "Install tops and trim",
        "Prime and paint",
      ]),
      stage("renovation-fallback-stage-punch", "Fixtures & punch list", "Final details and handover.", [
        "Set fixtures and accessories",
        "Complete the punch list",
        "Final clean and walkthrough",
      ]),
    ],
  },
};

/* ── Electrical ────────────────────────────────────────────────────────── */

/** The main panel is replaced (a subpanel is a different, smaller job). */
const PANEL = /panel upgrade|panel replacement|service upgrade|electrical panel|200.?amp|400.?amp/i;
/** Work the utility has to disconnect and reconnect for. */
const SERVICE_WORK = /panel upgrade|panel replacement|service upgrade|electrical panel|200.?amp|400.?amp|service mast|meter/i;
const EV = /\bev\b|charger/i;
const NEW_CIRCUIT = /\bev\b|charger|circuit|hot tub|spa|sub-?panel/i;
const LIGHTING = /light|fan|dimmer|recessed/i;
const INDOOR_LIGHTING = /recessed|lighting project|ceiling fan|fixture|under-cabinet/i;
/** Jobs that need a permit and an inspection. */
const PERMITTED = /panel|service|rewire|wiring|charger|\bev\b|generator|circuit/i;
/** Installed equipment, as opposed to a maintenance visit or a service call on it. */
const electricalInstall = except(/maintenance|inspection|troubleshooting/i);

/** Work that brings a service up to 200 amps: it never goes to a house that has 200 amps already. */
const SERVICE_UPGRADE = /200-?amp panel|panel (upgrade|replacement)|upgrade my electrical panel|upgrade to 200 amps|100 amps|federal pacific|zinsco/i;

/** A house's service, panel and wiring, and the work each rules out. */
const ELECTRICAL_HOMES: Setup[] = [
  { value: "100-amp panel, original breakers", fits: /panel|charger|\bev\b|load|sub-?panel|hot tub|100 amps/i, unless: /400-?amp|knob|aluminum|federal pacific/i, built: [1950, 1985] },
  { value: "Federal Pacific panel", fits: /panel (upgrade|replacement)|upgrade my electrical panel|federal pacific/i, unless: /400-?amp|knob|aluminum|100 amps/i, built: [1955, 1985] },
  { value: "150-amp panel with no spare slots", fits: /sub-?panel|charger|\bev\b|circuit|generator/i, unless: /400-?amp|knob|aluminum|100 amps|federal pacific/i, built: [1970, 2005] },
  { value: "200-amp service, panel in the garage", fits: /generator|transfer switch|interlock|400-?amp|surge|smart/i, unless: new RegExp(`${SERVICE_UPGRADE.source}|knob|aluminum`, "i"), built: [1975, 2022] },
  { value: "200-amp service with a sub-panel in the shop", fits: /generator|400-?amp|charger/i, unless: new RegExp(`${SERVICE_UPGRADE.source}|sub-?panel|knob|aluminum`, "i"), built: [1975, 2022] },
  { value: "overhead service, 100-amp meter base", fits: /mast|meter socket|service upgrade|200-?amp panel/i, unless: /underground|400-?amp|knob|aluminum/i, built: [1945, 1985] },
  { value: "underground service, meter on the garage wall", fits: /landscape|outdoor/i, unless: /mast|knob|aluminum|federal pacific/i, built: [1972, 2022] },
  { value: "aluminum branch wiring", fits: /aluminum/i, unless: /knob|400-?amp/i, built: [1965, 1973], onlyWhenFits: true },
  { value: "knob-and-tube on the second floor", fits: /knob|rewire/i, unless: /aluminum|400-?amp/i, built: [1915, 1940], onlyWhenFits: true },
];

const electrical: TradeProfile = {
  ownerTitle: "Owner & Master Electrician",
  techTitles: ["Master Electrician", "Journeyman Electrician", "Service Electrician", "Journeyman Electrician", "Apprentice Electrician"],
  salesTitles: ["Electrical Estimator", "Project Estimator"],
  visitNoun: "On-site estimate",
  visitMinutes: 60,
  crew: [1, 2],
  costMix: { labor: 0.52, materials: 0.4, subcontractors: 0, other: 0.08 },
  subShare: 0,
  margin: [0.38, 0.52],
  permitted: /panel upgrade|panel replacement|sub-?panel|service upgrade|service mast|meter socket|rewire|remediation|charger|ev outlet|standby generator$|transfer switch|interlock|dedicated circuit/i,
  signature: /panel upgrade|service upgrade|standby generator$|charger installation|rewire|recessed lighting/i,
  supplies: "Devices and materials",
  seasonality: {
    hot: [0.95, 0.95, 0.99, 1.02, 1.04, 1.06, 1.06, 1.05, 1.02, 1.0, 0.96, 0.9],
    cold: [0.92, 0.92, 0.98, 1.03, 1.06, 1.07, 1.05, 1.04, 1.03, 1.02, 0.98, 0.9],
    mild: [0.94, 0.94, 0.98, 1.02, 1.05, 1.06, 1.04, 1.04, 1.02, 1.0, 0.98, 0.93],
  },
  property: (draws, home) => describeHome(draws, home, ELECTRICAL_HOMES),
  commercial: [any("three-phase 400-amp service"), any("120/208 V panel, LED retrofit planned"), any("two tenant panels on one meter bank")],
  leadNotes: [
    on(/charger|install an ev/i, "Bought an EV and needs a 240 V charger in the garage. Panel is 100 amps and full."),
    on(/240-volt|ev outlet/i, "The charger came with the car and plugs into a 14-50 outlet. Needs one on the garage wall next to the panel."),
    on(/load management/i, "Panel is at capacity and a service upgrade isn't in the budget. Asked about a charger that shares the load."),
    on(PANEL, "Lights dim when the AC kicks on. Home inspector flagged a Federal Pacific panel."),
    on(/hot tub|spa|dedicated circuit|add circuits/i, "Adding a hot tub on the back patio. Needs a 50-amp GFCI circuit about 60 ft from the panel."),
    on(/aluminum/i, "Insurance company requires the aluminum wiring to be remediated before renewal."),
    on(/knob|rewire/i, "Bought a 1920s house with knob-and-tube still live upstairs. The insurer gave them 90 days to replace it."),
    electricalInstall(/standby/i, "Wants a whole-home generator after losing power for three days last winter."),
    on(/dedicated circuit|add circuits|under-cabinet|recessed|lighting project/i, "Kitchen remodel: six new circuits, under-cabinet lighting and can lights."),
    on(/troubleshoot|panel replacement|afci/i, "Breaker for the bedrooms trips a few times a week. House was built in the 70s."),
    on(/sub-?panel/i, "Detached garage is becoming a workshop. Needs a 60-amp sub-panel and outlets."),
    on(/recessed|lighting project/i, "Wants recessed lighting in the living room and smart dimmers throughout."),
    on(/troubleshoot/i, "Outlets on the patio and in two bathrooms are dead, and nothing in the panel looks tripped."),
    on(/gfci|afci/i, "Home inspection listed missing GFCI protection in the kitchen, baths, garage and outside. Wants it done before closing."),
    on(/panel upgrade|electrical panel|200.?amp/i, "Solar installer says the main panel needs an upgrade to 200 amps first."),
    on(/400.?amp/i, "Adding a pool, a second AC and two EV chargers. The utility says the 200-amp service won't carry it."),
    on(/mast|meter socket/i, "A limb pulled the service mast down and bent the meter socket. The utility won't reconnect until both are replaced and inspected."),
    on(/dedicated circuit|add circuits/i, "New owners of a small office. Needs dedicated circuits for a server closet and the copier."),
    on(/outlet|switch installation|add circuits/i, "Needs four more outlets in the home office and a switch moved out from behind the door."),
    on(/surge/i, "Lost a TV and the fridge control board in the last storm. Wants whole-home surge protection."),
    on(/fan/i, "Three bedrooms have no ceiling boxes. Wants fans installed with wall controls, no pull chains."),
    on(/under-cabinet/i, "Kitchen counters are dark under the uppers. Wants hardwired LED strips on a dimmer, no visible cords."),
    on(/landscape|outdoor/i, "New patio and pergola. Wants path lights, uplights on the oaks and a transformer on a timer."),
    on(/smoke|detector/i, "Selling the house. Inspector wants hardwired, interconnected smoke and CO detectors on every level."),
    on(/smart switch|dimmer/i, "Wants smart switches in every room that work from their phone. Several boxes have no neutral wire."),
    on(/inlet|interlock/i, "Runs extension cords from a portable generator through a window during outages. Wants a proper inlet and interlock."),
    on(/transfer switch/i, "Bought a 9 kW portable generator. Wants a transfer switch for the furnace, fridge, well pump and a few lights."),
    on(/generator maintenance/i, "Standby generator threw a service code during its weekly test. It hasn't been serviced in two years."),
    on(/safety inspection/i, "Buying a 1960s house. Wants the panel and wiring checked before the option period ends."),
  ],
  leadTags: [on(/panel|service|meter socket|standby generator/i, "Utility coordination"), on(/panel|knob-and-tube|aluminum wiring/i, "Insurance requirement"), on(/charger|ev outlet/i, "EV charger")],
  urgentAsk: (_cold, job) =>
    /troubleshooting/i.test(job) ? "Text is fine. Half the kitchen outlets went dead and the breaker won't reset. Is that something you can look at today or tomorrow?" : undefined,
  dispatchNotes: [
    any("Panel is in the garage behind the shelving. Customer will clear it before you arrive."),
    on(/panel|rewire|service|standby|transfer switch|interlock/i, "Power will be off for about four hours. Customer works from home, so confirm the window."),
    on(SERVICE_WORK, "Utility disconnect is booked for 8:30. Be on site when they arrive."),
    any("Attic access is in the primary closet. It's blown-in insulation, bring a mask."),
    on(/panel|circuit|charger|sub-?panel|hot tub|spa/i, "Bring the load calculation worksheet. Customer wants to add more load next year too."),
    on(/charger/i, "The wall charger is already on site, boxed in the garage."),
    on(/panel upgrade|panel replacement|service|rewire/i, "Customer has a medical device that needs power. Run it off the truck inverter during the shutdown."),
    on(SERVICE_WORK, "Meter is on the neighbor's side of the fence. The neighbor knows we're coming."),
    on(/panel|rewire|service|sub-?panel/i, "The inspector for this area wants to see torque marks on the panel lugs."),
    any("Gate code 1947. Dog is friendly but will try to follow you into the garage."),
  ],
  findings: [
    on(/panel upgrade|panel replacement|electrical panel|200.?amp|charger|\bev\b|load management/i, "100-amp Zinsco panel with double-tapped breakers and no room to add circuits"),
    on(/panel upgrade|electrical panel|200.?amp|mast|meter/i, "Service drop is overhead; the meter base has to be replaced for a 200-amp upgrade"),
    on(/troubleshoot|gfci|rewire|safety inspection/i, "No GFCI protection in the kitchen, baths or exterior outlets"),
    on(/aluminum/i, "Aluminum branch wiring on the bedroom circuits, with overheated connections at two receptacles"),
    on(EV, "Garage is 42 ft from the panel; the charger run goes through the attic"),
    on(/panel upgrade|electrical panel|charger|\bev\b|dedicated circuit|hot tub|spa|standby|load management/i, "Load calculation shows 87 amps of demand on a 100-amp service"),
    on(/panel upgrade|panel replacement|service|rewire/i, "Grounding electrode is a single rod and the bond at the water line is missing"),
    on(/dedicated circuit|add circuits|rewire|under-cabinet/i, "Kitchen counter outlets share one 15-amp circuit with the dining room"),
    on(/knob/i, "Knob-and-tube is still live on the second-floor lighting circuit"),
    on(/sub-?panel/i, "Existing feed to the shop is undersized for a 60-amp sub-panel"),
    on(/troubleshoot|rewire|recessed|safety inspection/i, "Three open junction boxes in the attic with exposed splices"),
    on(/recessed|ceiling fan|lighting project/i, "Attic above the room is open, so the new fixtures can be wired from above without opening the ceiling"),
    on(/under-cabinet/i, "Uppers have a 1-1/2 in. light rail; the switch leg can be fished up from the backsplash outlet"),
    on(/landscape/i, "Front beds need 14 fixtures on two runs; the transformer can mount by the hose bib, next to an existing GFCI outlet"),
    electricalInstall(/standby/i, "Gas meter and the best generator location are on the same side of the house, about 12 ft apart"),
    on(/inlet|interlock|transfer switch/i, "Panel has room for a 30-amp backfed breaker; the inlet can sit on the outside wall right behind it"),
    on(/hot tub|spa/i, "Run to the patio is 62 ft; the disconnect has to sit at least 5 ft from the water"),
    on(/surge/i, "Panel has two open spaces side by side, enough for a surge protective device"),
    on(/smoke|detector/i, "Six battery-only detectors, all past their date; attic access makes the interconnect wiring straightforward"),
    on(/dimmer|smart/i, "Nine of the fourteen switch boxes have no neutral, so those locations need no-neutral dimmers"),
    any("Panel directory is blank; circuits will need to be traced and labeled"),
    electricalInstall(PERMITTED, "Took photos of the panel, meter and service entrance for the permit"),
    any("Customer wants the work done before house guests arrive next month"),
  ],
  visitSummaries: [
    any("Looked over the existing wiring, measured the runs and went through the options with the customer on site."),
    on(/panel|service|charger|\bev\b|circuit|generator|rewire|wiring/i, "Inspected the panel and service, ran a load calculation and mapped the route for the new work."),
    on(/light|recessed|outlet|rewire|wiring|dimmer|smoke|fan/i, "Walked every room with the customer and marked device locations on the plan."),
    on(/troubleshoot|repair/i, "Traced the problem circuit and checked the panel with the thermal camera."),
    on(/panel upgrade|electrical panel|service upgrade|standby|charger|\bev\b/i, "Checked service capacity for the new load and photographed the meter and panel for the utility."),
  ],
  nextSteps: [
    any("Send the estimate today; the customer wants the work scheduled this month"),
    any("Send the estimate with the optional items listed separately"),
    on(/panel upgrade|electrical panel|200.?amp/i, "Send the estimate for a 200-amp panel upgrade and submit the utility work order"),
    on(/\bev\b|charger|hot tub|spa/i, "Quote the new circuit and a load-management device as an alternative to a panel upgrade"),
    on(/recessed|lighting project|dimmer|under-cabinet|fan/i, "Send a room-by-room estimate with the dimmer options"),
  ],
  maintenance: {
    titles: ["Electrical safety inspection", "Panel inspection and tightening", "Smoke and CO detector check"],
    checklist: [
      on(/safety|panel/i, "Check the panel with the thermal camera"),
      on(/safety|panel/i, "Torque lugs and breaker connections"),
      on(/safety/i, "Test GFCI and AFCI devices"),
      on(/safety|smoke|detector/i, "Test smoke and CO detectors"),
      on(/smoke|detector/i, "Check the manufacture date on every detector"),
      on(/safety|panel/i, "Inspect grounding and bonding"),
      any("Review findings with the customer"),
    ],
    outcomes: [
      on(/safety|panel/i, {
        summary: "Inspection complete. No hazards found.",
        findings: [
          "All lugs torqued to spec with no hot spots on the thermal scan",
          "Grounding and bonding are intact at the panel and the water line",
          "Every GFCI and AFCI device tripped on test",
        ],
        next: "No action needed. Next inspection in 12 months",
      }),
      on(/safety|panel/i, {
        summary: "Inspection complete. One breaker should be replaced soon.",
        findings: [
          "One breaker shows heat discoloration at the stab",
          "Two GFCI outlets failed to trip and were replaced on the spot",
          "Panel directory was out of date and has been relabeled",
        ],
        next: "Replace the discolored breaker on the next visit",
      }),
      on(/smoke|detector/i, {
        summary: "Tested every detector in the house. Three need replacing.",
        findings: [
          "Three smoke detectors are past their 10-year date",
          "The CO detector on the bedroom level tested fine",
          "Fresh batteries are in the rest",
        ],
        next: "Quote replacing the expired detectors with hardwired units",
      }),
      on(/smoke|detector/i, {
        summary: "Detector check complete. Every unit sounded and they are all interconnected.",
        findings: [
          "All eight detectors sounded together on test",
          "Manufacture dates are 2021, so they have years left",
          "Vacuumed the sensing chambers",
        ],
        next: "No action needed. Test again in 12 months",
      }),
    ],
    offer: "electrical safety inspection",
  },
  followUps: [
    electricalInstall(PERMITTED, "Final inspection with the city"),
    on(SERVICE_WORK, "Utility reconnect follow-up"),
    any("Post-install check"),
    any("Warranty callback"),
  ],
  // Written in the order a job goes: on a long job, the day's update is picked by how far along the work is.
  jobUpdates: [
    on(PANEL, "Old panel is out and the new one is mounted. Circuits are labeled as we land them."),
    on(/400.?amp/i, "New 400-amp meter base and both panels are mounted. Feeders are pulled and the utility cutover is booked."),
    on(/charger|\bev\b|dedicated circuit|sub-?panel|hot tub|spa/i, "Conduit is run through the attic and down the garage wall. Pulling wire after lunch."),
    on(/rewire|knob/i, "The old knob-and-tube is cut dead in the attic and new home runs are pulled to the upstairs boxes."),
    on(/rewire|knob/i, "Bedrooms and the hallway are rewired and tested. Kitchen and baths are next."),
    on(/aluminum/i, "Every device in the bedrooms is pigtailed with AlumiConn connectors and torqued. Living areas are next."),
    electricalInstall(/standby/i, "Generator is set on the pad and the transfer switch is mounted. Gas connection is tomorrow."),
    on(/rewire|recessed|sub-?panel/i, "Rough-in passed inspection. Devices and trim go in tomorrow."),
    on(/rewire|knob/i, "Every room is on new grounded circuits. Patching the access holes and labeling the panel."),
    on(/aluminum/i, "The last receptacles and switches are remediated and every connection is logged for the insurer's letter."),
    electricalInstall(/standby/i, "Gas is connected and the generator carried the whole house for 30 minutes on a simulated outage. Weekly self-test is set."),
    on(SERVICE_WORK, "Utility reconnected the service at 2:15. Everything is energized and tested."),
    on(/mast|meter socket/i, "New mast and meter socket are up and strapped. Inspector signed off and the utility reconnected by 3."),
    on(NEW_CIRCUIT, "New circuit is energized and tested at full load. Walking the customer through the panel now."),
    on(/240-volt|ev outlet/i, "14-50 outlet is in on its own 50-amp breaker. Tested it under load with the customer's charger."),
    on(/recessed|lighting project/i, "All the new fixtures are in and on dimmers. Patching two access holes in the ceiling."),
    on(/ceiling fan|fixture/i, "Fan-rated boxes are in and both fans are hung and balanced. Wall controls are set up."),
    on(/under-cabinet/i, "LED strips are in under all the uppers on one dimmer. No visible wire anywhere."),
    on(/landscape/i, "Transformer is mounted and both wire runs are trenched in. Aiming the fixtures after dark tonight."),
    on(/inlet|interlock/i, "Inlet box is mounted outside and the interlock is on the panel. Ran the customer's generator under load for 20 minutes."),
    on(/transfer switch/i, "Transfer switch is mounted next to the panel and ten circuits are moved over. Tested each one on generator power."),
    on(/outlet or switch|switch installation|outlet installation/i, "All four new outlets are in and tested. Moved the switch to the latch side of the door and patched the old box."),
    on(/smoke|detector/i, "All eight detectors are hardwired and interconnected. Set one off and every unit in the house sounded."),
    on(/surge/i, "Surge protector is in on its own two-pole breaker with the leads kept short. Status lights are green."),
    on(/gfci|afci/i, "GFCI protection is in at the kitchen, baths, garage and exterior. Bedroom circuits are on AFCI breakers now."),
    on(/smart switch|dimmer/i, "Fourteen smart dimmers are in and paired to the hub. Set up the scenes with the customer."),
    on(/troubleshoot|repair/i, "Found a burned splice in an attic junction box. Repaired it and tested every outlet on the circuit."),
    on(/generator maintenance/i, "Changed the oil, filter and plugs, load-tested the battery and ran a full transfer test. The service code is cleared."),
    on(/safety inspection/i, "Scanned the panel with the thermal camera, torqued the lugs and tested every GFCI and AFCI. The report is in the customer's inbox."),
    any("Power is back on for the night and the work area is cleaned up."),
    any("On schedule. Sent the customer photos of today's progress."),
  ],
  jobIssues: [
    on(/panel upgrade|panel replacement|electrical panel|service|rewire/i, "Found the grounding electrode conductor cut inside the wall. Ran a new one to the rod."),
    on(/panel upgrade|service upgrade|electrical panel|200.?amp/i, "Meter base is corroded and the utility won't reconnect to it. Replacing it added three hours."),
    on(/charger|\bev\b|dedicated circuit|recessed|sub-?panel|hot tub|spa|smoke/i, "Attic run is blocked by ductwork. Rerouting through the crawlspace adds about 30 ft of wire."),
    on(/troubleshoot|outlet or switch|switch installation|gfci|under-cabinet/i, "Existing wiring to the kitchen is ungrounded two-wire. Customer needs to decide on a rewire."),
    electricalInstall(PERMITTED, "Inspector asked for one correction before sign-off. Fixed on the spot; re-inspection is tomorrow."),
    any("A breaker we need is out of stock locally. Picking it up from the supply house across town in the morning."),
  ],
  holdReasons: [
    on(SERVICE_WORK, {
      note: "Waiting on the utility for a disconnect date. They are quoting seven to ten business days.",
      sms: "we're waiting on the utility to give us a disconnect date",
    }),
    electricalInstall(/standby/i, {
      note: "Generator is on a three-week lead time from the manufacturer.",
      sms: "the generator is on a three-week lead time from the manufacturer",
    }),
    electricalInstall(PERMITTED, {
      note: "Permit is in plan review with the city. Expected back Friday.",
      sms: "the permit is still in plan review with the city",
    }),
    any({
      note: "A special-order part is two weeks out from the supplier. Job is paused until it arrives.",
      sms: "a special-order part is about two weeks out from our supplier",
    }),
    any({
      note: "Customer asked to pause the work until they are back from a trip.",
      sms: "we're holding until you're back in town",
    }),
  ],
  photos: {
    before: [
      on(/panel|rewire/i, "Existing panel, cover off"),
      on(PANEL, "Double-tapped breakers"),
      on(SERVICE_WORK, "Overhead service drop"),
      on(/troubleshoot|repair|rewire/i, "Scorched receptacle"),
      on(/troubleshoot|rewire|recessed/i, "Open junction box in the attic"),
      on(/aluminum/i, "Overheated aluminum connection"),
      on(/charger|\bev\b/i, "Garage wall for the charger"),
      on(/recessed|fan|fixture|under-cabinet/i, "Room before, existing fixture"),
      on(/landscape/i, "Front beds before"),
      on(/smoke|detector/i, "Old battery detectors"),
      electricalInstall(/panel|circuit|charger|\bev\b|generator|surge|afci/i, "Panel directory before"),
      any("Existing conditions"),
    ],
    progress: [
      on(PANEL, "Old panel removed"),
      on(PANEL, "New panel mounted"),
      on(/charger|\bev\b|dedicated circuit|sub-?panel|inlet|transfer switch/i, "Conduit run in the garage"),
      on(/recessed|fan|fixture/i, "Boxes cut in"),
      on(/panel|charger|\bev\b|circuit|rewire|wiring/i, "Wire pulled and landed"),
      on(/rewire|recessed/i, "Rough-in ready for inspection"),
      on(/landscape/i, "Wire runs trenched in"),
      electricalInstall(/standby/i, "Generator pad set"),
      any("Work area protected"),
      any("Materials staged"),
    ],
    after: [
      on(PANEL, "New panel, labeled"),
      on(/charger|\bev\b|dedicated circuit|hot tub|spa/i, "Finished conduit run"),
      on(/charger/i, "Charger mounted and powered"),
      on(NEW_CIRCUIT, "New circuit energized"),
      on(LIGHTING, "New lighting on"),
      on(SERVICE_WORK, "Finished meter base"),
      electricalInstall(/standby/i, "Generator installed"),
      on(/smoke|detector/i, "New detectors, interconnected"),
      on(/rewire|knob|aluminum/i, "New devices and cover plates"),
      on(/surge/i, "Surge protector, status lights green"),
      on(/gfci|afci/i, "New GFCI devices, tested"),
      electricalInstall(PERMITTED, "Inspection sticker"),
      any("Finished work"),
      any("Work area cleaned up"),
    ],
  },
  vendors: ["Graybar", "City Electric Supply", "Rexel", "Home Depot Pro", "Crescent Electric Supply"],
  subs: [on(/rewire|knob-and-tube|aluminum|recessed|circuit|smoke/i, "Drywall"), on(/landscape|charger|ev outlet|generator|subpanel|transfer switch|interlock/i, "Trenching"), on(/panel|service|meter socket|mast/i, "Stucco Repair")],
  tools: ["Thermal imaging camera", "Cable puller", "Circuit tracer", "Conduit bender"],
  estimateQA: [
    on(/panel upgrade|panel replacement|electrical panel|service|standby/i, {
      q: "does the price include the permit and coordinating with the power company?",
      a: "Yes, we pull the permit, schedule the utility and meet the inspector. It's all included.",
    }),
    on(/panel|rewire|service|standby|transfer switch/i, {
      q: "how long will the power be off?",
      a: "Plan on six hours on the day of the swap. We schedule it around you, and the fridge will be fine if it stays closed.",
    }),
    on(/recessed|outlet|circuit|rewire|wiring|fan|smoke|charger|under-cabinet|dimmer/i, {
      q: "will you have to cut into the drywall?",
      a: "Only a couple of small access holes, and patching them is included. We run the rest through the attic.",
    }),
    on(/charger|install an ev/i, {
      q: "will the charger work with any car, or just ours?",
      a: "The unit on the estimate has the standard J1772 plug and comes with a Tesla adapter, so it charges anything you park there.",
    }),
    on(/landscape|recessed|lighting|under-cabinet/i, {
      q: "can the lights go on a dimmer or a timer?",
      a: "Yes. Dimmers are already on the estimate, and I can add a timer or a smart switch for about $85 a location.",
    }),
    electricalInstall(PERMITTED, {
      q: "is the permit included in that price?",
      a: "Yes. We pull the permit and meet the inspector, so you don't have to take time off for it.",
    }),
    any({
      q: "is everything on the estimate required, or are some lines optional?",
      a: "Everything above the subtotal is part of the job. The items marked optional are upgrades you can add now or later.",
    }),
    any({
      q: "how soon could you do the work?",
      a: "We're booking about a week out. Once you approve, the office calls you with the first open day.",
    }),
  ],
  holdQA: {
    q: "Is it safe to keep using everything as it is until then?",
    a: "Yes, it's safe for normal use. Just avoid running the dryer and the oven at the same time until we're back.",
  },
  progress: [
    on(PANEL, {
      update: "the new panel is mounted and half the circuits are landed. The utility reconnect is confirmed for tomorrow at 2",
      ask: "could you label the breakers by room instead of by number?",
    }),
    on(/rewire|wiring|recessed|sub-?panel/i, {
      update: "rough-in passed inspection this morning. Devices and trim go in tomorrow",
      ask: "can we add one more outlet by the workbench?",
    }),
    electricalInstall(/standby/i, {
      update: "the generator is on its pad and the transfer switch is mounted. The gas line and startup are tomorrow",
      ask: "can the weekly test run be set for a weekday afternoon instead of Saturday morning?",
    }),
    on(/landscape/i, {
      update: "the transformer is up and the wire is trenched in. We set and aim the fixtures tomorrow evening",
      ask: "could we add one more uplight on the oak by the driveway?",
    }),
    any({
      update: "today's work is finished and the power is back on. We wrap up tomorrow morning",
      ask: "while you're here, could you look at the porch light that flickers?",
    }),
  ],
  warranty: [
    on(/panel/i, { thing: "the new panel", symptom: "making a faint buzzing sound" }),
    on(/recessed|dimmer|lighting project|under-cabinet/i, { thing: "one of the new dimmers", symptom: "flickering at the low end" }),
    on(/charger|install an ev/i, { thing: "the car charger", symptom: "stopping partway through a charge" }),
    any({ thing: "one of the outlets you worked on", symptom: "warm to the touch" }),
  ],
  option: [on(INDOOR_LIGHTING, "the smart dimmers"), any("the whole-home surge protector")],
  referralNoun: [
    on(PANEL, "our panel upgrade"),
    on(EV, "our car charger"),
    on(/light|recessed/i, "our lighting"),
    electricalInstall(/standby/i, "our generator"),
    any("our electrical work"),
  ],
  fallback: {
    categories: [
      category("electrical-fallback-panels", "Panels & service", "Panel upgrades, sub-panels and surge protection.", [
        jobType("electrical-fallback-panel-upgrade", "Panel upgrade to 200 amps", 8, 2800, 4800),
        jobType("electrical-fallback-sub-panel", "Sub-panel installation", 5, 1200, 2600),
        jobType("electrical-fallback-surge", "Whole-home surge protection", 1.5, 350, 650),
      ]),
      category("electrical-fallback-circuits", "EV chargers & circuits", "Chargers and dedicated circuits for new loads.", [
        jobType("electrical-fallback-ev-charger", "Level 2 EV charger installation", 4, 950, 2400),
        jobType("electrical-fallback-dedicated-circuit", "Dedicated circuit", 3, 450, 1200),
        jobType("electrical-fallback-spa-circuit", "Hot tub or spa circuit", 5, 1100, 2600),
      ]),
      category("electrical-fallback-lighting", "Lighting", "Recessed, landscape and fan installations.", [
        jobType("electrical-fallback-recessed", "Recessed lighting installation", 6, 1200, 3600),
        jobType("electrical-fallback-landscape", "Landscape lighting", 8, 1800, 5200),
        jobType("electrical-fallback-ceiling-fan", "Ceiling fan installation", 1.5, 220, 480),
      ]),
      category("electrical-fallback-rewiring", "Rewiring & repairs", "Rewires, remediation and troubleshooting.", [
        jobType("electrical-fallback-rewire", "Whole-home rewire", 60, 12000, 28000),
        jobType("electrical-fallback-aluminum", "Aluminum wiring remediation", 16, 3200, 7500),
        jobType("electrical-fallback-troubleshooting", "Troubleshooting and repair", 1.5, 180, 650),
      ]),
      category("electrical-fallback-maintenance", "Safety & maintenance", "Inspections that catch problems early.", [
        jobType("electrical-fallback-inspection", "Electrical safety inspection", 1.5, 149, 289),
      ]),
    ],
    workflow: [
      stage("electrical-fallback-stage-assessment", "Assessment & load calculation", "Confirm capacity and plan the route.", [
        "Photograph the panel, meter and service",
        "Complete the load calculation",
        "Mark the route and device locations",
      ]),
      stage("electrical-fallback-stage-permit", "Permit & utility", "Paperwork and the utility's schedule.", [
        "Pull the electrical permit",
        "Schedule the utility disconnect",
      ]),
      stage("electrical-fallback-stage-rough-in", "Rough-in", "Boxes, conduit and conductors.", [
        "De-energize and verify zero voltage",
        "Install panel, boxes and conduit",
        "Pull and terminate conductors",
      ]),
      stage("electrical-fallback-stage-inspection", "Inspection & energize", "Pass inspection and bring it live.", [
        "Meet the inspector",
        "Energize and test every circuit",
        "Label the panel directory",
      ]),
      stage("electrical-fallback-stage-closeout", "Closeout", "Leave it clean and explained.", [
        "Patch access holes and clean up",
        "Walk the customer through the panel",
        "Collect final payment",
      ]),
    ],
  },
};

/* ── Any other trade ───────────────────────────────────────────────────── */

const GENERIC_HOMES: Setup[] = ["quarter-acre lot", "corner lot", "two-story", "single-story ranch", "townhome"].map((value) => ({ value }));

const generic: TradeProfile = {
  ownerTitle: "Owner",
  techTitles: ["Crew Lead", "Senior Technician", "Technician", "Technician", "Apprentice"],
  salesTitles: ["Estimator", "Sales Consultant"],
  visitNoun: "On-site estimate",
  visitMinutes: 60,
  crew: [1, 2],
  costMix: { labor: 0.5, materials: 0.36, subcontractors: 0.04, other: 0.1 },
  subShare: 0,
  margin: [0.34, 0.5],
  permitted: /large project/i,
  supplies: "Materials and supplies",
  seasonality: {
    hot: [0.92, 0.94, 1.0, 1.05, 1.08, 1.06, 1.02, 1.02, 1.03, 1.02, 0.96, 0.9],
    cold: [0.8, 0.84, 0.96, 1.08, 1.16, 1.18, 1.12, 1.1, 1.08, 1.02, 0.9, 0.78],
    mild: [0.88, 0.9, 0.98, 1.06, 1.1, 1.1, 1.06, 1.04, 1.04, 1.02, 0.94, 0.86],
  },
  property: (draws, home) => describeHome(draws, home, GENERIC_HOMES),
  commercial: [any("small office building"), any("retail storefront"), any("multi-tenant property")],
  leadNotes: [],
  leadTags: [any("HOA approval"), any("Flexible timing")],
  urgentAsk: () => "Text is easiest for me. How soon could someone come out and take a look?",
  dispatchNotes: [
    any("Customer works from home. Text when you're 20 minutes out."),
    any("Gate code 4471#. Park in the driveway."),
    any("Dog in the backyard, friendly. Keep the gate latched."),
    any("Tenant-occupied. Property manager approved entry between 9 and 12."),
  ],
  findings: [
    any("Measured the work area and confirmed access for equipment"),
    any("Existing work is about 15 years old and at the end of its life"),
    any("Customer wants two options priced: standard and premium"),
    any("No access problems; parking is available in the driveway"),
    any("A permit will be required for this scope"),
    any("Some prep work is needed before the main job can start"),
  ],
  visitSummaries: [
    any("Walked the property with the customer and confirmed the scope."),
    any("Took measurements and photos and talked through options and budget."),
    any("Reviewed the customer's priorities and the timeline they are hoping for."),
  ],
  nextSteps: [
    any("Send the estimate with two options"),
    any("Send the estimate today; the customer is collecting other bids"),
    any("Confirm material availability, then send the estimate"),
  ],
  followUps: [any("Final walkthrough"), any("Quality check"), any("Warranty callback"), any("30-day check-in")],
  jobUpdates: [
    any("Prep is done and materials are staged. Main work starts in the morning."),
    any("About halfway through. On schedule and no surprises so far."),
    any("Main work is complete. Cleanup and the walkthrough are tomorrow."),
    any("Walkthrough done and the customer signed off."),
  ],
  jobIssues: [
    any("Found a problem that wasn't visible at the estimate. Sent photos and a change order to the customer."),
    any("Material delivery was short. The rest arrives tomorrow morning."),
    any("Weather stopped work early today. Back on site tomorrow."),
  ],
  holdReasons: [
    any({ note: "Waiting on a backordered part. Expected next week.", sms: "we're waiting on a backordered part that should arrive next week" }),
    any({ note: "Customer asked to pause until after their trip.", sms: "we're holding until you're back in town" }),
    any({ note: "Permit is still in review with the city.", sms: "the permit is still in review with the city" }),
  ],
  photos: {
    before: [any("Existing conditions"), any("Work area before"), any("Access path")],
    progress: [any("Prep complete"), any("Work in progress"), any("Materials staged")],
    after: [any("Finished work"), any("Detail of the finished work"), any("Clean work area")],
  },
  vendors: ["Home Depot Pro", "Lowe's Pro", "Grainger", "Fastenal"],
  subs: [any("Hauling"), any("Electric"), any("Concrete")],
  tools: ["Cordless tool kit", "Extension ladder", "Laser measure", "Shop vacuum"],
  estimateQA: [
    any({ q: "does that price include cleanup and haul-away?", a: "Yes, daily cleanup and hauling away all debris are included." }),
    any({ q: "how long will the work take?", a: "Most jobs this size take one to two days. I'll confirm the exact dates when we schedule." }),
    any({ q: "is there a warranty?", a: "Yes, all of our work is covered for 12 months from completion." }),
    any({ q: "do we need a permit?", a: "If one is required we pull it and meet the inspector. It's included in the price." }),
  ],
  holdQA: {
    q: "Is everything OK to leave as it is until then?",
    a: "Yes, we left it safe and secured. Call us if anything changes before we're back.",
  },
  progress: [
    any({ update: "prep is finished and the main work starts tomorrow morning", ask: "could the crew start a little after 9 tomorrow?" }),
    any({ update: "we're about halfway through and right on schedule", ask: "can you send a couple of photos when you get a chance?" }),
  ],
  warranty: [any({ thing: "the work you finished last month", symptom: "not quite right in one spot" })],
  option: [any("the premium option")],
  referralNoun: [any("the work you did for us")],
  fallback: {
    categories: [
      category("fallback-projects", "Installations & projects", "Planned work quoted after a site visit.", [
        jobType("fallback-standard-install", "Standard installation", 8, 1800, 6500),
        jobType("fallback-large-project", "Large project", 40, 8000, 24000),
      ]),
      category("fallback-service", "Repairs & service", "Service calls and smaller repairs.", [
        jobType("fallback-service-call", "Service call and repair", 2, 180, 750),
      ]),
      category("fallback-maintenance", "Maintenance", "Recurring visits that keep things working.", [
        jobType("fallback-maintenance-visit", "Maintenance visit", 1, 99, 249),
      ]),
    ],
    workflow: [
      stage("fallback-stage-prep", "Preparation", "Confirm the scope and get ready.", [
        "Confirm the scope with the customer",
        "Photograph existing conditions",
        "Stage materials and protect the work area",
      ]),
      stage("fallback-stage-work", "Work in progress", "Carry out the job.", ["Complete the main work", "Check quality against the scope"]),
      stage("fallback-stage-closeout", "Walkthrough & closeout", "Hand over and wrap up.", [
        "Clean up the work area",
        "Walk the customer through the finished work",
        "Collect final payment",
      ]),
    ],
  },
};

const PROFILES: Partial<Record<ModuleId, TradeProfile>> = { hvac, plumbing, roofing, renovation, electrical };

/** The voice of a trade. Modules without a written profile get a neutral one. */
export function tradeProfile(moduleId: ModuleId): TradeProfile {
  return PROFILES[moduleId] ?? generic;
}

/* ── Shared pools (not trade-specific) ─────────────────────────────────── */

/** Lead notes about the customer and the decision rather than the job — they suit any trade. */
export const COMMON_LEAD_NOTES: Pool = [
  any("Getting three quotes. Asked how soon we could start once they decide."),
  any("A neighbor recommended us after their job last month. Flexible on timing."),
  any("Wants two options priced, with monthly financing shown on each."),
  any("Best reached by text after 4. Spouse makes the final call on budget."),
  any("Had a bad experience with the last contractor. Asked for references and proof of insurance."),
  any("Filled out the web form late on Sunday. Prefers an email with times for a visit."),
  any("Works nights; only available for a visit between 2 and 5."),
  any("Just bought the house and is working through the inspection report."),
  any("Wants the work done before family visits next month."),
  any("Asked whether we can match a written quote from another company."),
];

/** Lead notes for a business account: a property manager or an owner deciding for the company. */
export const BUSINESS_LEAD_NOTES: Pool = [
  any("Property manager needs a certificate of insurance on file before we can be scheduled."),
  any("Wants the work done before opening or after closing so the business stays open."),
  any("Needs two quotes for the owner's approval. Invoice goes to the head office."),
  any("Facilities contact asked for a written scope and a start date that works around their busy season."),
];

/**
 * Copy that only fits a household — spouses, kids, a parent moving in, the house just bought, the neighbor next door.
 * A business account never gets it.
 */
export const HOME_LIFE =
  /\b(spouse|husband|wife|baby|kids|mother|father|mom|dad|family|primary bath|pinterest|moving in|the house|neighbor|homeowners?|school run|nap)\b/i;

/** Short second sentences that add a detail to a lead note. */
export const LEAD_NOTE_TAILS = [
  "Prefers a morning visit.",
  "Decision by the end of the month.",
  "Asked about financing.",
  "Has photos to send over.",
  "Wants to be on site for the visit.",
  "Spouse will be on the call too.",
  "Mentioned a neighbor may want a quote as well.",
  "Price is the main concern.",
  "Timing is the main concern.",
];

/** Why deals are lost, in the words a salesperson would log. */
export const LOST_REASONS = {
  afterEstimate: ["Went with a lower bid", "Financing fell through", "Chose a repair instead of a replacement", "Timeline didn't work for them"],
  expired: ["No response after three follow-ups", "Estimate expired without a decision"],
  early: ["Decided to wait until next year", "Hired a contractor a family member recommended", "Selling the house, no longer needed", "Outside our service area"],
};

/** Work that only ever happens in someone's home: a business does not get its basement finished. */
export const HOME_ONLY = /kitchen|basement|sunroom|four-season|bump-out|garage conversion|tub-to-shower|closet|mudroom|bathroom remodel|remodel my bathroom|whole-home|knob-and-tube|aluminum wiring/i;

/** Tags any lead can carry, whatever the trade. */
export const COMMON_LEAD_TAGS = ["Financing", "Second opinion", "Price shopping", "Permit required", "Landlord", "Urgent"];

/** Dispatcher notes about a crew's working day: deliveries, the dumpster, quiet hours, a power shutdown. */
const CREW_DAY_NOTE =
  /dumpster|demo starts|daily text|tile delivery|material drop|power will be off|utility disconnect|charger is already on site|medical device|torque marks|street excavation|work hours to 8 to 5/i;
/** Notes for someone coming to look and quote: samples to bring, the adjuster, a second opinion, a worksheet to fill in. */
const SALES_VISIT_NOTE = /second-opinion|sample boards|adjuster is meeting|drone photos|load calculation worksheet|call with the findings/i;
/** A problem happening right now — never the note on a tune-up or a check-in weeks after the job. */
const URGENT_NOTE = /shut the water off at the street|leak is over the kitchen/i;

/** Whether a dispatcher's note fits a kind of appointment: a dumpster permit is no news at a design consultation. */
export function fitsVisit(note: string, visit: "site_visit" | "job" | "maintenance" | "follow_up"): boolean {
  if (CREW_DAY_NOTE.test(note)) return visit === "job";
  if (SALES_VISIT_NOTE.test(note)) return visit === "site_visit";
  if (URGENT_NOTE.test(note)) return visit === "site_visit" || visit === "job";
  return true;
}

/** Access and people notes that fit any visit. */
export const ACCESS_NOTES: Pool = [
  any("Call when you're on the way. Customer is coming back from the school run."),
  any("Front door bell doesn't work, knock loudly."),
  any("Use the side gate on the left. The latch sticks."),
  any("Customer's spouse will be home and knows the details."),
  any("Shoe covers please, the floors are new."),
  any("Park on the street. The driveway is being resealed."),
  any("Customer asked for a text, not a call, when you're on the way."),
  any("Lockbox on the front door, code 0412. Nobody is home until 3."),
];

/** The same for a business address, where nobody's spouse is home and the dog is not in the yard. */
export const BUSINESS_ACCESS_NOTES: Pool = [
  any("Check in at the front desk and ask for the office manager."),
  any("Use the service entrance around back. Park in the loading zone."),
  any("Work has to stay out of the customer areas while they are open."),
  any("Site contact is the property manager. Text when you're 15 minutes out."),
  any("After-hours key is in the lockbox by the rear door, code 7731."),
  any("Sign in with security in the lobby and wear the visitor badge."),
];

/* ── Notes that name a time ────────────────────────────────────────────── */

/** When a visit is on the calendar: minutes past midnight, and the weekday (0 = Sunday). */
export interface VisitTime {
  start: number;
  end: number;
  weekday: number;
}

/** An hour of the working day the way a dispatcher writes it: 9, 12, 3 (no am / pm: the day runs 7 to 6). */
function hourOf(minutes: number): number {
  return Math.floor(minutes / 60) % 12 || 12;
}

/** "8", "4:30" — or "8:00" with `exact`. */
function timeOf(minutes: number, exact = false): string {
  const rest = minutes % 60;
  return rest === 0 && !exact ? String(hourOf(minutes)) : `${hourOf(minutes)}:${String(rest).padStart(2, "0")}`;
}

/** The 3-hour (or longer) window a property manager would approve for a visit: "between 3 and 6". */
function entryWindow({ start, end }: VisitTime): string {
  let from = Math.floor(start / 60);
  let to = Math.max(Math.ceil(end / 60), from + 3);
  if (to > BUSINESS_HOURS.end) {
    from = Math.max(BUSINESS_HOURS.start, from - (to - BUSINESS_HOURS.end));
    to = BUSINESS_HOURS.end;
  }
  return `between ${hourOf(from * 60)} and ${hourOf(to * 60)}`;
}

/** The notes that name a time (most do not, and are left as they are). */
const TIMED_NOTE = /approved entry|home until|school run|on site at|Material drop|Utility disconnect|HOA limits/;

/** A school run is over by half past nine, and starts again around three. */
const AFTER_SCHOOL_RUN = (start: number): boolean => (start >= 7 * 60 + 30 && start <= 9 * 60 + 30) || (start >= 14 * 60 + 30 && start <= 16 * 60 + 30);

/**
 * A dispatcher's note as it reads on one visit: any time in it agrees with when the crew is there. The pools keep
 * one wording each ("approved entry between 9 and 12"); a 5 o'clock visit gets the window that covers it, the
 * adjuster meets the crew when it arrives, and a school-run note only goes on a visit right after one.
 */
export function fitNoteToVisit(note: string, visit: VisitTime): string {
  if (!TIMED_NOTE.test(note)) return note;
  const { start, end, weekday } = visit;
  if (/approved entry between \d+ and \d+/.test(note)) return note.replace(/between \d+ and \d+/, entryWindow(visit));
  if (/Nobody is home until \d+/.test(note)) {
    const home = Math.min(BUSINESS_HOURS.end * 60, Math.max(15 * 60, Math.ceil(end / 60) * 60 + 60));
    return note.replace(/until \d+/, `until ${timeOf(home)}`);
  }
  if (/coming back from the school run/.test(note) && !AFTER_SCHOOL_RUN(start)) {
    return note.replace("Customer is coming back from the school run.", "Customer is out on errands nearby and will meet you there.");
  }
  if (/meeting us on site at \d+/.test(note)) return note.replace(/at \d+(:\d\d)?/, `at ${timeOf(start)}`);
  if (/Material drop is scheduled for/.test(note)) return note.replace(/for \d+:\d\d/, `for ${timeOf(start, true)}`);
  if (/Utility disconnect is booked for/.test(note)) return note.replace(/for \d+:\d\d/, `for ${timeOf(start + 30, true)}`);
  if (/HOA limits work hours to \d+ to \d+/.test(note)) {
    const hours = start >= 8 * 60 && end <= 17 * 60 ? "8 to 5" : "7 to 6";
    const saturday = weekday === 6 ? "Saturday work needs a heads-up to the neighbors." : "No Saturday work in this neighborhood.";
    return `HOA limits work hours to ${hours}. ${saturday}`;
  }
  return note;
}

/**
 * A lead's own note about when they can be visited, as it reads once the visit is booked: the dispatcher booked the
 * window the customer gave ("only available for a visit between 1 and 4"), and a morning person got a morning.
 */
export function fitLeadNoteToVisit(note: string, visit: VisitTime): string {
  const window = note.replace(/only available for a visit between \d+ and \d+/, `only available for a visit ${entryWindow(visit)}`);
  return visit.start >= 12 * 60 ? window.replace("Prefers a morning visit.", "Prefers an afternoon visit.") : window;
}

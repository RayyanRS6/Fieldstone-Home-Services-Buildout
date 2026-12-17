/**
 * Homes: the size, age and setup of a customer's house — the property note on their record. It is written once their
 * work is known, so it fits it: a furnace job goes to a house with a furnace, a whole-home repipe to one old enough
 * for galvanized lines, a calculator lead's home is the size they gave, and a house built in 2019 has no 40-year-old
 * system. Each trade lists the setups a home can have (trades.ts); this file picks one and dates the house.
 */
import type { Climate } from "./geo";

/** Four random numbers in [0, 1), drawn when the customer is created — so describing their home never shifts the draws after it. */
export type HomeDraws = readonly [number, number, number, number];

/** What a home's description has to agree with. */
export interface HomeWork {
  /** What the company sells in the trade, in words (its category names). */
  selling: string;
  /** The customer's work in this trade and what they said about it: job, lead and visit titles, lead notes. Empty when there is none yet. */
  work: string;
  /** Everything on record about the customer, in any trade: the year the house was built has to suit all of it. */
  said: string;
  climate: Climate;
  /** The current year: "17 years old" is counted back from it. */
  year: number;
}

/** One way a home can be set up for a trade ("3-ton split system, gas furnace"). */
export interface Setup {
  value: string;
  /** Work it is the natural home for: preferred when the customer's work matches. */
  fits?: RegExp;
  /** Work it rules out: a gas furnace replacement never goes to a heat-pump house. */
  unless?: RegExp;
  /** The years a house with this setup was built in. */
  built?: readonly [number, number];
  /** Where it is found: rooftop package units in hot places, boilers where winters are cold. */
  climates?: readonly Climate[];
  /** The lines of work a company has to sell for the note to be about it (matched against `HomeWork.selling`). */
  sells?: RegExp;
  /** Rare enough to be noted only on a home whose work calls for it: knob-and-tube wiring for a rewire. */
  onlyWhenFits?: boolean;
}

/** The housing stock a contractor sees, oldest first, and how common each era is. */
const ERAS: readonly (readonly [from: number, to: number, weight: number])[] = [
  [1952, 1979, 2],
  [1980, 1999, 4],
  [2000, 2014, 3],
  [2015, 2022, 1],
];
/** How far back a house can go when its work says it is older than the usual stock (knob-and-tube wiring). */
const OLDEST = 1900;

/**
 * What a piece of work, or a remark on record, says about when the house was built. Equipment that is replaced is
 * at least fifteen-odd years old, wiring and pipes date the house they were put in, and a customer's "1920s house"
 * is one.
 */
const BUILT: readonly (readonly [RegExp, number, number])[] = [
  [/knob-and-tube/i, 1915, 1940],
  [/\b1920s house/i, 1920, 1929],
  [/\b1960s house/i, 1960, 1969],
  [/built in the 70s/i, 1970, 1979],
  [/aluminum (branch )?wiring/i, 1965, 1973],
  [/federal pacific|zinsco/i, 1955, 1985],
  [/galvanized/i, 1930, 1965],
  [/polybutylene/i, 1978, 1995],
  [/repipe/i, 1930, 1995],
  [/sewer (line )?(repair|clearing)|trenchless|clay sewer|cast-iron/i, 1930, 1990],
  [/slab leak|under the slab/i, 1960, 2005],
  [/boiler/i, 1930, 1985],
  [/full duct replacement|ductwork in the crawlspace is falling apart/i, 1930, 1995],
  [/(furnace|air handler|boiler|heat pump|central ac|full system|coil|compressor) replacement|replace (ac|furnace)|r-22/i, 1930, 2008],
  [/water heater (replacement|installation)|tankless|replace my water heater/i, 1930, 2014],
  [/panel (upgrade|replacement)|service upgrade|meter socket|service mast|upgrade my electrical panel|original breakers/i, 1930, 1995],
  [/roof replacement|replace my roof/i, 1930, 2010],
  [/full bathroom|tub-to-shower|full kitchen|remodel my (bathroom|kitchen)|cabinet refacing/i, 1930, 2012],
  [/original to the house|original tile|both original/i, 1930, 2000],
  [/original from the 90s/i, 1990, 1999],
];
/** Any of them, to skip the list for the many records that say nothing about the house's age. */
const ANY_BUILT = new RegExp(BUILT.map(([pattern]) => pattern.source).join("|"), "i");

const NUMBER_WORDS: Record<string, number> = { nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20 };

/**
 * Ages stated on record — "AC is 17 years old", "an 8-year-old gas water heater", "never been flushed in nine
 * years", a calculator's "Roof age: 15 years": the house is at least that old.
 */
const STATED_AGE = /\b(\d{1,2}|nine|ten|twelve|fifteen|twenty)(?:[–-]\d{1,2})?(?: years? old|-year-old)\b|\bin (\d{1,2}|nine|ten|twelve) years\b|\bage: (?:over |about )?(\d{1,2})(?:[–-]\d{1,2})? years\b/gi;

function statedAges(text: string): number[] {
  const ages: number[] = [];
  if (!/year/i.test(text)) return ages;
  for (const match of text.matchAll(STATED_AGE)) {
    const word = (match[1] ?? match[2] ?? match[3] ?? "").toLowerCase();
    const age = NUMBER_WORDS[word] ?? Number(word);
    if (Number.isFinite(age) && age > 0) ages.push(age);
  }
  return ages;
}

/** The years a house can have been built in, given what is on record about it. Empty (`from > to`) when the record contradicts itself. */
export function builtRange(said: string, year: number): [from: number, to: number] {
  let from = OLDEST;
  let to = year - 3;
  if (ANY_BUILT.test(said)) {
    for (const [pattern, min, max] of BUILT) {
      if (pattern.test(said)) {
        from = Math.max(from, min);
        to = Math.min(to, max);
      }
    }
  }
  for (const age of statedAges(said)) to = Math.min(to, year - age);
  return [from, to];
}

/** `range` narrowed to the years a setup is found in; undefined when they do not meet. */
function narrowed(range: readonly [number, number], setup: Setup | undefined): [number, number] | undefined {
  const from = Math.max(range[0], setup?.built?.[0] ?? range[0]);
  const to = Math.min(range[1], setup?.built?.[1] ?? range[1]);
  return from <= to ? [from, to] : undefined;
}

/** A year in `range`, as common as its era: drawn from two uniforms. */
export function buildYear(range: readonly [number, number], eraDraw: number, yearDraw: number): number {
  const [from, to] = range;
  const eras = ERAS.map(([a, b, weight]) => [Math.max(a, from), Math.min(b, to), weight] as const).filter(([a, b]) => a <= b);
  // Older than the usual stock: anywhere in the range.
  if (eras.length === 0) return from + Math.floor(yearDraw * (to - from + 1));
  const total = eras.reduce((sum, [, , weight]) => sum + weight, 0);
  let roll = eraDraw * total;
  const era = eras.find(([, , weight]) => (roll -= weight) < 0) ?? eras[eras.length - 1];
  return era[0] + Math.floor(yearDraw * (era[1] - era[0] + 1));
}

/** The item at uniform `u`. */
export function pickAt<T>(items: readonly T[], u: number): T {
  return items[Math.min(items.length - 1, Math.floor(u * items.length))];
}

/**
 * The setup a home has: one that rules none of the customer's work out, sold by the company, on a house that can be
 * as old as everything on record says — the natural home for the work when there is one (a boiler job's house has a
 * boiler, even in Austin), otherwise one that is common in the company's climate.
 */
export function chooseSetup(setups: readonly Setup[], home: HomeWork, u: number, range: readonly [number, number] = houseRange(home)): Setup | undefined {
  const possible = setups.filter(
    (setup) =>
      !(setup.unless && home.work && setup.unless.test(home.work)) &&
      (!setup.sells || setup.sells.test(home.selling)) &&
      narrowed(range, setup) !== undefined,
  );
  const here = (setup: Setup): boolean => !setup.climates || setup.climates.includes(home.climate);
  const natural = possible.filter((setup) => setup.fits && home.work && setup.fits.test(home.work));
  const common = possible.filter((setup) => here(setup) && !setup.onlyWhenFits);
  const pool = [natural.filter(here), natural, common].find((candidates) => candidates.length > 0) ?? [];
  return pool.length > 0 ? pickAt(pool, u) : undefined;
}

const thousands = new Intl.NumberFormat("en-US");

/** The home's size: the one the customer gave the calculator, or one like the local stock. */
export function homeSize(said: string, u: number): number {
  const given = /Home size: ([\d,]+) sq ft/.exec(said);
  if (given) return Number(given[1].replace(/,/g, ""));
  return Math.round((1150 + u * (3900 - 1150)) / 50) * 50;
}

/**
 * "2,400 sq ft · built 1998 · 3-ton split system, gas furnace": a house of the right age for its setup and its work.
 * Without a setup that suits everything on record, the house alone.
 */
export function describeHome(draws: HomeDraws, home: HomeWork, setups: readonly Setup[]): string {
  const range = houseRange(home);
  const setup = chooseSetup(setups, home, draws[3], range);
  const years = narrowed(range, setup) ?? range;
  const house = `${thousands.format(homeSize(home.said, draws[0]))} sq ft · built ${buildYear(years, draws[1], draws[2])}`;
  return setup ? `${house} · ${setup.value}` : house;
}

/**
 * The years the house can have been built in: what everything on record allows — or, on the rare record that
 * contradicts itself, what the work the note is about allows.
 */
function houseRange(home: HomeWork): [number, number] {
  for (const said of [home.said, home.work]) {
    const range = builtRange(said, home.year);
    if (range[0] <= range[1]) return range;
  }
  return [ERAS[0][0], home.year - 3];
}

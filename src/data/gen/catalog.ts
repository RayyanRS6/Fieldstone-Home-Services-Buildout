/**
 * The working catalog for one company: for each activated industry module, the
 * services the platform granted it (its service scope), the workflow, a
 * company copy of the price book and templates (at local prices) and its
 * calculator — all narrowed to that scope by the same rules the app reads the
 * catalog with (src/lib/catalog.ts). Where a module has not defined a part
 * yet, the trade profile's fallback is used so the generator never runs dry.
 */
import { MODULE_BY_ID } from "@/data/modules";
import { priceBounds } from "@/lib/calculator";
import { calcServiceInScope, inScope, priceBookItemInScope, scopeOf, templateInScope } from "@/lib/catalog";
import type {
  CalcService,
  CalculatorConfig,
  Company,
  EstimateTemplate,
  JobType,
  ModuleId,
  PriceBookItem,
  ServiceCategory,
  WorkflowStage,
} from "@/types";
import type { Metro } from "./geo";
import { type MaintenanceProfile, type TradeProfile, tradeProfile } from "./trades";

/**
 * project      planned work that is quoted after a visit (replacements, remodels)
 * service      repairs and small installs, booked straight onto the schedule
 * maintenance  tune-ups, inspections and plan visits
 */
export type JobKind = "project" | "service" | "maintenance";

export interface JobTypeRef {
  type: JobType;
  category: ServiceCategory;
  kind: JobKind;
  /** The job type's name without parenthetical detail: "AC repair". */
  title: string;
  /** The company's estimate template for this kind of job, when one clearly matches. */
  template?: EstimateTemplate;
  /** How much of the company's work is this kind of job, against its others: above 1 for a specialist's signature work. */
  demand: number;
}

/** One flow of the customer-facing calculator, as the generator runs it. */
export interface CalcServiceRef {
  service: CalcService;
  /** The service category its leads and estimates are filed under. */
  category: ServiceCategory;
  /** Low end of the cheapest estimate the flow can produce. */
  from: number;
}

export interface TradeModule {
  id: ModuleId;
  name: string;
  profile: TradeProfile;
  /** Share of the company's work that falls in this trade (sums to 1 across its modules). */
  weight: number;
  /** The service categories the company was granted — all of the module's, unless its scope narrows it. */
  categories: ServiceCategory[];
  /** True when the platform narrowed this module to some of its categories. */
  scoped: boolean;
  /** What the company sells in this trade, in words: its category names. Copy that depends on the line of work is matched against it. */
  selling: string;
  jobTypes: JobTypeRef[];
  /** The plan visits it books: the trade's, narrowed to the upkeep work it sells. Absent when it sells none. */
  maintenance?: MaintenanceProfile;
  workflow: WorkflowStage[];
  /** Index of the first workflow stage a crew does on site. The assessment, design, permits and ordering come before it. */
  siteStage: number;
  /** Company copies inside its scope, ids prefixed with the company id. Empty when the module ships no price book. */
  priceBook: PriceBookItem[];
  /** Company copies of the templates for the categories it was granted. */
  templates: EstimateTemplate[];
  /** The module's calculator with exactly the flows in `services`. Absent when none are left. */
  calculator?: CalculatorConfig;
  /**
   * The flows the company sells, with the category each one sells. A flow that names no category is filed by its
   * name, and left out when that is not a category the company has.
   */
  services: CalcServiceRef[];
}

/* ── Matching words ────────────────────────────────────────────────────── */

const STOP_WORDS = new Set(["a", "an", "the", "and", "or", "of", "for", "to", "with", "in", "on", "your", "up", "per", "at", "by"]);
/** Words that say what is done rather than to what — they match too easily on their own. */
export const GENERIC_WORDS = new Set([
  "replacement", "replace", "installation", "install", "installed", "repair", "repairs", "service", "upgrade", "new",
  "system", "full", "standard", "home", "whole",
]);

/** Labels are split once: the same catalog names are compared for every company. */
const tokenCache = new Map<string, string[]>();

/** Significant lower-case words of a label, parenthetical detail dropped. */
export function tokens(text: string): string[] {
  const cached = tokenCache.get(text);
  if (cached) return cached;
  const words = text
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  tokenCache.set(text, words);
  return words;
}

/** What may be left of the shorter word after the part two forms of a word share: "reface" / "refacing", "damaged" / "damages". */
const ENDINGS = new Set(["", "s", "e", "d", "y", "es", "ed"]);

/**
 * Same word, or two forms of one ("heat" / "heating", "replace" / "replacement", "lights" / "lighting").
 * A word and its opposite are not: "tank" / "tankless", "duct" / "ductless" — nor two words that merely
 * start alike ("storm" / "stories").
 */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.endsWith("less") !== b.endsWith("less")) return false;
  const shorter = a.length <= b.length ? a : b;
  const longer = shorter === a ? b : a;
  let shared = 0;
  while (shared < shorter.length && shorter[shared] === longer[shared]) shared += 1;
  // They agree on everything but an ending.
  return shared >= 4 && ENDINGS.has(shorter.slice(shared));
}

/** Words that say the visit is a repair or a check rather than new work. */
export const SERVICE_WORDS = new Set([
  "repair", "repairs", "maintenance", "tune", "inspection", "cleaning", "clearing", "flush", "troubleshooting", "diagnostic", "detection", "report",
]);

/** How strongly two labels are about the same thing: specific shared words count 1, generic ones 0.5. */
export function similarity(a: readonly string[], b: readonly string[]): number {
  let score = 0;
  for (const word of a) {
    if (b.some((other) => sameWord(word, other))) score += GENERIC_WORDS.has(word) ? 0.5 : 1;
  }
  return score;
}

/** Last words that belong to both halves of "X or Y …": "Compressor or coil replacement". */
const SHARED_ENDINGS = new Set([
  "replacement", "installation", "service", "repair", "upgrade", "circuit", "cleaning", "inspection", "removal", "maintenance", "conversion",
]);

/**
 * What one job of a catalog type is called. Parenthetical detail goes, and where the catalog names
 * two things at once the job is one of them — unless it is unclear how the name divides.
 *   "AC repair (capacitor, contactor, fan motor)" → "AC repair"
 *   "Compressor or coil replacement"              → "Coil replacement"
 *   "Slab leak repair or reroute"                 → "Slab leak repair"
 *   "Gas line for a range, dryer or grill"        → "Gas line for a range"
 */
export function plainTitle(name: string): string {
  const plain = name.replace(/\s*\([^)]*\)/g, "").trim();
  const halves = plain.split(" or ");
  if (halves.length !== 2) return plain;
  const [left, right] = halves;
  const rightWords = right.split(" ");
  const ending = rightWords[rightWords.length - 1].toLowerCase();
  if (rightWords.length >= 2 && SHARED_ENDINGS.has(ending)) return `${right.charAt(0).toUpperCase()}${right.slice(1)}`;
  if (rightWords.length === 1 || left.split(" ").length >= 2) return left.split(",")[0];
  return plain;
}

/* ── Classification ────────────────────────────────────────────────────── */

const MAINTENANCE_WORDS = /tune-?up|maintenance|membership|inspection|flush|cleaning|safety check|check-?up|service plan/i;

function jobKind(type: JobType): JobKind {
  if (MAINTENANCE_WORDS.test(type.name) && type.priceTo <= 650) return "maintenance";
  if (type.priceTo <= 3600 || type.typicalHours <= 3) return "service";
  return "project";
}

/**
 * Which job type each template quotes. A template belongs to the job type its name describes best:
 * within the service category it names (or, untagged in a narrowed module, the one its name placed it in),
 * never outside it — or, for a template that names none (one the company wrote itself), among all of the
 * trade's job types. Two job types it describes equally well share it ("Roof leak and storm damage repair").
 *
 * Choosing from the template's side is what keeps a loose match off an estimate: "Heat pump water heater
 * installation" has plenty of words in common with the tank water-heater template, but that template's
 * job is the tank replacement. A repair or an inspection is never priced from a template for new work.
 */
function assignTemplates(
  categories: ServiceCategory[],
  templates: EstimateTemplate[],
  placed: ReadonlyMap<EstimateTemplate, ServiceCategory>,
): Map<JobType, EstimateTemplate> {
  const quoted = new Map<JobType, { template: EstimateTemplate; score: number }>();
  for (const template of templates) {
    const named = tokens(template.name);
    const has = (word: string): boolean => named.some((other) => sameWord(word, other));
    const home = template.categoryId ? categories.find((category) => category.id === template.categoryId) : placed.get(template);
    const candidates = home ? home.jobTypes : template.categoryId ? [] : categories.flatMap((category) => category.jobTypes);
    let best = 0;
    let described: JobType[] = [];
    for (const type of candidates) {
      const words = tokens(type.name);
      if (words.some((word) => SERVICE_WORDS.has(word) && !has(word))) continue;
      // It has to name the same thing, not just do the same kind of work to something else.
      const sameSubject = words.some((word) => !GENERIC_WORDS.has(word) && has(word)) || (words.length > 0 && words.every(has));
      if (!sameSubject) continue;
      const score = similarity(words, named);
      if (score > best) {
        best = score;
        described = [type];
      } else if (score === best) described.push(type);
    }
    for (const type of described) {
      const current = quoted.get(type);
      if (!current || best > current.score || (best === current.score && template.usageCount > current.template.usageCount)) {
        quoted.set(type, { template, score: best });
      }
    }
  }
  return new Map([...quoted].map(([type, entry]) => [type, entry.template]));
}

/**
 * The service category something named in free text most plausibly belongs to — for a calculator flow
 * that does not say which one it sells. The name decides; the longer description only breaks ties,
 * because a description mentions things in passing ("…with safety checks included") that would pull a
 * furnace replacement into tune-ups.
 */
function matchCategory(categories: ServiceCategory[], name: string, description: string): ServiceCategory | undefined {
  const named = tokens(name);
  const described = tokens(description);
  let best = categories[0];
  let bestScore = -1;
  for (const category of categories) {
    const text = tokens([category.name, ...category.jobTypes.map((type) => type.name)].join(" "));
    const score = similarity(named, text) * 100 + similarity(described, text);
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return best;
}

/** Calculator flows are the modules' own objects, shared by every company, so their price span is worked out once. */
const cheapestCache = new WeakMap<CalcService, number>();

function cheapest(service: CalcService, rangePct: number): number {
  const known = cheapestCache.get(service);
  if (known !== undefined) return known;
  const from = priceBounds(service, rangePct).min;
  cheapestCache.set(service, from);
  return from;
}

/**
 * The weight a specialist's signature work carries against its other jobs. Every board also keeps some variety
 * (a kind of job weighs less each time it is picked), so this comes to about two signature jobs in three.
 */
const SIGNATURE_DEMAND = 6;

/** Stages that are finished before a crew shows up: looking, deciding, permitting and ordering. */
const BEFORE_SITE = /assessment|consult|measure|permit|order|selection|load calculation|design/i;

/** Where the on-site part of a workflow begins. There is always at least one on-site stage. */
function firstSiteStage(workflow: WorkflowStage[]): number {
  let index = 0;
  while (index < workflow.length - 1 && BEFORE_SITE.test(workflow[index].name)) index += 1;
  return index;
}

/**
 * The plan visits a company books. A whole module books all of the trade's; a narrowed one only those about the
 * same thing as a tune-up, inspection or cleaning it was granted ("Gutter cleaning and roof check" for a company
 * granted gutters) — and none when it was granted no such work. What a visit does ("tune-up", "inspection") does
 * not count: what it is done to does.
 */
function upkeepFor(plan: MaintenanceProfile | undefined, scoped: boolean, jobTypes: JobTypeRef[]): MaintenanceProfile | undefined {
  if (!plan || !scoped) return plan;
  const subject = (text: string): string[] => tokens(text).filter((word) => !GENERIC_WORDS.has(word) && !SERVICE_WORDS.has(word));
  const upkeep = jobTypes.filter((ref) => ref.kind === "maintenance").map((ref) => subject(`${ref.type.name} ${ref.category.name}`));
  const titles = plan.titles.filter((title) => upkeep.some((words) => similarity(subject(title), words) >= 1));
  if (titles.length === 0) return undefined;
  return titles.length === plan.titles.length ? plan : { ...plan, titles };
}

/* ── Local pricing ─────────────────────────────────────────────────────── */

/** A catalog price at the local price level, kept on the kind of number a price book uses. */
function localPrice(value: number, factor: number): number {
  const scaled = value * factor;
  if (scaled < 200) return Math.max(1, Math.round(scaled));
  return Math.round(scaled / 5) * 5;
}

/**
 * The calculator's headline for a company narrowed to one kind of remodel: a bathroom-only company promises
 * "a real price for your bathroom remodel", not for "your remodeling project".
 */
function scopedHeadline(config: CalculatorConfig, categories: ServiceCategory[], scoped: boolean): string {
  const only = scoped && categories.length === 1 ? categories[0] : undefined;
  if (!only || !/ remodels$/i.test(only.name)) return config.headline;
  return `Get a real price for your ${only.name.toLowerCase().replace(/s$/, "")}`;
}

/**
 * Build the catalog for every module the company has activated, in the
 * company's own module order (its first module is its main trade), narrowed
 * to its service scope: a narrowed module keeps only the granted categories
 * and their job types, and the company's copies of the price book, the
 * estimate templates and the calculator flows are filtered the same way —
 * by the category each one names, or, where the module has not tagged one, by
 * the category its name matches. A module with no granted category left is
 * skipped.
 * @param volume 0–1 size of the company, used to scale template usage counts
 */
export function buildTrades(company: Pick<Company, "id" | "modules" | "serviceScope">, metro: Metro, volume: number): TradeModule[] {
  const built = company.modules.flatMap((id, index): Omit<TradeModule, "weight">[] => {
    const mod = MODULE_BY_ID[id];
    if (mod === undefined) return [];
    const profile = tradeProfile(id);
    // The scope names the module's own categories. A module that has not written its catalog yet runs on the profile's stand-in, whole.
    const written = mod.serviceCategories.filter((category) => category.jobTypes.length > 0);
    const offered = written.length > 0 ? written : profile.fallback.categories;
    const scoped = written.length > 0 && scopeOf(company, id) !== undefined;
    // A company whose main trade the platform narrowed is a specialist: it is known for, and mostly sells, the trade's
    // signature work within its line ("Beautiful bathrooms": remodels before vanity swaps). A narrowed second or third
    // line of business is one more line, with an even spread.
    const signature = scoped && index === 0 ? profile.signature : undefined;
    const categories = scoped ? written.filter((category) => inScope(company, id, category.id)) : offered;
    if (categories.length === 0) return [];
    const workflow = mod.workflow.some((stage) => stage.checklist.length > 0) ? mod.workflow : profile.fallback.workflow;
    /** Where something untagged belongs in a narrowed module: the category its name matches. Nothing needs placing in a whole module. */
    const placeByName = (categoryId: string | undefined, name: string, description: string): ServiceCategory | undefined =>
      scoped && !categoryId ? matchCategory(offered, name, description) : undefined;

    const priceBook = mod.priceBook
      .filter((item) => priceBookItemInScope(company, item))
      .map((item) => ({
        ...item,
        id: `${company.id}_${item.id}`,
        unitPrice: localPrice(item.unitPrice, metro.priceFactor),
        unitCost: localPrice(item.unitCost, metro.priceFactor),
      }));
    const priceByName = new Map(priceBook.map((item) => [item.name, item]));
    const placed = new Map<EstimateTemplate, ServiceCategory>();
    const templates = mod.estimateTemplates.flatMap((template): EstimateTemplate[] => {
      const home = placeByName(template.categoryId, template.name, template.description);
      if (!templateInScope(company, template) || (home && !categories.includes(home))) return [];
      const own: EstimateTemplate = {
        ...template,
        id: `${company.id}_${template.id}`,
        // Templates price from the company's book, so a template never disagrees with it.
        lineItems: template.lineItems.map((line) => {
          const priced = priceByName.get(line.name);
          return {
            ...line,
            unitPrice: priced ? priced.unitPrice : localPrice(line.unitPrice, metro.priceFactor),
            unitCost: priced ? priced.unitCost : localPrice(line.unitCost, metro.priceFactor),
          };
        }),
        usageCount: Math.max(1, Math.round(template.usageCount * (0.18 + 0.82 * volume))),
      };
      if (home) placed.set(own, home);
      return [own];
    });

    const quotedBy = assignTemplates(categories, templates, placed);
    const jobTypes: JobTypeRef[] = categories.flatMap((category) =>
      category.jobTypes.map((type) => ({
        type,
        category,
        kind: jobKind(type),
        title: plainTitle(type.name),
        template: quotedBy.get(type),
        demand: signature?.test(type.name) ? SIGNATURE_DEMAND : 1,
      })),
    );

    const config = mod.calculator;
    const services = (config?.services ?? []).flatMap((service): CalcServiceRef[] => {
      if (!calcServiceInScope(company, id, service)) return [];
      // The flow's own category when it names one; otherwise the best match by name among everything the module offers.
      const category = service.categoryId
        ? categories.find((candidate) => candidate.id === service.categoryId)
        : matchCategory(offered, service.name, service.description);
      return category && categories.includes(category) ? [{ service, category, from: cheapest(service, config?.rangePct ?? 0) }] : [];
    });
    const flows = services.map((entry) => entry.service);
    const headline = config ? scopedHeadline(config, categories, scoped) : undefined;

    return [
      {
        id,
        name: mod.name,
        profile,
        categories,
        scoped,
        selling: categories.map((category) => category.name).join(" · "),
        jobTypes,
        maintenance: upkeepFor(profile.maintenance, scoped, jobTypes),
        workflow,
        siteStage: firstSiteStage(workflow),
        priceBook,
        templates,
        calculator:
          config && flows.length > 0
            ? flows.length === config.services.length && headline === config.headline
              ? config
              : { ...config, headline: headline ?? config.headline, services: flows }
            : undefined,
        services,
      },
    ];
  });

  // The first module carries the most work, each further one a little less.
  const raw = built.map((_, index) => 1 / (1 + index * 0.55));
  const total = raw.reduce((sum, weight) => sum + weight, 0);
  return built.map((trade, index) => ({ ...trade, weight: raw[index] / total }));
}

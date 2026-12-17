/**
 * Plumbing — water heaters, drains and sewer, leaks and repiping, fixtures,
 * water treatment and gas lines. Same layout as the HVAC reference module
 * (./hvac.ts), top to bottom:
 *
 *   1. Service catalog     what the company sells (categories → job types)
 *   2. Job workflow        stages, each with the checklist a technician ticks off
 *   3. Price book          flat-rate items; templates and calculator add-ons price from it
 *   4. Estimate templates  rows built from price-book items
 *   5. Calculator          customer-facing questionnaire, one flow per service
 *   6. Module              everything assembled into the IndustryModule
 *
 * Ids are stable slugs prefixed with the module id. Seeded data and saved
 * company settings point at them, so reword labels freely but never rename ids.
 */
import {
  BathIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CameraIcon,
  CircleOffIcon,
  CircleQuestionMarkIcon,
  ClipboardCheckIcon,
  CookingPotIcon,
  CylinderIcon,
  DropletsIcon,
  FlameIcon,
  FuelIcon,
  GaugeIcon,
  HeaterIcon,
  HouseIcon,
  InfinityIcon,
  LeafIcon,
  MoonIcon,
  PackageCheckIcon,
  RecycleIcon,
  RefreshCwIcon,
  ShowerHeadIcon,
  SparklesIcon,
  ToiletIcon,
  Trash2Icon,
  TruckIcon,
  WashingMachineIcon,
  WavesIcon,
  WrenchIcon,
  ZapIcon,
} from "lucide-react";
import type {
  CalcOption,
  CalcPriceEffect,
  CalcService,
  CalculatorConfig,
  EstimateTemplate,
  IndustryModule,
  JobType,
  LineItemKind,
  ModuleId,
  PriceBookItem,
  ServiceCategory,
  WorkflowStage,
} from "@/types";
import { MODULE_TONES } from "./tones";

const MODULE_ID: ModuleId = "plumbing";

/* ── 1. Service catalog ────────────────────────────────────────────────── */

/** One job type: typical crew hours on site and the usual price range. */
const job = (id: string, name: string, typicalHours: number, priceFrom: number, priceTo: number): JobType => ({
  id,
  name,
  typicalHours,
  priceFrom,
  priceTo,
});

/** Category ids in one object, so a price-book item, template or calculator flow can't name a category that doesn't exist. */
const CATEGORY = {
  waterHeaters: "plumbing-water-heaters",
  drains: "plumbing-drains-sewer",
  leaks: "plumbing-leaks-repiping",
  fixtures: "plumbing-fixtures",
  waterTreatment: "plumbing-water-treatment",
  gasLines: "plumbing-gas-lines",
} as const;

const serviceCategories: ServiceCategory[] = [
  {
    id: CATEGORY.waterHeaters,
    name: "Water heaters",
    description: "Tank, tankless and heat pump water heaters, replaced the same day in most homes and brought up to code.",
    jobTypes: [
      job("plumbing-water-heaters-tank", "Tank water heater replacement (gas or electric)", 3, 1700, 2900),
      job("plumbing-water-heaters-tankless", "Tankless gas water heater installation", 7, 3600, 6400),
      job("plumbing-water-heaters-heat-pump", "Heat pump water heater installation", 5, 3300, 5600),
      job("plumbing-water-heaters-repair", "Water heater repair (element, thermostat, gas valve)", 1.5, 180, 650),
      job("plumbing-water-heaters-flush", "Flush and anode rod service", 1, 129, 280),
    ],
  },
  {
    id: CATEGORY.drains,
    name: "Drain cleaning & sewer",
    description: "Clogs cleared with a cable or a water jet, and sewer lines inspected by camera before anyone digs.",
    jobTypes: [
      job("plumbing-drains-sewer-snaking", "Drain clearing (sink, tub or toilet)", 1, 150, 350),
      job("plumbing-drains-sewer-main-line", "Main sewer line clearing", 2, 300, 750),
      job("plumbing-drains-sewer-hydro-jetting", "Hydro-jetting", 3, 550, 1100),
      job("plumbing-drains-sewer-camera", "Sewer camera inspection", 1, 195, 395),
      job("plumbing-drains-sewer-trenchless", "Trenchless sewer repair (lining or pipe bursting)", 10, 4800, 14500),
    ],
  },
  {
    id: CATEGORY.leaks,
    name: "Leak repair & repiping",
    description: "Hidden leaks found without tearing up the house, and failing pipe replaced with PEX or copper.",
    jobTypes: [
      job("plumbing-leaks-repiping-detection", "Electronic leak detection", 2, 225, 495),
      job("plumbing-leaks-repiping-pipe-repair", "Pipe leak repair (copper, PEX or CPVC)", 2, 220, 850),
      job("plumbing-leaks-repiping-slab-leak", "Slab leak repair or reroute", 8, 1800, 4500),
      job("plumbing-leaks-repiping-pex", "Whole-home repipe, PEX", 24, 4800, 11500),
      job("plumbing-leaks-repiping-copper", "Whole-home repipe, copper", 36, 8500, 16500),
    ],
  },
  {
    id: CATEGORY.fixtures,
    name: "Fixtures & faucets",
    description: "Toilets, faucets, disposals and shower valves, supplied by us or installed from what the customer bought.",
    jobTypes: [
      job("plumbing-fixtures-faucet", "Faucet replacement", 1, 220, 650),
      job("plumbing-fixtures-toilet", "Toilet replacement", 1.5, 280, 750),
      job("plumbing-fixtures-disposal", "Garbage disposal replacement", 1, 280, 650),
      job("plumbing-fixtures-shower-valve", "Shower valve and trim replacement", 3, 480, 1100),
      job("plumbing-fixtures-hose-bib", "Frost-free hose bib replacement", 1, 190, 420),
    ],
  },
  {
    id: CATEGORY.waterTreatment,
    name: "Water treatment",
    description: "Softeners and filtration sized from a water test, so the water tastes better and fixtures last longer.",
    jobTypes: [
      job("plumbing-water-treatment-softener", "Whole-home softener installation", 4, 1500, 3200),
      job("plumbing-water-treatment-filtration", "Whole-home filtration system", 3, 1200, 2800),
      job("plumbing-water-treatment-service", "Softener or filter service", 1, 150, 420),
    ],
  },
  {
    id: CATEGORY.gasLines,
    name: "Gas lines",
    description: "New gas runs for appliances, plus leak searches and pressure tests by licensed gas fitters.",
    jobTypes: [
      job("plumbing-gas-lines-appliance", "Gas line for a range, dryer or grill", 3, 450, 1400),
      job("plumbing-gas-lines-repair", "Gas line repair and pressure test", 2.5, 280, 900),
      job("plumbing-gas-lines-upsize", "Gas line upsizing for a generator or range", 5, 900, 2600),
    ],
  },
];

/* ── 2. Job workflow ───────────────────────────────────────────────────── */

const workflow: WorkflowStage[] = [
  {
    id: "plumbing-stage-assessment",
    name: "Site assessment",
    description: "Find the real cause and confirm what the job takes before anything is cut or ordered.",
    checklist: [
      "Locate and test the main water shutoff",
      "Record static water pressure at a hose bib",
      "Photograph existing piping, fixtures and data plates",
      "Run a camera or leak test where the problem calls for one",
    ],
  },
  {
    id: "plumbing-stage-permit",
    name: "Permit & materials",
    description: "Line up the permit, the parts and the utility locates so the crew arrives ready to work.",
    checklist: [
      "Pull the plumbing permit where the work requires one",
      "Confirm fixture, pipe and equipment selections with the customer",
      "Stage materials and call in utility locates for any digging",
    ],
  },
  {
    id: "plumbing-stage-prep",
    name: "Shutoff & removal",
    description: "Protect the home, make the system safe and take out what is being replaced.",
    checklist: [
      "Lay floor protection and isolate the work area",
      "Shut off water, and gas where needed, then drain the lines",
      "Remove old fixtures, piping or equipment",
    ],
  },
  {
    id: "plumbing-stage-rough-in",
    name: "Rough-in & installation",
    description: "Run the new piping and set the equipment to code.",
    checklist: [
      "Run new supply, drain and vent piping to code",
      "Strap and support piping, with nail plates wherever it passes through studs",
      "Set equipment and connect water, gas and venting",
    ],
  },
  {
    id: "plumbing-stage-testing",
    name: "Pressure test & inspection",
    description: "Prove every joint holds before the walls close, and get the inspector's sign-off.",
    checklist: [
      "Pressure test supply lines and record the gauge reading",
      "Fill-test drains and check every joint for leaks",
      "Soap-test gas connections and confirm the flue drafts properly",
      "Meet the inspector and pass the rough-in or final inspection",
    ],
  },
  {
    id: "plumbing-stage-trim-out",
    name: "Trim-out & restoration",
    description: "Set the fixtures, restore water and close up what was opened.",
    checklist: [
      "Set and caulk fixtures, trim and escutcheons",
      "Flush the lines, clean aerators and bleed air from the system",
      "Patch access openings and restore insulation",
    ],
  },
  {
    id: "plumbing-stage-closeout",
    name: "Walkthrough & closeout",
    description: "Hand the work over, finish the paperwork and leave the home clean.",
    checklist: [
      "Show the customer every shutoff and how the new equipment works",
      "Register warranties and upload model and serial photos",
      "Clean up, haul away old materials and collect final payment",
    ],
  },
];

/* ── 3. Price book ─────────────────────────────────────────────────────── */

/** One price-book row. `unitPrice` is what the customer pays per unit, `unitCost` what it costs us (35–55% margin). */
const item = (
  id: string,
  kind: LineItemKind,
  group: string,
  name: string,
  unit: string,
  unitPrice: number,
  unitCost: number,
  description?: string,
): PriceBookItem => ({ id, moduleId: MODULE_ID, kind, group, name, description, unit, unitPrice, unitCost, active: true });

/** Keyed so templates and calculator add-ons can price straight from the book. */
const PRICE = {
  tank: item("plumbing-pb-tank-50-gallon", "equipment", "Water heaters", "50-gallon tank water heater", "ea", 1180, 670, "Gas or electric, with new connectors and a 6-year tank warranty"),
  tankless: item("plumbing-pb-tankless", "equipment", "Water heaters", "Tankless water heater, 199,000 BTU", "ea", 2480, 1450, "Condensing gas unit that runs up to three showers at once"),
  expansionTank: item("plumbing-pb-expansion-tank", "material", "Water heaters", "Thermal expansion tank, 2-gallon", "ea", 225, 108, "Required by code on closed water systems"),
  tanklessKit: item("plumbing-pb-tankless-vent-kit", "material", "Water heaters", "Tankless vent and condensate kit", "ea", 440, 236, "PVC venting, isolation valves and condensate neutralizer"),
  recircPump: item("plumbing-pb-recirculation-pump", "equipment", "Water heaters", "Recirculation pump, installed", "ea", 685, 372, "Timer controlled, hot water at the tap in seconds"),

  plumber: item("plumbing-pb-plumber", "labor", "Labor", "Licensed plumber", "hr", 165, 79, "Service and repair, billed in 15-minute increments"),
  crew: item("plumbing-pb-crew", "labor", "Labor", "Plumbing crew (plumber and apprentice)", "hr", 235, 126, "Installs, repipes and sewer work"),
  serviceCall: item("plumbing-pb-service-call", "labor", "Labor", "Service call and diagnosis", "ea", 89, 43, "Credited toward any approved repair"),

  drainClearing: item("plumbing-pb-drain-clearing", "labor", "Drain & sewer", "Drain clearing, single fixture", "ea", 169, 79, "Cable machine through the trap or a cleanout"),
  mainLine: item("plumbing-pb-main-line-clearing", "labor", "Drain & sewer", "Mainline sewer clearing", "ea", 385, 186, "Through an accessible cleanout, up to 100 feet"),
  hydroJetting: item("plumbing-pb-hydro-jetting", "labor", "Drain & sewer", "Hydro-jetting, main sewer", "ea", 650, 335, "4,000 PSI water jet that scours grease, scale and roots"),
  camera: item("plumbing-pb-camera-inspection", "labor", "Drain & sewer", "Sewer camera inspection", "ea", 225, 106, "Recorded video, with problem spots located and marked"),

  pex: item("plumbing-pb-pex-pipe", "material", "Pipe & fittings", "PEX-A pipe and fittings", "lf", 8, 4, "3/4 and 1/2 in, with expansion fittings"),
  shutoffValve: item("plumbing-pb-shutoff-valve", "material", "Pipe & fittings", "Quarter-turn shutoff valve with supply connector", "ea", 68, 31, "Brass stop and a braided stainless supply line"),
  gasLine: item("plumbing-pb-gas-line", "material", "Gas piping", "Black iron gas line, 10 ft run", "ea", 260, 140, "3/4 in pipe and fittings, threaded and pressure tested"),

  toilet: item("plumbing-pb-toilet", "material", "Fixtures", "Comfort-height toilet, installed", "ea", 465, 246, "Elongated bowl, 1.28 gallons per flush, new wax ring and supply line"),
  kitchenFaucet: item("plumbing-pb-kitchen-faucet", "material", "Fixtures", "Pull-down kitchen faucet, installed", "ea", 385, 204, "Single handle, with new supply lines"),
  disposal: item("plumbing-pb-garbage-disposal", "equipment", "Fixtures", "Garbage disposal, 3/4 HP, installed", "ea", 395, 212, "Sound insulated, wired to the existing switch"),

  softener: item("plumbing-pb-water-softener", "equipment", "Water treatment", "Water softener, 48,000 grain", "ea", 1650, 940, "Metered valve with bypass, sized for up to five people"),
  filtration: item("plumbing-pb-filtration-system", "equipment", "Water treatment", "Carbon filtration system, whole house", "ea", 1380, 780, "Takes out chlorine, sediment and odors where the water enters the house"),

  drywallPatch: item("plumbing-pb-drywall-patch", "other", "Restoration", "Drywall access patch", "ea", 145, 72, "Taped, textured and ready for paint"),

  permit: item("plumbing-pb-permit", "permit", "Permits & fees", "Plumbing permit and inspection", "ea", 195, 122, "Filed with the city, inspection scheduled"),
  haulAway: item("plumbing-pb-haul-away", "other", "Permits & fees", "Haul-away and disposal", "ea", 95, 48, "Old equipment and piping, hauled off and recycled"),
  protectionPlan: item("plumbing-pb-protection-plan", "other", "Service plans", "Plumbing protection plan, 1 year", "ea", 189, 92, "Annual inspection and water heater flush, priority scheduling, 15% off repairs"),
};

/**
 * The items each service category uses on top of the general ones. A company
 * narrowed to some categories only gets the items of the categories it sells.
 * Items listed under no category — labor rates, the service call, permit,
 * haul-away and the protection plan — belong to every job of the trade.
 */
const USED_IN: Record<(typeof CATEGORY)[keyof typeof CATEGORY], PriceBookItem[]> = {
  [CATEGORY.waterHeaters]: [
    PRICE.tank,
    PRICE.tankless,
    PRICE.expansionTank,
    PRICE.tanklessKit,
    PRICE.recircPump,
    PRICE.pex,
    PRICE.shutoffValve,
    PRICE.gasLine,
  ],
  [CATEGORY.drains]: [PRICE.drainClearing, PRICE.mainLine, PRICE.hydroJetting, PRICE.camera],
  // Repipe customers often add a softener while the water is off, so it is offered with the repipe template.
  [CATEGORY.leaks]: [PRICE.recircPump, PRICE.pex, PRICE.shutoffValve, PRICE.drywallPatch, PRICE.softener],
  [CATEGORY.fixtures]: [PRICE.pex, PRICE.shutoffValve, PRICE.toilet, PRICE.kitchenFaucet, PRICE.disposal, PRICE.drywallPatch],
  [CATEGORY.waterTreatment]: [PRICE.pex, PRICE.softener, PRICE.filtration],
  [CATEGORY.gasLines]: [PRICE.gasLine, PRICE.drywallPatch],
};

/** An item's own category, where it is not the first that uses it: the price book files the item under it first. */
const PRIMARY = new Map<PriceBookItem, string>([
  [PRICE.softener, CATEGORY.waterTreatment],
  [PRICE.gasLine, CATEGORY.gasLines],
  [PRICE.pex, CATEGORY.leaks],
  [PRICE.shutoffValve, CATEGORY.fixtures],
]);

const priceBook: PriceBookItem[] = Object.values(PRICE).map((source) => {
  const usedIn = Object.entries(USED_IN).flatMap(([categoryId, items]) => (items.includes(source) ? [categoryId] : []));
  const primary = PRIMARY.get(source);
  const categoryIds = primary && usedIn.includes(primary) ? [primary, ...usedIn.filter((id) => id !== primary)] : usedIn;
  return categoryIds.length > 0 ? { ...source, categoryIds } : source;
});

/* ── 4. Estimate templates ─────────────────────────────────────────────── */

type TemplateLine = EstimateTemplate["lineItems"][number];

/** A template row priced from a price-book item, so templates never drift from the book. */
const line = (source: PriceBookItem, qty: number, optional = false): TemplateLine => ({
  kind: source.kind,
  name: source.name,
  description: source.description,
  qty,
  unit: source.unit,
  unitPrice: source.unitPrice,
  unitCost: source.unitCost,
  ...(optional ? { optional: true } : {}),
});

const estimateTemplates: EstimateTemplate[] = [
  {
    id: "plumbing-tpl-tank-water-heater",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.waterHeaters,
    name: "Tank water heater replacement, 50-gallon",
    description: "Like-for-like 50-gallon tank with new connectors, an expansion tank, permit and haul-away.",
    lineItems: [
      line(PRICE.tank, 1),
      line(PRICE.plumber, 3),
      line(PRICE.expansionTank, 1),
      line(PRICE.permit, 1),
      line(PRICE.haulAway, 1),
      line(PRICE.recircPump, 1, true),
    ],
    scope:
      "Drain and remove the existing water heater and install a new 50-gallon tank water heater in the same location, on the fuel you have today. Includes new water connectors and a shutoff valve, a thermal expansion tank, the plumbing permit and inspection, a safety check of the venting, gas or wiring, and haul-away of the old tank.",
    usageCount: 93,
  },
  {
    id: "plumbing-tpl-tankless-conversion",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.waterHeaters,
    name: "Tankless gas water heater conversion",
    description: "Tank swapped for a condensing tankless unit, with new venting, an upsized gas line and permit.",
    lineItems: [
      line(PRICE.tankless, 1),
      line(PRICE.crew, 7),
      line(PRICE.tanklessKit, 1),
      line(PRICE.gasLine, 2),
      line(PRICE.permit, 1),
      line(PRICE.haulAway, 1),
      line(PRICE.recircPump, 1, true),
    ],
    scope:
      "Remove the existing tank water heater and wall-mount a 199,000 BTU condensing tankless unit. Includes new PVC venting, isolation valves for yearly descaling, a condensate neutralizer, an upsized 3/4-inch gas line, the plumbing permit and inspection, a gas pressure test, and haul-away of the old tank.",
    usageCount: 38,
  },
  {
    id: "plumbing-tpl-repipe-pex",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.leaks,
    name: "PEX repipe, two-bathroom home",
    description: "New hot and cold lines to every fixture, with shutoff valves, wall patches and permit.",
    lineItems: [
      line(PRICE.crew, 16),
      line(PRICE.pex, 360),
      line(PRICE.shutoffValve, 12),
      line(PRICE.drywallPatch, 10),
      line(PRICE.permit, 1),
      line(PRICE.recircPump, 1, true),
      line(PRICE.softener, 1, true),
    ],
    scope:
      "Replace all hot and cold water lines in a two-bathroom home with PEX-A piping, from the main shutoff to every fixture. Includes new quarter-turn shutoff valves and supply lines at each fixture, a pressure test, the plumbing permit and inspection, and drywall patches at every access opening, taped and textured and ready for paint. Water is back on at the end of each work day.",
    usageCount: 17,
  },
  {
    id: "plumbing-tpl-main-line-clearing",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.drains,
    name: "Main line clearing with camera inspection",
    description: "Main sewer line cleared and inspected on video, plus the add-ons customers ask for most.",
    lineItems: [
      line(PRICE.mainLine, 1),
      line(PRICE.camera, 1),
      line(PRICE.hydroJetting, 1, true),
      line(PRICE.drainClearing, 1, true),
      line(PRICE.protectionPlan, 1, true),
    ],
    scope:
      "Clear the main sewer line through an accessible cleanout with a cable machine, then run a camera through the line to confirm it is open and to check for roots, sags or breaks. Includes a recorded video and a written summary of anything we find.",
    usageCount: 176,
  },
];

/* ── 5. Calculator ─────────────────────────────────────────────────────── */

/*
 * Authoring notes (the full set is in ./hvac.ts)
 * - Each service keeps its question ids in one object, so a mistyped `next`
 *   fails to compile. Question ids are unique across the whole module; option
 *   ids only within their question.
 * - Branch with an option's `next`: send one answer to an extra question that
 *   rejoins the main flow (tankless → where it goes), or to its own version of
 *   a step (own fixtures → labor-only prices).
 * - Every flow names the service category it sells (`categoryId`).
 * - The engine names the price lines after each question's `summary`:
 *   "Pipe material — Copper" for single choice, "Home size — 1,800 sq ft" for
 *   numbers, the option label alone for multi choice. Where an answer would
 *   still read oddly on an estimate ("Yes, show me the line"), give the option
 *   a `lineLabel` ("Sewer camera inspection").
 * - A multiplier scales everything priced before it, so question order matters.
 * - Validate with: node scripts/run-ts.mjs scripts/checks/calculator.check.ts
 */

/** Adds a fixed amount. A negative amount is a discount. */
const flat = (amount: number): CalcPriceEffect => ({ type: "flat", amount });

/** Adds `amount` for every unit answered in a number question, e.g. per bathroom. */
const perUnit = (amount: number, unitQuestionId: string): CalcPriceEffect => ({
  type: "per_unit",
  amount,
  unitQuestionId,
});

/** Scales the running subtotal: 1.35 adds 35%. */
const times = (factor: number): CalcPriceEffect => ({ type: "multiplier", factor });

/** Offered on more than one service, so it is written once and priced from the book. */
const recirculationPumpOption: CalcOption = {
  id: "recirculation-pump",
  label: "Hot water recirculation pump",
  description: "Hot water at the tap in seconds instead of minutes",
  icon: RefreshCwIcon,
  badge: "Popular",
  price: flat(PRICE.recircPump.unitPrice),
};

const heater = {
  fuel: "plumbing-heater-fuel",
  type: "plumbing-heater-type",
  electricType: "plumbing-heater-electric-type",
  venting: "plumbing-heater-venting",
  tanklessSpot: "plumbing-heater-tankless-spot",
  household: "plumbing-heater-household",
  extras: "plumbing-heater-extras",
} as const;

const waterHeater: CalcService = {
  id: "plumbing-calc-water-heater",
  name: "Replace my water heater",
  description: "A new tank, tankless or heat pump water heater, installed with the permit and haul-away included.",
  icon: HeaterIcon,
  categoryId: CATEGORY.waterHeaters,
  basePrice: 1900,
  baseLabel: "Water heater replacement, installed",
  duration: "3–8 hours",
  popular: true,
  firstQuestionId: heater.fuel,
  questions: [
    {
      id: heater.fuel,
      type: "single",
      title: "What heats your water today?",
      summary: "Fuel type",
      subtitle: "Check the label on the tank, or look for a gas line and a vent pipe on top.",
      help: "Staying with the fuel you have keeps the install simple and the price down.",
      next: heater.type,
      options: [
        {
          id: "natural-gas",
          label: "Natural gas",
          description: "Fed by a utility gas line and meter",
          icon: FlameIcon,
          badge: "Most common",
        },
        {
          id: "propane",
          label: "Propane",
          description: "From a tank in the yard, so the heater needs propane parts",
          icon: FuelIcon,
          price: flat(120),
        },
        {
          // Branch: electric homes choose between a standard tank and a heat pump instead of tank or tankless.
          id: "electric",
          label: "Electric",
          description: "No gas line or vent pipe, so it costs less to install",
          icon: ZapIcon,
          price: flat(-200),
          next: heater.electricType,
        },
        {
          id: "not-sure",
          label: "I'm not sure",
          description: "We'll price it as natural gas and confirm on site",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      id: heater.type,
      type: "single",
      title: "Tank or tankless?",
      summary: "Water heater type",
      subtitle: "Either one works with the gas service you already have.",
      help: "Tankless costs more up front, lasts about twice as long and never runs out of hot water.",
      next: heater.venting,
      options: [
        {
          id: "tank",
          label: "Standard tank",
          description: "Stores 40 to 75 gallons, the simplest swap",
          icon: CylinderIcon,
          badge: "Most common",
        },
        {
          id: "tankless",
          label: "Tankless",
          description: "Heats water as you use it. Includes the larger gas line and new venting",
          icon: InfinityIcon,
          price: flat(1850),
          next: heater.tanklessSpot,
        },
        {
          id: "not-sure",
          label: "Help me choose",
          description: "We'll price a standard tank and show you both on site",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      // Branch: only electric homes are asked this, then the flow rejoins at household size.
      id: heater.electricType,
      type: "single",
      title: "Which electric water heater?",
      summary: "Water heater type",
      help: "A heat pump model uses about a third of the electricity, and many utilities pay rebates on them.",
      next: heater.household,
      options: [
        {
          id: "standard",
          label: "Standard electric tank",
          description: "Two heating elements, the lowest upfront cost",
          icon: CylinderIcon,
          badge: "Most common",
        },
        {
          id: "heat-pump",
          label: "Heat pump (hybrid)",
          description: "Pulls heat from the air around it, so it needs a garage, basement or large utility room",
          icon: LeafIcon,
          badge: "Rebates available",
          price: flat(1750),
        },
        {
          id: "not-sure",
          label: "Help me choose",
          description: "We'll price a standard tank and show you both on site",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      // Gas tanks only: a fan-assisted (power vent) model costs more than one that drafts on its own.
      id: heater.venting,
      type: "single",
      title: "How is it vented today?",
      summary: "Vent type",
      subtitle: "Look at the pipe leaving the top of the water heater.",
      help: "We match the vent type your home is built for, so the new heater drafts safely.",
      next: heater.household,
      options: [
        {
          id: "metal-flue",
          label: "Metal pipe going up",
          description: "Rises through the roof or into a chimney",
          badge: "Most common",
        },
        {
          id: "power-vent",
          label: "Plastic pipe with a fan",
          description: "A blower on top pushes exhaust out through a side wall",
          lineLabel: "Vent type — Power vent (fan-assisted)",
          price: flat(680),
        },
        { id: "not-sure", label: "Not sure", description: "We'll check during the visit" },
      ],
    },
    {
      // Branch: only tankless buyers are asked this, then the flow rejoins at household size.
      id: heater.tanklessSpot,
      type: "single",
      title: "Where will the tankless unit go?",
      summary: "Tankless location",
      subtitle: "It hangs on a wall and vents straight outside.",
      help: "On an outside wall the vent run is short. Farther inside, the vent has more distance to cover.",
      next: heater.household,
      options: [
        {
          id: "outside-wall",
          label: "On an outside wall",
          description: "A garage, utility room or basement with a wall to the outdoors",
          badge: "Simplest",
        },
        {
          id: "interior",
          label: "In the middle of the home",
          description: "An interior closet or hallway, so the vent runs up through the attic",
          lineLabel: "Extended vent run, interior location",
          price: flat(350),
        },
        { id: "not-sure", label: "Not sure", description: "We'll find the best spot during the visit" },
      ],
    },
    {
      id: heater.household,
      type: "number",
      title: "How many people live in your home?",
      summary: "Household size",
      subtitle: "Count everyone who showers there most days.",
      help: "More people means a bigger tank, or a tankless unit with a higher flow rate.",
      unit: "residents",
      min: 1,
      max: 8,
      step: 1,
      defaultValue: 3,
      pricePerUnit: 75,
      presets: [
        { label: "One or two of us", value: 2 },
        { label: "Family of four", value: 4 },
        { label: "Full house", value: 6 },
      ],
      next: heater.extras,
    },
    {
      id: heater.extras,
      type: "multi",
      title: "Any upgrades while we're there?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the basics.",
      help: "The first two are code items in many cities. We confirm what yours requires before we start.",
      options: [
        {
          id: "expansion-tank",
          label: "Thermal expansion tank",
          description: "Absorbs pressure as the water heats, required when the home has a pressure regulator",
          icon: GaugeIcon,
          price: flat(PRICE.expansionTank.unitPrice),
        },
        {
          id: "drain-pan",
          label: "Drain pan and drain line",
          description: "Catches a leak before it reaches the floor, a must in attics and upstairs closets",
          icon: DropletsIcon,
          price: flat(165),
        },
        recirculationPumpOption,
      ],
    },
  ],
};

const drain = {
  where: "plumbing-drain-where",
  severity: "plumbing-drain-severity",
  cleanout: "plumbing-drain-cleanout",
  camera: "plumbing-drain-camera",
  homeAge: "plumbing-drain-home-age",
  extras: "plumbing-drain-extras",
  timing: "plumbing-drain-timing",
} as const;

const drainClearing: CalcService = {
  id: "plumbing-calc-drain-clearing",
  name: "Fix a clog or slow drain",
  description: "A slow or blocked drain cleared for good, from a single sink to the main sewer line.",
  icon: WavesIcon,
  categoryId: CATEGORY.drains,
  basePrice: PRICE.drainClearing.unitPrice,
  baseLabel: "Drain clearing visit",
  duration: "1–2 hours",
  firstQuestionId: drain.where,
  questions: [
    {
      id: drain.where,
      type: "single",
      title: "Which drain is the problem?",
      summary: "Problem drain",
      subtitle: "Pick the closest match.",
      help: "One slow drain is usually a clog near that fixture. Several at once points to the main sewer line.",
      next: drain.severity,
      options: [
        {
          id: "kitchen",
          label: "Kitchen sink",
          description: "Often grease, food or a jammed disposal",
          icon: CookingPotIcon,
        },
        {
          id: "bathroom",
          label: "Bathroom sink, tub or shower",
          description: "Usually hair and soap buildup",
          icon: BathIcon,
          badge: "Most common",
        },
        {
          id: "toilet",
          label: "Toilet",
          description: "Won't flush, or the water keeps rising",
          icon: ToiletIcon,
        },
        {
          id: "laundry",
          label: "Laundry or floor drain",
          description: "A washer standpipe, utility sink or basement floor drain",
          icon: WashingMachineIcon,
        },
        {
          // Branch: a main line backup is cleared through a cleanout, so it gets its own two questions.
          id: "main-line",
          label: "Several drains at once",
          description: "Or sewage backing up, which points to the main sewer line",
          icon: HouseIcon,
          lineLabel: "Upgrade to main sewer line clearing",
          price: flat(PRICE.mainLine.unitPrice - PRICE.drainClearing.unitPrice),
          next: drain.cleanout,
        },
      ],
    },
    {
      id: drain.severity,
      type: "single",
      title: "How bad is it?",
      summary: "Clog severity",
      help: "A full blockage or a repeat clog takes a longer cable and more passes to clear properly.",
      next: drain.homeAge,
      options: [
        { id: "slow", label: "Draining slowly", description: "Water goes down, just not fast enough" },
        {
          id: "blocked",
          label: "Completely blocked",
          description: "Standing water that won't go down",
          price: flat(30),
        },
        {
          id: "recurring",
          label: "It keeps coming back",
          description: "Cleared before, then clogged again within weeks",
          lineLabel: "Clog severity — Recurring clog",
          price: flat(75),
        },
      ],
    },
    {
      id: drain.cleanout,
      type: "single",
      title: "Is there a sewer cleanout?",
      summary: "Cleanout access",
      subtitle: "A capped pipe about four inches wide, near the foundation, in the garage or in the basement.",
      help: "A cleanout is a direct path into the main line. Without one, we go in through a pulled toilet.",
      next: drain.camera,
      options: [
        { id: "yes", label: "Yes, I've seen it", description: "We go straight in through the cleanout" },
        {
          id: "no",
          label: "No cleanout",
          description: "We pull a toilet to reach the line, then reset it with a new wax ring",
          lineLabel: "Toilet pull and reset for line access",
          price: flat(85),
        },
        { id: "not-sure", label: "Not sure", description: "We'll look for one, and tell you before we pull a toilet" },
      ],
    },
    {
      id: drain.camera,
      type: "single",
      title: "Add a camera inspection?",
      summary: "Camera inspection",
      subtitle: "We run a camera through the line once it is open.",
      help: "Backups that return are usually roots, a sagging pipe or a break. A camera shows which, so you fix the cause once.",
      next: drain.homeAge,
      options: [
        {
          id: "yes",
          label: "Yes, show me the line",
          description: "A recorded video you keep, with problem spots located and marked",
          icon: CameraIcon,
          badge: "Recommended",
          lineLabel: PRICE.camera.name,
          price: flat(PRICE.camera.unitPrice),
        },
        {
          id: "no",
          label: "No, just clear it",
          description: "You can still add the camera on the day",
          icon: CircleOffIcon,
        },
      ],
    },
    {
      id: drain.homeAge,
      type: "number",
      title: "About how old is your home?",
      summary: "Home age",
      subtitle: "Your best guess is fine.",
      help: "Homes built before 1980 often have cast iron or clay drain pipe. Age tells us which cable heads to bring. It doesn't change the price.",
      unit: "years",
      min: 1,
      max: 100,
      step: 1,
      defaultValue: 30,
      presets: [
        { label: "Under 20 years", value: 10 },
        { label: "20 to 45 years", value: 30 },
        { label: "Older than 45", value: 60 },
      ],
      next: drain.extras,
    },
    {
      id: drain.extras,
      type: "multi",
      title: "Add anything while we're there?",
      summary: "Add-ons",
      subtitle: "Optional. Each one saves a separate trip.",
      help: "Two small add-ons that keep a cleared drain from clogging again.",
      next: drain.timing,
      options: [
        {
          id: "enzyme-treatment",
          label: "Enzyme drain treatment",
          description: "A three-month supply that breaks down grease and soap before they build up",
          icon: SparklesIcon,
          price: flat(35),
        },
        {
          id: "plumbing-checkup",
          label: "Whole-home plumbing checkup",
          description: "Water pressure, shutoff valves, water heater and visible pipes, with a written report",
          icon: ClipboardCheckIcon,
          price: flat(39),
        },
      ],
    },
    {
      id: drain.timing,
      type: "single",
      title: "When should we come?",
      summary: "Timing",
      help: "Evening, Saturday and same-day visits carry a small fee to cover overtime.",
      options: [
        {
          id: "next-available",
          label: "Next available weekday",
          description: "Usually within two business days",
          icon: CalendarDaysIcon,
        },
        {
          id: "evening-saturday",
          label: "Evening or Saturday",
          description: "After 5 pm on weekdays, or Saturday morning",
          icon: MoonIcon,
          lineLabel: "Evening or Saturday appointment",
          price: flat(49),
        },
        {
          id: "same-day",
          label: "Today, as soon as possible",
          description: "Priority dispatch for backups and overflowing drains",
          icon: ZapIcon,
          lineLabel: "Same-day priority dispatch",
          price: flat(79),
        },
      ],
    },
  ],
};

const repipe = {
  homeSize: "plumbing-repipe-home-size",
  baths: "plumbing-repipe-baths",
  material: "plumbing-repipe-material",
  stories: "plumbing-repipe-stories",
  walls: "plumbing-repipe-walls",
  wallType: "plumbing-repipe-wall-type",
  extras: "plumbing-repipe-extras",
} as const;

const homeRepipe: CalcService = {
  id: "plumbing-calc-repipe",
  name: "Repipe my home",
  description: "Old galvanized, polybutylene or leaking copper lines replaced with new PEX or copper, wall to wall.",
  icon: WrenchIcon,
  categoryId: CATEGORY.leaks,
  basePrice: 3700,
  baseLabel: "Repipe setup, permit and pressure test",
  duration: "2–4 days",
  firstQuestionId: repipe.homeSize,
  questions: [
    {
      id: repipe.homeSize,
      type: "number",
      title: "How big is your home?",
      summary: "Home size",
      subtitle: "Total square footage. A rough number is fine.",
      help: "Square footage tells us roughly how many feet of pipe the job takes. Homes over 3,000 sq ft are measured and quoted on site.",
      unit: "sq ft",
      min: 800,
      max: 3000,
      step: 50,
      defaultValue: 1800,
      pricePerUnit: 1.2,
      presets: [
        { label: "Condo or townhome", value: 1100 },
        { label: "Average home", value: 1800 },
        { label: "Large home", value: 2600 },
      ],
      next: repipe.baths,
    },
    {
      id: repipe.baths,
      type: "number",
      title: "How many bathrooms?",
      // Not "Bathrooms": the price line reads "Fixture connections — 2 bathrooms", never "Bathrooms — 2 bathrooms".
      summary: "Fixture connections",
      subtitle: "Count a half bath as one.",
      help: "Every bathroom adds fixtures to connect and walls to open.",
      unit: "bathrooms",
      min: 1,
      max: 4,
      step: 1,
      defaultValue: 2,
      pricePerUnit: 350,
      next: repipe.material,
    },
    {
      id: repipe.material,
      type: "single",
      title: "Which pipe material?",
      summary: "Pipe material",
      help: "Both carry long warranties. PEX goes in faster through fewer wall openings, which is why it costs less.",
      next: repipe.stories,
      options: [
        {
          id: "pex",
          label: "PEX",
          description: "Flexible, freeze-tolerant tubing with far fewer joints inside the walls",
          badge: "Most popular",
        },
        {
          id: "copper",
          label: "Copper",
          description: "Type L copper, the traditional choice, with more material and more labor",
          price: times(1.35),
        },
        {
          id: "not-sure",
          label: "Help me choose",
          description: "We'll price PEX and show you both on site",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      id: repipe.stories,
      type: "single",
      title: "How many stories?",
      summary: "Stories",
      help: "Upper floors mean longer vertical runs and more time fishing pipe through finished walls.",
      next: repipe.walls,
      options: [
        { id: "one", label: "One story", description: "Pipes run through the attic or crawlspace" },
        {
          id: "two",
          label: "Two stories",
          description: "Adds the runs between floors",
          lineLabel: "Two-story home, pipe runs between floors",
          price: flat(400),
        },
        {
          id: "three",
          label: "Three stories",
          description: "The longest runs and the most access work",
          lineLabel: "Three-story home, pipe runs between floors",
          price: flat(700),
        },
      ],
    },
    {
      id: repipe.walls,
      type: "single",
      title: "How should we leave the walls?",
      summary: "Wall openings",
      subtitle: "A repipe takes a few small openings behind each bathroom and the kitchen.",
      help: "Patching is priced per bathroom, because that is where most of the openings are.",
      next: repipe.extras,
      options: [
        {
          id: "patched",
          label: "Patched and textured",
          description: "Openings closed, taped and textured, ready for paint",
          badge: "Most popular",
          // Two access patches per bathroom, priced from the book.
          price: perUnit(PRICE.drywallPatch.unitPrice * 2, repipe.baths),
          next: repipe.wallType,
        },
        { id: "open", label: "Leave them open", description: "Your own contractor or painter closes the walls" },
        {
          id: "decide-later",
          label: "Decide later",
          description: "We'll show you the openings first and price the patching then",
        },
      ],
    },
    {
      // Branch: only customers who want the walls patched are asked what the walls are made of.
      id: repipe.wallType,
      type: "single",
      title: "What are your walls made of?",
      summary: "Wall type",
      help: "Plaster takes longer to open cleanly, and longer to patch so the repair disappears.",
      next: repipe.extras,
      options: [
        { id: "drywall", label: "Drywall", description: "Most homes built after 1960", badge: "Most common" },
        {
          id: "plaster",
          label: "Plaster",
          description: "Common in homes built before 1960",
          price: perUnit(90, repipe.baths),
        },
        { id: "not-sure", label: "Not sure", description: "We'll check during the visit" },
      ],
    },
    {
      id: repipe.extras,
      type: "multi",
      title: "Add anything while the water is off?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the basics.",
      help: "With the water off and the walls open, these cost less than a separate visit later.",
      options: [
        {
          id: "pressure-regulator",
          label: "Pressure regulator",
          description: "Keeps high street pressure from wearing out fixtures and appliances",
          icon: GaugeIcon,
          price: flat(395),
        },
        recirculationPumpOption,
      ],
    },
  ],
};

const fixture = {
  supply: "plumbing-fixture-supply",
  items: "plumbing-fixture-items",
  ownItems: "plumbing-fixture-own-items",
  valves: "plumbing-fixture-valves",
  oldFixtures: "plumbing-fixture-old-fixtures",
  timing: "plumbing-fixture-timing",
} as const;

const fixtureInstall: CalcService = {
  id: "plumbing-calc-fixtures",
  name: "Install or replace fixtures",
  description: "Toilets, faucets, disposals and shower trim, supplied by us or installed from what you bought.",
  icon: BathIcon,
  categoryId: CATEGORY.fixtures,
  basePrice: PRICE.serviceCall.unitPrice,
  baseLabel: "Service call and setup",
  duration: "1–3 hours",
  firstQuestionId: fixture.supply,
  questions: [
    {
      id: fixture.supply,
      type: "single",
      title: "Who is supplying the fixtures?",
      summary: "Fixture supply",
      help: "Fixtures we supply carry our parts and labor warranty. With your own, the warranty covers our labor.",
      next: fixture.items,
      options: [
        {
          id: "we-supply",
          label: "Please supply them",
          description: "Pro-grade fixtures, delivered on install day and covered by our warranty",
          icon: TruckIcon,
          badge: "Most popular",
        },
        {
          // Branch: customer-supplied fixtures get their own list with labor-only prices.
          id: "own",
          label: "I already have them",
          description: "We install what you bought, and check the box for missing parts first",
          icon: PackageCheckIcon,
          next: fixture.ownItems,
        },
      ],
    },
    {
      id: fixture.items,
      type: "multi",
      min: 1,
      title: "What should we install?",
      summary: "Fixtures",
      subtitle: "Pick everything you need. Prices include the fixture and the labor.",
      help: "Need two of something? Pick it once and tell us when we call to confirm.",
      next: fixture.valves,
      options: [
        {
          id: "toilet",
          label: "New toilet",
          description: "Comfort height, elongated bowl, with a new wax ring and supply line",
          icon: ToiletIcon,
          price: flat(PRICE.toilet.unitPrice),
        },
        {
          id: "kitchen-faucet",
          label: "New kitchen faucet",
          description: "Single handle with a pull-down sprayer",
          icon: CookingPotIcon,
          price: flat(PRICE.kitchenFaucet.unitPrice),
        },
        {
          id: "bathroom-faucet",
          label: "New bathroom faucet",
          description: "With a matching pop-up drain",
          icon: BathIcon,
          price: flat(265),
        },
        {
          id: "disposal",
          label: "New garbage disposal",
          description: "3/4 horsepower and sound insulated",
          icon: Trash2Icon,
          price: flat(PRICE.disposal.unitPrice),
        },
        {
          id: "shower-trim",
          label: "New shower head and trim",
          description: "Handle, cover plate and shower head, matched to the valve in your wall",
          icon: ShowerHeadIcon,
          price: flat(225),
        },
      ],
    },
    {
      id: fixture.ownItems,
      type: "multi",
      min: 1,
      title: "What are we installing?",
      summary: "Fixtures",
      subtitle: "Pick everything you have ready. Prices cover labor and connection parts.",
      help: "We check each fixture before we start, so a missing part never leaves you without water.",
      next: fixture.valves,
      options: [
        {
          id: "toilet",
          label: "Toilet installation",
          description: "Includes a new wax ring, bolts and supply line",
          icon: ToiletIcon,
          price: flat(185),
        },
        {
          id: "kitchen-faucet",
          label: "Kitchen faucet installation",
          description: "Includes new supply lines",
          icon: CookingPotIcon,
          price: flat(165),
        },
        {
          id: "bathroom-faucet",
          label: "Bathroom faucet installation",
          description: "Includes the pop-up drain and new supply lines",
          icon: BathIcon,
          price: flat(115),
        },
        {
          id: "disposal",
          label: "Garbage disposal installation",
          description: "Wired to your existing switch or outlet",
          icon: Trash2Icon,
          price: flat(145),
        },
        {
          id: "shower-trim",
          label: "Shower head and trim installation",
          description: "The trim has to match the brand of the valve in your wall",
          icon: ShowerHeadIcon,
          price: flat(135),
        },
      ],
    },
    {
      id: fixture.valves,
      type: "number",
      title: "Replace any shutoff valves?",
      // Not "Shutoff valves": the price line reads "Shutoff replacement — 3 valves", never "Shutoff valves — 3 valves".
      summary: "Shutoff replacement",
      subtitle: "The small valves under sinks and behind toilets.",
      help: "Old valves often seize or drip once they are turned. Replacing them while the fixture is out saves a second visit.",
      unit: "valves",
      min: 0,
      max: 4,
      step: 1,
      defaultValue: 0,
      pricePerUnit: PRICE.shutoffValve.unitPrice,
      presets: [
        { label: "None needed", value: 0 },
        { label: "Under one sink", value: 2 },
        { label: "Sink and toilet", value: 3 },
      ],
      next: fixture.oldFixtures,
    },
    {
      id: fixture.oldFixtures,
      type: "single",
      title: "What about the old fixtures?",
      summary: "Old fixtures",
      help: "We recycle metal and porcelain wherever the local facility takes them.",
      next: fixture.timing,
      options: [
        {
          id: "haul-away",
          label: "Haul them away",
          description: "We take the old fixtures and all the packaging with us",
          icon: RecycleIcon,
          lineLabel: "Old fixture haul-away",
          price: flat(45),
        },
        { id: "keep", label: "Leave them with me", description: "We set them wherever you like" },
      ],
    },
    {
      id: fixture.timing,
      type: "single",
      title: "When would you like it done?",
      summary: "Timing",
      help: "Evening and Saturday visits carry a small fee to cover overtime.",
      options: [
        {
          id: "next-available",
          label: "Next available weekday",
          description: "Usually within three business days",
          icon: CalendarDaysIcon,
        },
        {
          id: "evening-saturday",
          label: "Evening or Saturday",
          description: "After 5 pm on weekdays, or Saturday morning",
          icon: MoonIcon,
          lineLabel: "Evening or Saturday appointment",
          price: flat(39),
        },
        {
          id: "flexible",
          label: "I'm flexible",
          description: "Any weekday in the next few weeks works",
          icon: CalendarClockIcon,
        },
      ],
    },
  ],
};

const calculator: CalculatorConfig = {
  moduleId: MODULE_ID,
  headline: "Get a real price for your plumbing project",
  intro:
    "Answer a few quick questions and see your price range right away. No phone call needed. When you're ready, a licensed plumber comes out and confirms it at no charge.",
  services: [waterHeater, drainClearing, homeRepipe, fixtureInstall],
  rangePct: 0.1,
  disclaimer:
    "This is an estimate based on your answers, not a final quote. We confirm your exact price after a free on-site visit, because pipe condition, access and local code can change the scope.",
  published: true,
};

/* ── 6. Module ─────────────────────────────────────────────────────────── */

/** Plumbing: water heaters, drains, repipes and fixtures, with a calculator for the jobs homeowners price most. */
export const plumbing: IndustryModule = {
  id: MODULE_ID,
  name: "Plumbing",
  longName: "Plumbing, drains & water heaters",
  tagline: "Water heaters, drains, repipes and fixture work",
  description:
    "Everything a plumbing contractor needs to quote, schedule and finish the job: a service catalog from water heaters to gas lines, a flat-rate price book, estimate templates, a workflow that runs from diagnosis through pressure test and inspection, and a calculator homeowners can use to price a water heater, a repipe or a drain call themselves.",
  status: "live",
  icon: DropletsIcon,
  tone: MODULE_TONES[MODULE_ID],
  monthlyPrice: 89,
  serviceCategories,
  workflow,
  priceBook,
  estimateTemplates,
  calculator,
  highlights: [
    "Homeowners price a water heater, repipe or drain call online and land in your pipeline as a lead",
    "Flat-rate price book for water heaters, drain and sewer work, pipe, fixtures and permits",
    "Job workflow from diagnosis and permit through pressure test and inspection",
    "Estimate templates for water heaters, tankless conversions, repipes and main line clearing",
    "Water heater flush reminders and review requests sent through GoHighLevel",
  ],
};

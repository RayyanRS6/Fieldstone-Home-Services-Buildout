/**
 * HVAC — the reference industry module. Plumbing, Roofing, Renovation and
 * Electrical follow the same layout, top to bottom:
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
  AirVentIcon,
  CableIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CircleOffIcon,
  CircleQuestionMarkIcon,
  ClipboardCheckIcon,
  DropletsIcon,
  FanIcon,
  FlameIcon,
  FuelIcon,
  MoonIcon,
  PiggyBankIcon,
  PowerOffIcon,
  ShieldCheckIcon,
  SnowflakeIcon,
  SparklesIcon,
  StethoscopeIcon,
  SunIcon,
  SunSnowIcon,
  ThermometerIcon,
  TimerIcon,
  Volume2Icon,
  WifiIcon,
  WindIcon,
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

const MODULE_ID: ModuleId = "hvac";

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
  acInstall: "hvac-ac-install",
  heatingInstall: "hvac-heating-install",
  repair: "hvac-repair",
  maintenance: "hvac-maintenance",
  airQuality: "hvac-air-quality",
  ductwork: "hvac-ductwork",
} as const;

const serviceCategories: ServiceCategory[] = [
  {
    id: CATEGORY.acInstall,
    name: "AC installation & replacement",
    description: "Central air, heat pumps and ductless systems, sized for the home and installed to code.",
    jobTypes: [
      job("hvac-ac-install-central", "Central AC replacement", 8, 5900, 11500),
      job("hvac-ac-install-heat-pump", "Heat pump replacement", 10, 7200, 15500),
      job("hvac-ac-install-full-system", "Full system replacement (AC + furnace)", 14, 9800, 18500),
      job("hvac-ac-install-mini-split", "Ductless mini-split installation", 6, 3800, 12500),
    ],
  },
  {
    id: CATEGORY.heatingInstall,
    name: "Heating installation & replacement",
    description: "Gas and electric furnaces, air handlers and boilers, replaced with every safety check included.",
    jobTypes: [
      job("hvac-heating-install-gas-furnace", "Gas furnace replacement", 7, 3600, 8500),
      job("hvac-heating-install-electric-furnace", "Electric furnace or air handler replacement", 5, 2900, 5600),
      job("hvac-heating-install-boiler", "Boiler replacement", 12, 6500, 12500),
      job("hvac-heating-install-unit-heater", "Garage or shop heater installation", 4, 1800, 3400),
    ],
  },
  {
    id: CATEGORY.repair,
    name: "Repairs & diagnostics",
    description: "No-cool and no-heat calls, diagnosed on site with a firm price before any work starts.",
    jobTypes: [
      job("hvac-repair-diagnostic", "Diagnostic service call", 1, 89, 149),
      job("hvac-repair-ac", "AC repair (capacitor, contactor, fan motor)", 1.5, 180, 650),
      job("hvac-repair-furnace", "Furnace repair (igniter, flame sensor, inducer)", 1.5, 160, 780),
      job("hvac-repair-refrigerant-leak", "Refrigerant leak search and recharge", 3, 350, 1400),
      job("hvac-repair-compressor-coil", "Compressor or coil replacement", 6, 1500, 3400),
    ],
  },
  {
    id: CATEGORY.maintenance,
    name: "Maintenance & tune-ups",
    description: "Seasonal tune-ups and membership plans that keep systems efficient and catch problems early.",
    jobTypes: [
      job("hvac-maintenance-ac-tune-up", "AC tune-up", 1, 89, 149),
      job("hvac-maintenance-furnace-tune-up", "Furnace tune-up and safety check", 1, 89, 149),
      job("hvac-maintenance-membership", "Comfort Club membership (2 visits a year)", 2, 189, 289),
      job("hvac-maintenance-coil-cleaning", "Coil cleaning", 1.5, 79, 380),
    ],
  },
  {
    id: CATEGORY.airQuality,
    name: "Indoor air quality",
    description: "Filtration, purification and humidity control added to the system that is already there.",
    jobTypes: [
      job("hvac-air-quality-media-filter", "Media air cleaner installation", 2, 520, 1100),
      job("hvac-air-quality-uv-purifier", "UV air purifier installation", 1.5, 550, 950),
      job("hvac-air-quality-humidifier", "Whole-home humidifier installation", 3, 700, 1400),
      job("hvac-air-quality-dehumidifier", "Whole-home dehumidifier installation", 5, 1900, 3400),
    ],
  },
  {
    id: CATEGORY.ductwork,
    name: "Ductwork",
    description: "Sealing, repair, replacement and zoning, so every room gets the air it should.",
    jobTypes: [
      job("hvac-ductwork-sealing", "Duct sealing and insulation", 5, 900, 2400),
      job("hvac-ductwork-repair", "Duct repair or added run", 3, 350, 1500),
      job("hvac-ductwork-replacement", "Full duct replacement", 18, 4800, 9800),
      job("hvac-ductwork-zoning", "Zoning system installation", 8, 2200, 4200),
    ],
  },
];

/* ── 2. Job workflow ───────────────────────────────────────────────────── */

const workflow: WorkflowStage[] = [
  {
    id: "hvac-stage-assessment",
    name: "Site assessment",
    description: "Confirm what is there today and what the new system needs before anything is ordered.",
    checklist: [
      "Photograph existing equipment and data plates",
      "Measure equipment clearances and the access path",
      "Inspect ductwork and record static pressure",
      "Check the electrical panel, disconnect and breaker size",
    ],
  },
  {
    id: "hvac-stage-load-calc",
    name: "Load calculation & equipment order",
    description: "Size the system properly, then line up the permit and the equipment.",
    checklist: [
      "Complete the Manual J load calculation",
      "Confirm AHRI-matched equipment and place the order",
      "Pull the mechanical permit",
    ],
  },
  {
    id: "hvac-stage-removal",
    name: "Removal & prep",
    description: "Take the old system out safely and get the site ready for the new one.",
    checklist: [
      "Lay floor protection and shut off power and gas",
      "Recover refrigerant and log the pounds recovered",
      "Remove old equipment and prep the pad or platform",
    ],
  },
  {
    id: "hvac-stage-install",
    name: "Installation",
    description: "Set, connect and seal the new equipment.",
    checklist: [
      "Set the outdoor unit, furnace or air handler, and coil",
      "Braze the line set with nitrogen flowing, then pressure test",
      "Connect electrical, gas, drain and thermostat wiring",
      "Seal duct transitions and install a new filter",
    ],
  },
  {
    id: "hvac-stage-commissioning",
    name: "Startup & commissioning",
    description: "Prove the system performs to spec and record the numbers.",
    checklist: [
      "Pull a vacuum below 500 microns and confirm it holds",
      "Set the refrigerant charge and record superheat and subcooling",
      "Record temperature split and total static pressure",
      "Test safeties, condensate drain and every thermostat mode",
    ],
  },
  {
    id: "hvac-stage-closeout",
    name: "Walkthrough & closeout",
    description: "Hand the system over, finish the paperwork and leave the home clean.",
    checklist: [
      "Walk the customer through the thermostat and filter changes",
      "Register the warranty and upload model and serial photos",
      "Clean up, haul away old equipment and collect final payment",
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
  condenser: item("hvac-pb-condenser-3-ton", "equipment", "Equipment", "3-ton AC condenser, 14.3 SEER2", "ea", 2950, 1790, "Outdoor unit, R-454B, 10-year parts warranty"),
  heatPump: item("hvac-pb-heat-pump-3-ton", "equipment", "Equipment", "3-ton heat pump, 15.2 SEER2", "ea", 3850, 2330, "Outdoor unit that heats and cools, R-454B"),
  coil: item("hvac-pb-evaporator-coil-3-ton", "equipment", "Equipment", "3-ton cased evaporator coil", "ea", 1150, 660, "Matched indoor coil with expansion valve"),
  furnace: item("hvac-pb-furnace-80k", "equipment", "Equipment", "80,000 BTU gas furnace, 96% AFUE", "ea", 2650, 1560, "Two-stage with variable-speed blower"),
  miniSplit: item("hvac-pb-mini-split-12k", "equipment", "Equipment", "12,000 BTU ductless mini-split, single zone", "ea", 2250, 1340, "Outdoor unit, wall-mounted indoor unit and remote"),

  smartThermostat: item("hvac-pb-smart-thermostat", "equipment", "Controls", "Smart Wi-Fi thermostat, installed", "ea", 325, 185, "Includes Wi-Fi setup and an app walkthrough"),
  uvPurifier: item("hvac-pb-uv-purifier", "equipment", "Indoor air quality", "UV-C air purifier, in-duct", "ea", 695, 385, "Mounted in the supply plenum"),

  installCrew: item("hvac-pb-install-crew", "labor", "Labor", "Installation crew (2 technicians)", "hr", 185, 98, "Lead installer and helper"),
  serviceTech: item("hvac-pb-service-tech", "labor", "Labor", "Service technician", "hr", 135, 64, "Repairs, billed in 15-minute increments"),
  diagnostic: item("hvac-pb-diagnostic", "labor", "Labor", "Diagnostic service call", "ea", 89, 42, "Credited toward any approved repair"),
  tuneUp: item("hvac-pb-tune-up", "labor", "Labor", "Seasonal tune-up, 21-point", "ea", 89, 41, "Heating or cooling, one system"),
  coilCleaning: item("hvac-pb-coil-cleaning", "labor", "Labor", "Outdoor coil deep clean", "ea", 79, 37, "Foaming cleaner and rinse"),

  lineSet: item("hvac-pb-line-set", "material", "Materials", "Insulated refrigerant line set", "lf", 19, 10, "3/8 × 3/4 in copper"),
  refrigerant: item("hvac-pb-refrigerant-r454b", "material", "Materials", "R-454B refrigerant", "lb", 95, 54, "Weighed in"),
  condenserPad: item("hvac-pb-condenser-pad", "material", "Materials", "Composite condenser pad", "ea", 145, 72),
  sheetMetal: item("hvac-pb-sheet-metal", "material", "Materials", "Sheet-metal plenum and transition", "ea", 420, 215, "Custom supply and return transitions"),
  flexDuct: item("hvac-pb-flex-duct", "material", "Materials", "R-8 flexible duct, installed", "lf", 17, 9, "Insulated, strapped and sealed"),
  disconnect: item("hvac-pb-disconnect", "material", "Materials", "Electrical disconnect and whip", "ea", 185, 92),
  ventKit: item("hvac-pb-vent-kit", "material", "Materials", "PVC vent and intake kit", "ea", 260, 138, "2 in PVC with concentric termination"),
  condensatePump: item("hvac-pb-condensate-pump", "material", "Materials", "Condensate pump and float switch", "ea", 245, 124),
  filter: item("hvac-pb-filter-merv-11", "material", "Materials", "Pleated filter, MERV 11", "ea", 28, 13),

  permit: item("hvac-pb-permit", "permit", "Permits & fees", "Mechanical permit and inspection", "ea", 285, 180, "Filed with the city, inspection scheduled"),
  disposal: item("hvac-pb-disposal", "other", "Permits & fees", "Old equipment removal and disposal", "ea", 225, 118, "Haul-away, with EPA-compliant refrigerant recovery where needed"),
  membership: item("hvac-pb-comfort-club", "other", "Service plans", "Comfort Club membership, 1 year", "ea", 219, 105, "Two tune-ups, priority scheduling, 15% off repairs"),
};

/**
 * The items each service category uses on top of the general ones. A company
 * narrowed to some categories only gets the items of the categories it sells.
 * Items listed under no category — labor rates, the permit, haul-away, the
 * filter and the thermostat — belong to every job of the trade.
 */
const USED_IN: Record<(typeof CATEGORY)[keyof typeof CATEGORY], PriceBookItem[]> = {
  [CATEGORY.acInstall]: [
    PRICE.condenser,
    PRICE.heatPump,
    PRICE.coil,
    PRICE.furnace,
    PRICE.miniSplit,
    PRICE.uvPurifier,
    PRICE.lineSet,
    PRICE.refrigerant,
    PRICE.condenserPad,
    PRICE.sheetMetal,
    PRICE.disconnect,
    PRICE.ventKit,
    PRICE.condensatePump,
  ],
  [CATEGORY.heatingInstall]: [PRICE.furnace, PRICE.uvPurifier, PRICE.sheetMetal, PRICE.ventKit, PRICE.condensatePump],
  [CATEGORY.repair]: [
    PRICE.coil,
    PRICE.diagnostic,
    PRICE.coilCleaning,
    PRICE.lineSet,
    PRICE.refrigerant,
    PRICE.disconnect,
    PRICE.condensatePump,
  ],
  [CATEGORY.maintenance]: [PRICE.tuneUp, PRICE.coilCleaning, PRICE.membership],
  [CATEGORY.airQuality]: [PRICE.uvPurifier, PRICE.sheetMetal, PRICE.flexDuct, PRICE.condensatePump],
  [CATEGORY.ductwork]: [PRICE.sheetMetal, PRICE.flexDuct],
};

/** An item's own category, where it is not the first that uses it: the price book files the item under it first. */
const PRIMARY = new Map<PriceBookItem, string>([
  [PRICE.furnace, CATEGORY.heatingInstall],
  [PRICE.ventKit, CATEGORY.heatingInstall],
  [PRICE.uvPurifier, CATEGORY.airQuality],
  [PRICE.sheetMetal, CATEGORY.ductwork],
  [PRICE.flexDuct, CATEGORY.ductwork],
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
    id: "hvac-tpl-full-system",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.acInstall,
    name: "Full system replacement, 3-ton",
    description: "Matched 3-ton AC and 96% gas furnace with a new coil, line set, venting and permit.",
    lineItems: [
      line(PRICE.condenser, 1),
      line(PRICE.coil, 1),
      line(PRICE.furnace, 1),
      line(PRICE.installCrew, 14),
      line(PRICE.lineSet, 30),
      line(PRICE.ventKit, 1),
      line(PRICE.sheetMetal, 1),
      line(PRICE.permit, 1),
      line(PRICE.disposal, 1),
    ],
    scope:
      "Remove and dispose of the existing air conditioner, indoor coil and furnace. Install a matched 3-ton, 14.3 SEER2 condenser with a new cased coil and a 96% AFUE two-stage gas furnace. Includes a new refrigerant line set, PVC venting, sheet-metal transitions, electrical and drain connections, the mechanical permit, startup and commissioning, and a walkthrough of your new system.",
    usageCount: 48,
  },
  {
    id: "hvac-tpl-furnace",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.heatingInstall,
    name: "Gas furnace replacement, 96% AFUE",
    description: "80,000 BTU two-stage furnace with new PVC venting and permit.",
    lineItems: [
      line(PRICE.furnace, 1),
      line(PRICE.installCrew, 7),
      line(PRICE.ventKit, 1),
      line(PRICE.sheetMetal, 1),
      line(PRICE.permit, 1),
      line(PRICE.disposal, 1),
      line(PRICE.smartThermostat, 1, true),
    ],
    scope:
      "Replace the existing furnace with an 80,000 BTU, 96% AFUE two-stage gas furnace. Includes new PVC venting and intake, sheet-metal transitions to the existing ductwork, gas and electrical connections, the mechanical permit, combustion safety testing and haul-away of the old unit.",
    usageCount: 61,
  },
  {
    id: "hvac-tpl-mini-split",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.acInstall,
    name: "Single-zone ductless mini-split",
    description: "12,000 BTU wall-mounted heat pump for one room, addition or garage.",
    lineItems: [
      line(PRICE.miniSplit, 1),
      line(PRICE.installCrew, 5),
      line(PRICE.lineSet, 20),
      line(PRICE.condenserPad, 1),
      line(PRICE.disconnect, 1),
      line(PRICE.permit, 1),
      line(PRICE.condensatePump, 1, true),
    ],
    scope:
      "Install one 12,000 BTU ductless heat pump with a wall-mounted indoor unit. Includes the outdoor unit on a composite pad, the refrigerant line set, an electrical disconnect, the mechanical permit, startup and a walkthrough of the remote and filter cleaning.",
    usageCount: 27,
  },
  {
    id: "hvac-tpl-tune-up",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.maintenance,
    name: "Seasonal tune-up",
    description: "21-point tune-up with a new filter, plus the add-ons customers ask for most.",
    lineItems: [
      line(PRICE.tuneUp, 1),
      line(PRICE.filter, 1),
      line(PRICE.coilCleaning, 1, true),
      line(PRICE.smartThermostat, 1, true),
      line(PRICE.membership, 1, true),
    ],
    scope:
      "A 21-point inspection and cleaning of your heating or cooling system: electrical connections, refrigerant pressures, safety controls, drain line and airflow. Includes a new filter and a written report with photos of anything we recommend.",
    usageCount: 212,
  },
];

/* ── 5. Calculator ─────────────────────────────────────────────────────── */

/*
 * Authoring notes
 * - Each service keeps its question ids in one object, so a mistyped `next`
 *   fails to compile. Question ids are unique across the whole module; option
 *   ids only within their question.
 * - Branch with an option's `next`: send one answer to an extra question that
 *   rejoins the main flow (heat pump → backup heat), or skip ahead past
 *   questions that do not apply (electric furnace → home size).
 * - Every flow names the service category it sells (`categoryId`). Its leads
 *   and estimates are filed there, and a company whose scope leaves that
 *   category out never sees the flow.
 * - The engine names the price lines after each question's `summary`:
 *   "Indoor unit location — Attic" for single choice, "Home size — 1,850 sq ft"
 *   for numbers, the option label alone for multi choice. So give every
 *   question a short summary and add-ons labels that stand on their own. Where
 *   an answer would still read oddly on an estimate ("I'm flexible"), give the
 *   option a `lineLabel` ("Flexible scheduling discount").
 * - A multiplier scales everything priced before it, so question order matters.
 * - Validate with: node scripts/run-ts.mjs scripts/checks/calculator.check.ts
 */

/** Adds a fixed amount. A negative amount is a discount. */
const flat = (amount: number): CalcPriceEffect => ({ type: "flat", amount });

/** Adds `amount` for every unit answered in a number question, e.g. per room. */
const perUnit = (amount: number, unitQuestionId: string): CalcPriceEffect => ({
  type: "per_unit",
  amount,
  unitQuestionId,
});

/** Scales the running subtotal: 1.16 adds 16%, 0.97 takes 3% off. */
const times = (factor: number): CalcPriceEffect => ({ type: "multiplier", factor });

/** Offered on more than one service, so it is written once and priced from the book. */
const smartThermostatOption: CalcOption = {
  id: "smart-thermostat",
  label: "Smart thermostat",
  description: "Control it from your phone, installed and set up",
  icon: ThermometerIcon,
  badge: "Popular",
  price: flat(PRICE.smartThermostat.unitPrice),
};

const homeSizePresets = [
  { label: "Condo or townhome", value: 1100 },
  { label: "Average home", value: 1800 },
  { label: "Large home", value: 2600 },
];

const ac = {
  system: "hvac-ac-system",
  backupHeat: "hvac-ac-backup-heat",
  homeSize: "hvac-ac-home-size",
  efficiency: "hvac-ac-efficiency",
  indoorUnit: "hvac-ac-indoor-unit",
  extras: "hvac-ac-extras",
  timing: "hvac-ac-timing",
} as const;

const acReplacement: CalcService = {
  id: "hvac-calc-ac-replacement",
  name: "Replace AC or heat pump",
  description: "A new outdoor unit and indoor coil, sized for your home and installed in a day or two.",
  icon: SnowflakeIcon,
  categoryId: CATEGORY.acInstall,
  basePrice: 5200,
  baseLabel: "New outdoor unit and indoor coil, installed",
  duration: "1–2 days",
  popular: true,
  firstQuestionId: ac.system,
  questions: [
    {
      id: ac.system,
      type: "single",
      title: "What are we replacing?",
      summary: "System type",
      subtitle: "Pick the system you have today.",
      help: "A heat pump both heats and cools, so the equipment costs more than cooling-only AC.",
      next: ac.homeSize,
      options: [
        {
          id: "central-ac",
          label: "Central air conditioner",
          description: "Cooling only, paired with a furnace or air handler",
          icon: SnowflakeIcon,
          badge: "Most common",
        },
        {
          id: "heat-pump",
          label: "Heat pump",
          description: "One system that heats and cools",
          icon: SunSnowIcon,
          price: flat(1200),
          next: ac.backupHeat,
        },
        {
          id: "not-sure",
          label: "I'm not sure",
          description: "We'll price it as central AC and confirm on site",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      // Branch: only heat pump buyers are asked this, then the flow rejoins at home size.
      id: ac.backupHeat,
      type: "single",
      title: "Do you want backup heat?",
      summary: "Backup heat",
      subtitle: "For the few days a year when it drops well below freezing.",
      help: "Heat pumps lose some output in a hard freeze. Backup heat covers the gap.",
      next: ac.homeSize,
      options: [
        {
          id: "none",
          label: "No backup needed",
          description: "Mild winters, or you already have another heat source",
          icon: CircleOffIcon,
        },
        {
          id: "heat-strips",
          label: "Electric heat strips",
          description: "Built into the indoor unit, simple and reliable",
          icon: ZapIcon,
          badge: "Most popular",
          price: flat(400),
        },
        {
          id: "dual-fuel",
          label: "Keep my gas furnace as backup",
          description: "The heat pump runs most days and the furnace takes over in a deep freeze",
          icon: FlameIcon,
          lineLabel: "Backup heat — Dual fuel, existing gas furnace",
          price: flat(350),
        },
      ],
    },
    {
      id: ac.homeSize,
      type: "number",
      title: "How big is your home?",
      summary: "Home size",
      subtitle: "Heated and cooled square footage. A rough number is fine.",
      help: "Square footage tells us roughly what size system you need. Very large homes often need two systems, which we plan with you on site.",
      unit: "sq ft",
      min: 800,
      max: 3200,
      step: 50,
      defaultValue: 1800,
      pricePerUnit: 1.25,
      presets: homeSizePresets,
      next: ac.efficiency,
    },
    {
      id: ac.efficiency,
      type: "single",
      title: "How efficient should it be?",
      summary: "Efficiency",
      subtitle: "Higher efficiency costs more up front and less every month.",
      help: "Many utilities pay rebates on high-efficiency systems. We apply any you qualify for.",
      next: ac.indoorUnit,
      options: [
        {
          id: "standard",
          label: "Standard",
          description: "14–15 SEER2, single-stage, dependable and budget-friendly",
        },
        {
          id: "high",
          label: "High efficiency",
          description: "16–17 SEER2, two-stage, quieter with lower bills",
          badge: "Most popular",
          lineLabel: "Efficiency — 16–17 SEER2, two-stage",
          price: times(1.16),
        },
        {
          id: "premium",
          label: "Top of the line",
          description: "18+ SEER2, variable-speed, the quietest and most even comfort",
          lineLabel: "Efficiency — 18+ SEER2, variable-speed",
          price: times(1.35),
        },
      ],
    },
    {
      id: ac.indoorUnit,
      type: "single",
      title: "Where is the indoor unit?",
      summary: "Indoor unit location",
      subtitle: "That's the furnace or air handler the outdoor unit connects to.",
      help: "Tight spaces take the crew longer and can call for extra safety gear.",
      next: ac.extras,
      options: [
        { id: "closet-garage", label: "Closet or garage", description: "Easy access at floor level" },
        { id: "basement", label: "Basement", description: "Easy access with room to work" },
        { id: "attic", label: "Attic", description: "Tighter access adds some labor", price: flat(300) },
        {
          id: "crawlspace",
          label: "Crawlspace",
          description: "The tightest spot, so it takes the longest",
          price: flat(400),
        },
      ],
    },
    {
      id: ac.extras,
      type: "multi",
      title: "Want to add anything?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the basics.",
      help: "Adding these during the install costs less than a separate visit later.",
      next: ac.timing,
      options: [
        smartThermostatOption,
        {
          id: "uv-purifier",
          label: "UV air purifier",
          description: "Neutralizes mold and bacteria inside the ductwork",
          icon: SparklesIcon,
          price: flat(PRICE.uvPurifier.unitPrice),
        },
        {
          id: "surge-protector",
          label: "Surge protector",
          description: "Shields the new system's electronics from power spikes",
          icon: ShieldCheckIcon,
          price: flat(165),
        },
      ],
    },
    {
      id: ac.timing,
      type: "single",
      title: "When do you need it?",
      summary: "Timing",
      help: "Flexible dates let us plan the crew's week, and we pass that saving on to you.",
      options: [
        {
          id: "asap",
          label: "As soon as possible",
          description: "My system is down or close to it",
          icon: TimerIcon,
        },
        {
          id: "few-weeks",
          label: "In the next few weeks",
          description: "It still runs, but I'd like it done soon",
          icon: CalendarDaysIcon,
        },
        {
          id: "flexible",
          label: "I'm flexible",
          description: "Let us fit you into an open day and take 3% off",
          icon: PiggyBankIcon,
          badge: "Save 3%",
          lineLabel: "Flexible scheduling discount",
          price: times(0.97),
        },
      ],
    },
  ],
};

const furnace = {
  fuel: "hvac-furnace-fuel",
  efficiency: "hvac-furnace-efficiency",
  venting: "hvac-furnace-venting",
  homeSize: "hvac-furnace-home-size",
  extras: "hvac-furnace-extras",
  timing: "hvac-furnace-timing",
} as const;

const furnaceReplacement: CalcService = {
  id: "hvac-calc-furnace-replacement",
  name: "Replace furnace",
  description: "A new furnace matched to your home, with removal, permit and safety checks included.",
  icon: FlameIcon,
  categoryId: CATEGORY.heatingInstall,
  basePrice: 3300,
  baseLabel: "Furnace replacement, permit and safety checks",
  duration: "1 day",
  firstQuestionId: furnace.fuel,
  questions: [
    {
      id: furnace.fuel,
      type: "single",
      title: "What does your furnace run on?",
      summary: "Fuel type",
      help: "Fuel type decides which furnaces fit your home.",
      next: furnace.efficiency,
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
          description: "Includes the propane conversion kit",
          icon: FuelIcon,
          price: flat(220),
        },
        {
          // Skip ahead: electric furnaces have no efficiency tiers or flue to ask about.
          id: "electric",
          label: "Electric",
          description: "No gas line or flue, so it costs less to install",
          icon: ZapIcon,
          price: flat(-450),
          next: furnace.homeSize,
        },
      ],
    },
    {
      id: furnace.efficiency,
      type: "single",
      title: "How efficient should it be?",
      summary: "Efficiency",
      subtitle: "AFUE is the share of fuel that ends up as heat in your home.",
      help: "High-efficiency furnaces often qualify for utility rebates.",
      next: furnace.homeSize,
      options: [
        {
          id: "standard",
          label: "Standard",
          description: "80% AFUE, single-stage, the lowest upfront cost",
        },
        {
          id: "high",
          label: "High efficiency",
          description: "96% AFUE, two-stage, lower gas bills and steadier heat",
          badge: "Most popular",
          lineLabel: "Efficiency — 96% AFUE, two-stage",
          price: flat(1050),
          next: furnace.venting,
        },
        {
          id: "premium",
          label: "Top of the line",
          description: "97%+ AFUE, modulating, the quietest and most even heat",
          lineLabel: "Efficiency — 97%+ AFUE, modulating",
          price: flat(2350),
          next: furnace.venting,
        },
      ],
    },
    {
      // Branch: high-efficiency furnaces vent through plastic pipe, so only they are asked what is there now.
      id: furnace.venting,
      type: "single",
      title: "How is your furnace vented today?",
      summary: "Existing venting",
      subtitle: "Look at the pipe leaving the top or side of the furnace.",
      help: "High-efficiency furnaces vent through plastic pipe. A metal flue means we add new venting and a drain.",
      next: furnace.homeSize,
      options: [
        {
          id: "metal-flue",
          label: "Metal flue pipe",
          description: "Runs up through the roof or into a chimney",
          lineLabel: "New PVC venting and condensate drain",
          price: flat(480),
        },
        { id: "pvc", label: "White plastic pipes", description: "Usually exits through a side wall" },
        { id: "not-sure", label: "Not sure", description: "We'll check during the visit" },
      ],
    },
    {
      id: furnace.homeSize,
      type: "number",
      title: "How big is your home?",
      summary: "Home size",
      subtitle: "Heated square footage. A rough number is fine.",
      help: "Bigger homes need a furnace with more heating capacity.",
      unit: "sq ft",
      min: 800,
      max: 4000,
      step: 50,
      defaultValue: 1800,
      pricePerUnit: 0.45,
      presets: homeSizePresets,
      next: furnace.extras,
    },
    {
      id: furnace.extras,
      type: "multi",
      title: "Want to add anything?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the basics.",
      help: "Adding these during the install costs less than a separate visit later.",
      next: furnace.timing,
      options: [
        smartThermostatOption,
        {
          id: "humidifier",
          label: "Whole-home humidifier",
          description: "Adds moisture in winter so the air feels warmer and less dry",
          icon: DropletsIcon,
          price: flat(780),
        },
        {
          id: "media-air-cleaner",
          label: "Media air cleaner",
          description: "A 4-inch filter that traps fine dust and lasts about six months",
          icon: WindIcon,
          price: flat(520),
        },
      ],
    },
    {
      id: furnace.timing,
      type: "single",
      title: "When do you need it?",
      summary: "Timing",
      help: "Timing doesn't change the price. It tells us how quickly to get a crew to you.",
      options: [
        {
          id: "asap",
          label: "As soon as possible",
          description: "No heat, or the furnace is failing",
          icon: TimerIcon,
        },
        {
          id: "few-weeks",
          label: "In the next few weeks",
          description: "It still runs, but I'd like it done soon",
          icon: CalendarDaysIcon,
        },
        {
          id: "planning",
          label: "Before next winter",
          description: "Just planning ahead for now",
          icon: CalendarClockIcon,
        },
      ],
    },
  ],
};

const split = {
  rooms: "hvac-split-rooms",
  style: "hvac-split-style",
  ceiling: "hvac-split-ceiling",
  model: "hvac-split-model",
  extras: "hvac-split-extras",
  timing: "hvac-split-timing",
} as const;

const miniSplit: CalcService = {
  id: "hvac-calc-mini-split",
  name: "Add a ductless mini-split",
  description: "Heating and cooling for a room, addition or garage, with no ductwork needed.",
  icon: AirVentIcon,
  categoryId: CATEGORY.acInstall,
  basePrice: 1300,
  baseLabel: "Outdoor unit setup, permit and electrical hookup",
  duration: "1–2 days",
  firstQuestionId: split.rooms,
  questions: [
    {
      id: split.rooms,
      type: "number",
      title: "How many rooms need heating or cooling?",
      // Not "Rooms": the price line reads "Indoor units — 3 rooms", never "Rooms — 3 rooms".
      summary: "Indoor units",
      subtitle: "Each room gets its own indoor unit and remote.",
      help: "One outdoor unit can run up to four indoor units. For more rooms, we design the system on site.",
      unit: "rooms",
      min: 1,
      max: 4,
      step: 1,
      defaultValue: 1,
      pricePerUnit: 2900,
      next: split.style,
    },
    {
      id: split.style,
      type: "single",
      title: "What style of indoor unit?",
      summary: "Indoor unit style",
      help: "Wall units cost the least. Floor and ceiling units take more parts and labor in every room.",
      next: split.model,
      options: [
        {
          id: "wall",
          label: "Wall-mounted",
          description: "Sits high on the wall, the most affordable and efficient choice",
          badge: "Most popular",
        },
        {
          id: "floor",
          label: "Floor console",
          description: "Sits low like a radiator, good under windows or sloped ceilings",
          price: perUnit(320, split.rooms),
        },
        {
          id: "cassette",
          label: "Ceiling cassette",
          description: "Recessed into the ceiling so only a slim grille shows",
          price: perUnit(680, split.rooms),
          next: split.ceiling,
        },
      ],
    },
    {
      // Branch: ceiling cassettes need space above the drywall, so only they get this question.
      id: split.ceiling,
      type: "single",
      title: "What is above the ceiling?",
      summary: "Ceiling access",
      help: "Cassettes sit between the ceiling joists. Open attic space above makes the job quicker.",
      next: split.model,
      options: [
        { id: "attic", label: "Open attic", description: "We can work from above" },
        {
          id: "finished",
          label: "Finished room or flat roof",
          description: "We open the ceiling from below and patch the drywall",
          lineLabel: "Ceiling opening and drywall patch",
          price: perUnit(290, split.rooms),
        },
        { id: "not-sure", label: "Not sure", description: "We'll take a look during the visit" },
      ],
    },
    {
      id: split.model,
      type: "single",
      title: "Which model fits your winters?",
      summary: "Model type",
      help: "Standard units lose heating power in a hard freeze. Cold-climate models are built for it.",
      next: split.extras,
      options: [
        {
          id: "standard",
          label: "Standard",
          description: "Great for cooling, and for heating down to about 15°F",
          icon: SunIcon,
        },
        {
          id: "cold-climate",
          label: "Cold-climate",
          description: "Full heating power well below zero, best when this is your main heat",
          icon: SnowflakeIcon,
          price: times(1.18),
        },
      ],
    },
    {
      id: split.extras,
      type: "multi",
      title: "Want to add anything?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the basics.",
      help: "Covers and Wi-Fi are priced per room. The circuit and pump are one-time items.",
      next: split.timing,
      options: [
        {
          id: "line-covers",
          label: "Line-set covers",
          description: "Paintable channels that hide the lines on your outside wall",
          icon: CableIcon,
          price: perUnit(160, split.rooms),
        },
        {
          id: "wifi",
          label: "Wi-Fi control",
          description: "Run every room from your phone",
          icon: WifiIcon,
          price: perUnit(95, split.rooms),
        },
        {
          id: "dedicated-circuit",
          label: "New dedicated circuit",
          description: "Needed when your panel has no spare 240-volt breaker",
          icon: ZapIcon,
          price: flat(480),
        },
        {
          id: "condensate-pump",
          label: "Condensate pump",
          description: "For rooms where the drain line can't slope outside on its own",
          icon: DropletsIcon,
          price: flat(PRICE.condensatePump.unitPrice),
        },
      ],
    },
    {
      id: split.timing,
      type: "single",
      title: "When would you like it installed?",
      summary: "Timing",
      help: "Timing doesn't change the price. It helps us hold the right spot on the schedule.",
      options: [
        {
          id: "asap",
          label: "As soon as possible",
          description: "I need that room comfortable now",
          icon: TimerIcon,
        },
        {
          id: "month",
          label: "Within a month or so",
          description: "I have a date in mind",
          icon: CalendarDaysIcon,
        },
        {
          id: "exploring",
          label: "Just exploring",
          description: "Comparing options and prices for now",
          icon: CalendarClockIcon,
        },
      ],
    },
  ],
};

const visit = {
  need: "hvac-visit-need",
  symptoms: "hvac-visit-symptoms",
  systems: "hvac-visit-systems",
  age: "hvac-visit-age",
  extras: "hvac-visit-extras",
  timing: "hvac-visit-timing",
} as const;

const serviceVisit: CalcService = {
  id: "hvac-calc-service-visit",
  name: "Tune-up or repair visit",
  description: "A seasonal tune-up, or a diagnostic visit when something isn't working right.",
  icon: WrenchIcon,
  // Tune-ups are what most customers book here; a repair call starts with the same visit fee.
  categoryId: CATEGORY.maintenance,
  basePrice: PRICE.tuneUp.unitPrice,
  baseLabel: "Service visit, one system",
  duration: "1–2 hours",
  firstQuestionId: visit.need,
  questions: [
    {
      id: visit.need,
      type: "single",
      // Not "What can we help with?": the estimator's first screen just asked that.
      title: "Tune-up or repair?",
      summary: "Reason for visit",
      help: "The visit fee is the same either way, and it's credited toward any repair you approve.",
      next: visit.systems,
      options: [
        {
          id: "tune-up",
          label: "Seasonal tune-up",
          description: "A 21-point check, cleaning and safety test",
          icon: ClipboardCheckIcon,
          badge: "Most popular",
        },
        {
          id: "repair",
          label: "Something isn't working",
          description: "We find the problem and give you a firm price before any repair",
          icon: StethoscopeIcon,
          next: visit.symptoms,
        },
      ],
    },
    {
      // Branch: repair calls describe the problem first, then rejoin at the system count.
      id: visit.symptoms,
      type: "multi",
      min: 1,
      title: "What is it doing?",
      summary: "Symptoms",
      subtitle: "Pick everything that applies.",
      help: "This helps us send the right technician with the right parts.",
      next: visit.systems,
      options: [
        { id: "not-cooling", label: "Not cooling", icon: SnowflakeIcon },
        { id: "not-heating", label: "Not heating", icon: FlameIcon },
        { id: "weak-airflow", label: "Weak airflow", icon: WindIcon },
        { id: "noise-smell", label: "Strange noise or smell", icon: Volume2Icon },
        { id: "leaking", label: "Leaking water", icon: DropletsIcon },
        { id: "wont-start", label: "Won't turn on", icon: PowerOffIcon },
      ],
    },
    {
      id: visit.systems,
      type: "single",
      title: "How many systems do you have?",
      summary: "Systems",
      subtitle: "Count the thermostats that run separate equipment.",
      help: "Each extra system costs less because we're already there.",
      next: visit.age,
      options: [
        { id: "one", label: "One system", description: "One thermostat and one set of equipment" },
        {
          id: "two",
          label: "Two systems",
          description: "Often one upstairs and one downstairs",
          lineLabel: "Second system, same visit",
          price: flat(69),
        },
        {
          id: "three-plus",
          label: "Three or more",
          description: "We'll confirm the exact count when we call",
          lineLabel: "Additional systems, same visit",
          price: flat(120),
        },
      ],
    },
    {
      id: visit.age,
      type: "number",
      title: "About how old is the equipment?",
      summary: "Equipment age",
      subtitle: "Your best guess is fine.",
      help: "Age tells the technician which parts to bring. It doesn't change the price.",
      unit: "years",
      min: 1,
      max: 30,
      step: 1,
      defaultValue: 10,
      presets: [
        { label: "Under 5 years", value: 3 },
        { label: "About 10", value: 10 },
        { label: "15 or older", value: 18 },
      ],
      next: visit.extras,
    },
    {
      id: visit.extras,
      type: "multi",
      title: "Add anything while we're there?",
      summary: "Add-ons",
      subtitle: "Optional. Each one saves a separate trip.",
      help: "These are the small jobs that prevent most breakdowns.",
      next: visit.timing,
      options: [
        // The labels ask the customer; the estimate lists the work.
        {
          id: "filter",
          label: "Replace the air filter",
          description: "A fresh pleated filter, sized for your system",
          icon: WindIcon,
          lineLabel: "Air filter replacement",
          price: flat(PRICE.filter.unitPrice),
        },
        {
          id: "coil-cleaning",
          label: "Deep-clean the outdoor coil",
          description: "Clears built-up dirt so the system runs cooler and cheaper",
          icon: SparklesIcon,
          lineLabel: PRICE.coilCleaning.name,
          price: flat(PRICE.coilCleaning.unitPrice),
        },
        {
          id: "drain-flush",
          label: "Flush the drain line",
          description: "Prevents clogs and water damage",
          icon: DropletsIcon,
          lineLabel: "Condensate drain line flush",
          price: flat(39),
        },
      ],
    },
    {
      id: visit.timing,
      type: "single",
      title: "When should we come?",
      summary: "Timing",
      help: "Evening, Saturday and same-day visits carry a small fee to cover overtime.",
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
          id: "same-day",
          label: "Today, if possible",
          description: "Priority dispatch for no-heat and no-cool calls",
          icon: ZapIcon,
          lineLabel: "Same-day priority dispatch",
          price: flat(79),
        },
      ],
    },
  ],
};

const calculator: CalculatorConfig = {
  moduleId: MODULE_ID,
  headline: "Get a real price for your heating or cooling project",
  intro:
    "Answer a few quick questions and see your price range right away. No phone call needed. When you're ready, we'll come out and confirm it at no charge.",
  services: [acReplacement, furnaceReplacement, miniSplit, serviceVisit],
  rangePct: 0.1,
  disclaimer:
    "This is an estimate based on your answers, not a final quote. We confirm your exact price after a free in-home visit, because ductwork, electrical and local code can change the scope.",
  published: true,
};

/* ── 6. Module ─────────────────────────────────────────────────────────── */

/** Heating and cooling: the first live industry module and the pattern the others follow. */
export const hvac: IndustryModule = {
  id: MODULE_ID,
  name: "HVAC",
  longName: "Heating, ventilation & air conditioning",
  tagline: "Installs, repairs and tune-ups for heating and cooling",
  description:
    "Everything a heating and cooling contractor needs to quote, schedule and finish the job: a service catalog, a flat-rate price book, estimate templates, an install workflow that runs from load calculation to commissioning, and a calculator homeowners can use to price a new system themselves.",
  status: "live",
  icon: FanIcon,
  tone: MODULE_TONES[MODULE_ID],
  monthlyPrice: 99,
  serviceCategories,
  workflow,
  priceBook,
  estimateTemplates,
  calculator,
  highlights: [
    "Homeowners price a new system online and land in your pipeline as a lead",
    "Flat-rate price book covering equipment, labor, materials and permits",
    "Install workflow from load calculation through startup and commissioning",
    "Estimate templates for replacements, mini-splits and tune-ups",
    "Tune-up reminders and review requests sent through GoHighLevel",
  ],
};

/**
 * Electrical — panels and service changes, EV chargers, lighting, circuits,
 * backup power and safety devices. Same layout as the HVAC reference module
 * (hvac.ts), top to bottom:
 *
 *   1. Service catalog     what the company sells (categories → job types)
 *   2. Job workflow        stages, each with the checklist an electrician ticks off
 *   3. Price book          flat-rate items; templates and calculator add-ons price from it
 *   4. Estimate templates  rows built from price-book items
 *   5. Calculator          customer-facing questionnaire, one flow per service
 *   6. Module              everything assembled into the IndustryModule
 *
 * Ids are stable slugs prefixed with the module id. Seeded data and saved
 * company settings point at them, so reword labels freely but never rename ids.
 */
import {
  ActivityIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CarIcon,
  CircleQuestionMarkIcon,
  CloudRainIcon,
  EvChargerIcon,
  FanIcon,
  FlameIcon,
  HousePlugIcon,
  LampCeilingIcon,
  LampIcon,
  LightbulbIcon,
  MoonIcon,
  PackageIcon,
  PiggyBankIcon,
  PlugIcon,
  RadarIcon,
  RefrigeratorIcon,
  ShieldCheckIcon,
  ShovelIcon,
  SlidersHorizontalIcon,
  SmartphoneIcon,
  SunIcon,
  SunMoonIcon,
  TimerIcon,
  TreesIcon,
  UtilityPoleIcon,
  WarehouseIcon,
  WashingMachineIcon,
  ZapIcon,
} from "lucide-react";
import type {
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

const MODULE_ID: ModuleId = "electrical";

/* ── 1. Service catalog ────────────────────────────────────────────────── */

/** One job type: typical crew hours on site and the usual price range. */
const job = (id: string, name: string, typicalHours: number, priceFrom: number, priceTo: number): JobType => ({
  id,
  name,
  typicalHours,
  priceFrom,
  priceTo,
});

const serviceCategories: ServiceCategory[] = [
  {
    id: "electrical-panel",
    name: "Panel upgrades & service changes",
    description: "More capacity and a safer panel, with the permit and the utility shutoff coordinated for the customer.",
    jobTypes: [
      job("electrical-panel-upgrade-200", "200-amp panel upgrade", 8, 2400, 4600),
      job("electrical-panel-replacement", "Panel replacement (same size)", 6, 1950, 3200),
      job("electrical-panel-upgrade-400", "400-amp service upgrade", 14, 4500, 7500),
      job("electrical-panel-subpanel", "Subpanel installation", 4, 720, 1900),
      job("electrical-panel-mast-meter", "Service mast or meter socket replacement", 5, 640, 1800),
    ],
  },
  {
    id: "electrical-ev",
    name: "EV charger installation",
    description: "Level 2 home charging on a dedicated circuit, sized with a load calculation so the panel is never overloaded.",
    jobTypes: [
      job("electrical-ev-level-2", "Level 2 charger installation", 3, 770, 2400),
      job("electrical-ev-outlet", "240-volt EV outlet (NEMA 14-50)", 2.5, 690, 1700),
      job("electrical-ev-load-management", "Charger with load management", 4, 1450, 3400),
    ],
  },
  {
    id: "electrical-lighting",
    name: "Lighting",
    description: "Recessed lights, fixtures and landscape lighting, wired and switched the way the customer will use them.",
    jobTypes: [
      job("electrical-lighting-recessed", "Recessed lighting", 5, 580, 4800),
      job("electrical-lighting-fixtures", "Fixture or ceiling fan installation", 1.5, 140, 650),
      job("electrical-lighting-landscape", "Landscape lighting", 5, 640, 5200),
      job("electrical-lighting-under-cabinet", "Under-cabinet lighting", 3, 450, 1400),
    ],
  },
  {
    id: "electrical-wiring",
    name: "Rewiring & circuits",
    description: "New circuits where they are needed, faults tracked down, and old knob-and-tube or aluminum wiring made safe.",
    jobTypes: [
      job("electrical-wiring-dedicated-circuit", "Dedicated circuit", 2.5, 310, 1500),
      job("electrical-wiring-outlets", "Outlet or switch installation", 1, 185, 480),
      job("electrical-wiring-troubleshooting", "Troubleshooting and repair", 1.5, 119, 650),
      job("electrical-wiring-knob-and-tube", "Knob-and-tube rewire", 60, 8500, 24000),
      job("electrical-wiring-aluminum", "Aluminum wiring remediation", 16, 2400, 6500),
    ],
  },
  {
    id: "electrical-backup",
    name: "Generators & backup power",
    description: "From a portable generator hookup to a standby system that starts on its own when the power goes out.",
    jobTypes: [
      job("electrical-backup-interlock", "Portable generator inlet and interlock", 3, 890, 1600),
      job("electrical-backup-transfer-switch", "Generator transfer switch", 5, 1200, 2600),
      job("electrical-backup-standby", "Whole-home standby generator", 16, 9800, 18500),
      job("electrical-backup-maintenance", "Standby generator maintenance", 1.5, 220, 420),
    ],
  },
  {
    id: "electrical-safety",
    name: "Smart home & safety",
    description: "Detectors, surge protection and shock protection that guard the home and everyone in it.",
    jobTypes: [
      job("electrical-safety-smoke-co", "Hardwired smoke and CO detectors", 3, 345, 1200),
      job("electrical-safety-surge", "Whole-home surge protection", 1, 365, 520),
      job("electrical-safety-gfci-afci", "GFCI and AFCI protection upgrade", 2, 190, 950),
      job("electrical-safety-smart-switches", "Smart switches and dimmers", 2, 170, 1400),
      job("electrical-safety-inspection", "Electrical safety inspection", 1.5, 119, 289),
    ],
  },
];

/** The category ids above, for filing price-book items, templates and calculator flows under them. */
const CATEGORY = {
  panel: "electrical-panel",
  ev: "electrical-ev",
  lighting: "electrical-lighting",
  wiring: "electrical-wiring",
  backup: "electrical-backup",
  safety: "electrical-safety",
} as const;

/* ── 2. Job workflow ───────────────────────────────────────────────────── */

const workflow: WorkflowStage[] = [
  {
    id: "electrical-stage-assessment",
    name: "Site assessment & load calculation",
    description: "Confirm what the service can carry and where new wiring will run before anything is ordered.",
    checklist: [
      "Photograph the panel, meter and service entrance",
      "Complete the load calculation for the new equipment",
      "Check grounding, bonding and the wiring types in use",
      "Agree on the wiring route and device locations with the customer",
    ],
  },
  {
    id: "electrical-stage-permit",
    name: "Permit & utility coordination",
    description: "Get the paperwork and the power company lined up so the job day has no surprises.",
    checklist: [
      "Pull the electrical permit",
      "Schedule the utility disconnect and reconnect when the service is affected",
      "Order the panel, breakers and materials",
    ],
  },
  {
    id: "electrical-stage-rough-in",
    name: "Rough-in",
    description: "Make it safe, then run everything that will end up behind the walls.",
    checklist: [
      "Lock out the circuit or service and verify it is dead",
      "Mount boxes, panels and equipment",
      "Pull, staple and label each cable run",
      "Install grounding electrodes and bonding jumpers",
    ],
  },
  {
    id: "electrical-stage-rough-inspection",
    name: "Rough-in inspection",
    description: "Have the inspector sign off on the wiring while it can still be seen.",
    checklist: [
      "Leave boxes open and wiring visible for the inspector",
      "Meet the inspector and correct any notes",
      "Record the rough-in approval on the permit card",
    ],
  },
  {
    id: "electrical-stage-trim-out",
    name: "Devices & trim-out",
    description: "Terminate, install and label everything the customer will use.",
    checklist: [
      "Land conductors and torque every lug to spec",
      "Install devices, fixtures and cover plates",
      "Label each circuit in the panel directory",
    ],
  },
  {
    id: "electrical-stage-final",
    name: "Testing & final inspection",
    description: "Prove every circuit works and protects the way it should, then close the permit.",
    checklist: [
      "Energize and test every circuit, GFCI and AFCI",
      "Check voltage and load balance across both legs",
      "Pass the final inspection and close the permit",
    ],
  },
  {
    id: "electrical-stage-closeout",
    name: "Walkthrough & closeout",
    description: "Show the customer what changed, finish the paperwork and leave the home clean.",
    checklist: [
      "Walk the customer through the panel and each new device",
      "Upload panel, label and permit photos",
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
  panel200: item("electrical-pb-panel-200a", "equipment", "Panels & service", "200-amp main panel, 40-space", "ea", 1150, 690, "With main breaker and branch breakers"),
  subpanel: item("electrical-pb-subpanel-100a", "equipment", "Panels & service", "100-amp subpanel, installed", "ea", 720, 420, "Fed from the main panel, with room for 12 circuits"),
  serviceMast: item("electrical-pb-service-mast", "equipment", "Panels & service", "Service mast, weatherhead and cable", "ea", 640, 365, "2 in rigid mast with roof flashing"),
  meterSocket: item("electrical-pb-meter-socket-200a", "equipment", "Panels & service", "200-amp meter socket", "ea", 480, 275, "Utility-approved, replaced along with an undersized service"),

  evCharger: item("electrical-pb-ev-charger-48a", "equipment", "EV charging", "48-amp Level 2 charger", "ea", 590, 360, "Wi-Fi enabled, with a 25 ft cable"),
  loadManager: item("electrical-pb-load-manager", "equipment", "EV charging", "Load management device", "ea", 680, 410, "Pauses charging when the home nears its limit"),
  evWire: item("electrical-pb-ev-circuit-wire", "material", "EV charging", "6-gauge copper circuit in conduit", "lf", 12, 7, "Sized for a 60-amp charger circuit"),

  standby: item("electrical-pb-standby-generator-22kw", "equipment", "Backup power", "22 kW standby generator", "ea", 7900, 5050, "Air-cooled, with a 200-amp automatic transfer switch"),
  interlock: item("electrical-pb-generator-interlock", "equipment", "Backup power", "Generator inlet and interlock kit", "ea", 690, 390, "30-amp inlet box and a panel interlock"),
  transferSwitch: item("electrical-pb-transfer-switch", "equipment", "Backup power", "Manual transfer switch, 10-circuit", "ea", 890, 520, "Runs ten chosen circuits from a portable generator, with a 30-amp inlet box"),

  recessed: item("electrical-pb-recessed-downlight", "equipment", "Lighting", "Recessed LED downlight, installed", "ea", 165, 80, "6 in slim wafer, dimmable"),
  landscape: item("electrical-pb-landscape-spotlight", "equipment", "Lighting", "Low-voltage landscape spotlight, installed", "ea", 195, 100, "Brass spot or path light, with cable and its share of the transformer"),
  underCabinet: item("electrical-pb-under-cabinet-light", "equipment", "Lighting", "Under-cabinet LED light bar, installed", "ea", 165, 80, "Hardwired and dimmable, up to 24 in, linked to a wall switch"),

  outlet: item("electrical-pb-outlet", "material", "Devices", "Standard outlet, installed", "ea", 185, 85, "Tamper-resistant, added to a nearby circuit"),
  outdoorGfci: item("electrical-pb-outdoor-gfci", "material", "Devices", "Outdoor GFCI outlet, installed", "ea", 245, 120, "Weatherproof box with an in-use cover"),
  dimmer: item("electrical-pb-dimmer", "material", "Devices", "LED dimmer, installed", "ea", 85, 42),
  smartSwitch: item("electrical-pb-smart-switch", "material", "Devices", "Smart switch or dimmer, installed", "ea", 140, 70, "Wi-Fi, with app schedules and voice control"),

  surge: item("electrical-pb-surge-protector", "equipment", "Safety & protection", "Whole-home surge protector", "ea", 365, 190, "Type 2, mounted at the panel"),
  smokeCo: item("electrical-pb-smoke-co-detector", "equipment", "Safety & protection", "Hardwired smoke and CO detector", "ea", 115, 55, "Interconnected, with a sealed 10-year backup battery"),
  afciBreaker: item("electrical-pb-afci-breaker", "material", "Safety & protection", "AFCI/GFCI dual-function breaker", "ea", 70, 39, "Arc-fault and ground-fault protection in one breaker"),

  electrician: item("electrical-pb-electrician", "labor", "Labor", "Licensed electrician", "hr", 125, 62, "Billed in 15-minute increments"),
  crew: item("electrical-pb-crew", "labor", "Labor", "Electrical crew (electrician and apprentice)", "hr", 185, 98, "Panel, service and rewiring work"),
  troubleshooting: item("electrical-pb-troubleshooting", "labor", "Labor", "Troubleshooting and diagnostic call", "ea", 119, 55, "First hour on site, credited toward the repair"),
  circuit120: item("electrical-pb-circuit-20a", "labor", "Labor", "Dedicated 20-amp circuit", "ea", 310, 150, "Up to 40 ft of cable, a breaker and one outlet"),
  circuit240: item("electrical-pb-circuit-240v", "labor", "Labor", "Dedicated 240-volt circuit", "ea", 460, 235, "30 to 50 amps, with breaker and receptacle"),
  fixtureInstall: item("electrical-pb-fixture-install", "labor", "Labor", "Fixture or ceiling fan installation", "ea", 140, 66, "Customer-supplied fixture on an existing box"),
  safetyInspection: item("electrical-pb-safety-inspection", "labor", "Labor", "Electrical safety inspection", "ea", 195, 92, "Panel, grounding, outlets and detectors checked, with a written report"),
  generatorService: item("electrical-pb-generator-maintenance", "labor", "Labor", "Standby generator maintenance", "ea", 295, 138, "Oil, filter, spark plugs and battery test, then a run under load"),

  permit: item("electrical-pb-permit", "permit", "Permits & fees", "Electrical permit and inspections", "ea", 245, 155, "Filed with the city, inspections scheduled"),
  utility: item("electrical-pb-utility-coordination", "other", "Permits & fees", "Utility disconnect and reconnect", "ea", 180, 95, "Shutoff and reconnection scheduled with the power company"),
};

/**
 * The service categories that use each item, so a company narrowed to some of
 * them still has a price book that covers its work. "general" items go with
 * every job of the trade — labor rates, the diagnostic call and the permit —
 * and carry none.
 */
const USED_BY: Record<keyof typeof PRICE, string[] | "general"> = {
  panel200: [CATEGORY.panel],
  // More breaker space: for a panel job, a charger or new circuits on a full panel, or a generator's essential circuits.
  subpanel: [CATEGORY.panel, CATEGORY.ev, CATEGORY.wiring, CATEGORY.backup],
  serviceMast: [CATEGORY.panel],
  meterSocket: [CATEGORY.panel],
  evCharger: [CATEGORY.ev],
  loadManager: [CATEGORY.ev],
  evWire: [CATEGORY.ev],
  standby: [CATEGORY.backup],
  interlock: [CATEGORY.backup],
  transferSwitch: [CATEGORY.backup],
  recessed: [CATEGORY.lighting],
  landscape: [CATEGORY.lighting],
  underCabinet: [CATEGORY.lighting],
  outlet: [CATEGORY.wiring],
  // Landscape lighting plugs into one, and the safety upgrade adds them outdoors.
  outdoorGfci: [CATEGORY.wiring, CATEGORY.lighting, CATEGORY.safety],
  // Switches are lighting, wiring and smart-home work alike.
  dimmer: [CATEGORY.lighting, CATEGORY.wiring, CATEGORY.safety],
  smartSwitch: [CATEGORY.lighting, CATEGORY.wiring, CATEGORY.safety],
  // Added with a new panel or a generator, and sold on its own.
  surge: [CATEGORY.safety, CATEGORY.panel, CATEGORY.backup],
  // A rewire brings detectors up to code, and a standby generator calls for CO alarms.
  smokeCo: [CATEGORY.safety, CATEGORY.wiring, CATEGORY.backup],
  // Code asks for arc-fault protection on new and extended circuits.
  afciBreaker: [CATEGORY.safety, CATEGORY.panel, CATEGORY.wiring],
  electrician: "general",
  crew: "general",
  troubleshooting: "general",
  circuit120: [CATEGORY.wiring],
  // The NEMA 14-50 outlet for an EV travel cord is a 240-volt circuit.
  circuit240: [CATEGORY.wiring, CATEGORY.ev],
  fixtureInstall: [CATEGORY.lighting],
  safetyInspection: [CATEGORY.safety],
  generatorService: [CATEGORY.backup],
  permit: "general",
  // Only service work needs the power company: panels and generator hookups.
  utility: [CATEGORY.panel, CATEGORY.backup],
};

const priceBook: PriceBookItem[] = Object.entries(PRICE).map(([key, entry]) => {
  const usedBy = USED_BY[key as keyof typeof PRICE];
  return usedBy === "general" ? entry : { ...entry, categoryIds: usedBy };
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
    id: "electrical-tpl-panel-200a",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.panel,
    name: "200-amp panel upgrade",
    description: "New 40-space panel with the permit and utility shutoff, plus the protection customers add most.",
    lineItems: [
      line(PRICE.panel200, 1),
      line(PRICE.crew, 6),
      line(PRICE.permit, 1),
      line(PRICE.utility, 1),
      line(PRICE.surge, 1, true),
      line(PRICE.afciBreaker, 8, true),
    ],
    scope:
      "Replace the existing electrical panel with a new 200-amp, 40-space main panel. Includes moving every circuit to a new breaker, bringing the grounding and bonding up to current code, a labeled circuit directory, the electrical permit and inspection, and coordinating the shutoff and reconnection with your utility. Power is typically off for six to eight hours.",
    usageCount: 86,
  },
  {
    id: "electrical-tpl-ev-charger",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.ev,
    name: "Level 2 EV charger installation",
    description: "48-amp charger on a dedicated 60-amp circuit, up to 30 feet from the panel.",
    lineItems: [
      line(PRICE.evCharger, 1),
      line(PRICE.evWire, 30),
      line(PRICE.electrician, 3),
      line(PRICE.permit, 1),
      line(PRICE.loadManager, 1, true),
    ],
    scope:
      "Install a 48-amp, Wi-Fi enabled Level 2 charger on a dedicated 60-amp circuit, with copper wiring in conduit from your panel. Includes a load calculation to confirm the panel can carry it, the breaker, mounting and setup in the charger's app, and the electrical permit and inspection. If the calculation shows the panel is near its limit, the optional load management device avoids a panel upgrade.",
    usageCount: 64,
  },
  {
    id: "electrical-tpl-recessed-lighting",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.lighting,
    name: "Recessed lights, set of 8 with dimmers",
    description: "Eight slim LED downlights on two dimmers for a kitchen or living room.",
    lineItems: [
      line(PRICE.recessed, 8),
      line(PRICE.dimmer, 2),
      line(PRICE.electrician, 2),
      line(PRICE.permit, 1),
      line(PRICE.fixtureInstall, 1, true),
    ],
    scope:
      "Lay out and install slim LED recessed lights, wired in zones with an LED-rated dimmer on each. Includes cutting in each light, running cable from the existing switch location, patching any access holes ready for paint, and the electrical permit. The color temperature is selectable from 2700K to 5000K, so you choose the look once they are up.",
    usageCount: 71,
  },
  {
    id: "electrical-tpl-standby-generator",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.backup,
    name: "Whole-home standby generator, 22 kW",
    description: "Air-cooled standby generator with an automatic transfer switch, permitted and tested under load.",
    lineItems: [
      line(PRICE.standby, 1),
      line(PRICE.crew, 16),
      line(PRICE.permit, 1),
      line(PRICE.utility, 1),
      line(PRICE.surge, 1, true),
      line(PRICE.smokeCo, 2, true),
    ],
    scope:
      "Install a 22 kW air-cooled standby generator on a prepared pad, with a 200-amp automatic transfer switch at the service entrance. Includes the electrical connections, startup, a simulated outage test under load, the electrical permit and inspection, and coordinating the shutoff with your utility. The gas connection is made by your plumber or gas utility and is quoted separately.",
    usageCount: 12,
  },
];

/* ── 5. Calculator ─────────────────────────────────────────────────────── */

/*
 * Authoring notes (hvac.ts has the full set)
 * - Each service keeps its question ids in one object, so a mistyped `next`
 *   fails to compile. Question ids are unique across the whole module; option
 *   ids only within their question.
 * - The engine names the price lines with each question's `summary`: "Panel
 *   size — 200 amps" for single choice, "Wire run from panel — 25 ft" for a
 *   priced number, the option label alone for multi choice. An option's
 *   `lineLabel` replaces that where its wording would read oddly on an
 *   estimate ("I'm flexible" → "Flexible scheduling discount").
 * - A multiplier scales everything priced before it, so question order matters.
 * - A per-unit option can point at a number question asked later on the same
 *   path: lighting is priced per fixture on the type question, and the line
 *   fills in once the count is answered.
 * - Validate with: node scripts/run-ts.mjs scripts/checks/calculator.check.ts
 */

/** Adds a fixed amount. A negative amount is a discount. */
const flat = (amount: number): CalcPriceEffect => ({ type: "flat", amount });

/** Adds `amount` for every unit answered in a number question, e.g. per fixture. */
const perUnit = (amount: number, unitQuestionId: string): CalcPriceEffect => ({
  type: "per_unit",
  amount,
  unitQuestionId,
});

/** Scales the running subtotal: 1.1 adds 10%, 0.97 takes 3% off. */
const times = (factor: number): CalcPriceEffect => ({ type: "multiplier", factor });

const panel = {
  current: "electrical-panel-current",
  target: "electrical-panel-target",
  service: "electrical-panel-service",
  mast: "electrical-panel-mast",
  meter: "electrical-panel-meter",
  extras: "electrical-panel-extras",
  timing: "electrical-panel-timing",
} as const;

const panelUpgrade: CalcService = {
  id: "electrical-calc-panel-upgrade",
  name: "Upgrade my electrical panel",
  description: "More capacity and modern breakers, with the permit and utility shutoff handled for you.",
  icon: HousePlugIcon,
  categoryId: CATEGORY.panel,
  basePrice: 2150,
  baseLabel: "New main panel, permit and utility coordination",
  duration: "1 day",
  firstQuestionId: panel.current,
  questions: [
    {
      id: panel.current,
      type: "single",
      title: "What do you have today?",
      summary: "Current service",
      subtitle: "The number on the main breaker is the size of your service.",
      help: "Older, smaller services usually need a new meter socket and service cable along with the panel.",
      next: panel.target,
      options: [
        {
          id: "fuse-60",
          label: "Fuse box or 60 amps",
          description: "Common in homes built before 1960",
          price: flat(380),
        },
        {
          id: "100",
          label: "100 amps",
          description: "Common in homes from the 1960s through the 1990s",
          badge: "Most common",
        },
        {
          id: "150-200",
          label: "150 or 200 amps",
          description: "Enough power, but the panel is full, recalled or worn out",
        },
        { id: "not-sure", label: "I'm not sure", description: "We'll read the main breaker when we visit" },
      ],
    },
    {
      id: panel.target,
      type: "single",
      title: "What size do you want?",
      summary: "Panel size",
      help: "200 amps covers most homes, including an EV charger or heat pump. 400 amps suits large homes that run several at once.",
      next: panel.service,
      options: [
        {
          id: "150",
          label: "150 amps",
          description: "Enough for a smaller home with gas heat and gas cooking",
        },
        {
          id: "200",
          label: "200 amps",
          description: "The modern standard, with room to grow",
          badge: "Most popular",
          price: flat(500),
        },
        {
          id: "400",
          label: "400 amps",
          description: "Two 200-amp panels for large homes, workshops and multiple EVs",
          price: flat(2400),
        },
      ],
    },
    {
      id: panel.service,
      type: "single",
      title: "How does power reach your home?",
      summary: "Service entrance",
      subtitle: "Look at where the utility's wires meet the house.",
      help: "Overhead and underground services use different parts between the utility and your panel.",
      next: panel.extras,
      options: [
        {
          id: "overhead",
          label: "Overhead wires",
          description: "Lines run from a pole to a mast on the roof or wall",
          icon: UtilityPoleIcon,
          next: panel.mast,
        },
        {
          id: "underground",
          label: "Underground",
          description: "No visible wires, and the meter is fed from below",
          icon: ShovelIcon,
          next: panel.meter,
        },
        {
          id: "not-sure",
          label: "Not sure",
          description: "We'll confirm it during the visit",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      // Branch: overhead services are asked about the mast, then rejoin at the add-ons.
      id: panel.mast,
      type: "single",
      title: "What shape is the mast in?",
      summary: "Mast condition",
      subtitle: "That's the pipe the overhead wires attach to.",
      help: "The utility will not reconnect power to a mast that is bent, rusted or too short.",
      next: panel.extras,
      options: [
        { id: "good", label: "Straight and solid", description: "No rust, and it stands well clear of the roof" },
        {
          id: "worn",
          label: "Rusted, bent or loose",
          description: "We replace the mast, weatherhead and service cable",
          lineLabel: PRICE.serviceMast.name,
          price: flat(PRICE.serviceMast.unitPrice),
        },
        { id: "not-sure", label: "Not sure", description: "We'll inspect it during the visit" },
      ],
    },
    {
      // Branch: underground services are asked where the meter sits, then rejoin at the add-ons.
      id: panel.meter,
      type: "single",
      title: "Where is the meter?",
      summary: "Meter location",
      help: "A meter set away from the house needs a heavier feeder pulled through the buried conduit to reach the new panel.",
      next: panel.extras,
      options: [
        { id: "on-house", label: "On the house", description: "On an outside wall, close to the panel" },
        {
          id: "detached",
          label: "On a pedestal or pole",
          description: "Set apart from the house, often near the driveway or lot line",
          lineLabel: "Underground feeder from a detached meter",
          price: flat(680),
        },
        { id: "not-sure", label: "Not sure", description: "We'll trace it during the visit" },
      ],
    },
    {
      id: panel.extras,
      type: "multi",
      title: "Want to add protection?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the panel.",
      help: "These go in fastest while the panel is open and the power is already off.",
      next: panel.timing,
      options: [
        {
          id: "surge",
          label: "Whole-home surge protector",
          description: "Shields appliances and electronics from spikes on the line",
          icon: ShieldCheckIcon,
          badge: "Popular",
          price: flat(PRICE.surge.unitPrice),
        },
        {
          id: "arc-fault",
          label: "Arc-fault breakers",
          description: "AFCI protection on eight circuits, the best defense against wiring fires",
          icon: FlameIcon,
          lineLabel: "Arc-fault breakers, 8 circuits",
          price: flat(8 * PRICE.afciBreaker.unitPrice),
        },
        {
          id: "energy-monitor",
          label: "Energy monitor",
          description: "See what each circuit uses from your phone",
          icon: ActivityIcon,
          price: flat(290),
        },
      ],
    },
    {
      id: panel.timing,
      type: "single",
      title: "How soon do you need it?",
      summary: "Timing",
      help: "Timing doesn't change the price. The utility shutoff is booked about a week out, and urgent jobs go to the front of the line.",
      options: [
        {
          id: "urgent",
          label: "As soon as possible",
          description: "Breakers trip, lights flicker or the panel feels warm",
          icon: TimerIcon,
        },
        {
          id: "few-weeks",
          label: "In the next few weeks",
          description: "It works for now, but I want it done",
          icon: CalendarDaysIcon,
        },
        {
          id: "planning",
          label: "Planning ahead",
          description: "Getting ready for an EV, a heat pump or a remodel",
          icon: CalendarClockIcon,
        },
      ],
    },
  ],
};

const ev = {
  charger: "electrical-ev-charger",
  distance: "electrical-ev-distance",
  capacity: "electrical-ev-capacity",
  solution: "electrical-ev-solution",
  location: "electrical-ev-location",
  timing: "electrical-ev-timing",
} as const;

const evCharger: CalcService = {
  id: "electrical-calc-ev-charger",
  name: "Install an EV charger",
  description: "A Level 2 charger on its own circuit, sized so your panel is never overloaded.",
  icon: EvChargerIcon,
  categoryId: CATEGORY.ev,
  basePrice: 650,
  baseLabel: "240-volt circuit, permit and charger hookup",
  duration: "2–4 hours",
  popular: true,
  firstQuestionId: ev.charger,
  questions: [
    {
      id: ev.charger,
      type: "single",
      title: "Do you already have a charger?",
      summary: "Charger",
      help: "Most Level 2 chargers install the same way. If we supply it, the warranty runs through us.",
      next: ev.distance,
      options: [
        {
          id: "have",
          label: "Yes, I have one",
          description: "It came with the car, or I bought it separately",
          icon: EvChargerIcon,
        },
        {
          id: "supply",
          label: "No, please supply one",
          description: "A 48-amp Wi-Fi charger with a 25-foot cable",
          icon: PackageIcon,
          badge: "Most popular",
          lineLabel: PRICE.evCharger.name,
          price: flat(PRICE.evCharger.unitPrice),
        },
        {
          id: "outlet",
          label: "I only need a 240-volt outlet",
          description: "A NEMA 14-50 outlet for the travel cord that came with the car",
          icon: PlugIcon,
        },
      ],
    },
    {
      id: ev.distance,
      type: "number",
      title: "How far is the charger from your panel?",
      summary: "Wire run from panel",
      subtitle: "Follow the walls and ceiling rather than a straight line.",
      help: "Charger circuits use heavy copper wire, so the length of the run is the biggest cost after the charger itself.",
      unit: "ft",
      min: 10,
      max: 90,
      step: 5,
      defaultValue: 25,
      pricePerUnit: PRICE.evWire.unitPrice,
      presets: [
        { label: "Same wall", value: 10 },
        { label: "Across the garage", value: 30 },
        { label: "Across the house", value: 70 },
      ],
      next: ev.capacity,
    },
    {
      id: ev.capacity,
      type: "single",
      title: "Does your panel have room?",
      summary: "Panel capacity",
      subtitle: "A charger needs two open breaker slots and some spare capacity.",
      help: "We run a load calculation either way. It shows whether the panel can take a charger as it is.",
      next: ev.location,
      options: [
        { id: "yes", label: "Yes, it has room", description: "200-amp service with open breaker slots" },
        {
          id: "no",
          label: "No, it's full or only 100 amps",
          description: "There are ways to add a charger without replacing the panel",
          next: ev.solution,
        },
        { id: "not-sure", label: "Not sure", description: "We'll confirm with a load calculation when we visit" },
      ],
    },
    {
      // Branch: a full or small panel gets one extra question, then rejoins at the charger location.
      id: ev.solution,
      type: "single",
      title: "How should we make room?",
      summary: "Panel solution",
      help: "Load management costs far less than a panel upgrade and is accepted by code in most cities.",
      next: ev.location,
      options: [
        {
          id: "load-management",
          label: "Load management",
          description: "Pauses charging whenever the house is drawing a lot of power",
          badge: "Most popular",
          price: flat(PRICE.loadManager.unitPrice),
        },
        {
          id: "subpanel",
          label: "Add a subpanel",
          description: "More breaker space beside a panel that is full but has capacity to spare",
          lineLabel: PRICE.subpanel.name,
          price: flat(PRICE.subpanel.unitPrice),
        },
      ],
    },
    {
      id: ev.location,
      type: "single",
      title: "Where will the charger go?",
      summary: "Charger location",
      help: "Outdoor chargers need weatherproof fittings and conduit that stands up to sun and rain.",
      next: ev.timing,
      options: [
        {
          id: "garage",
          label: "Inside the garage",
          description: "Mounted on the wall near where you park",
          icon: WarehouseIcon,
          badge: "Most common",
        },
        {
          id: "outdoor",
          label: "On an outside wall",
          description: "Weatherproof wiring with a rain-tight connection",
          icon: CloudRainIcon,
          price: flat(220),
        },
        {
          id: "undecided",
          label: "Not decided yet",
          description: "We'll help you pick the best spot when we visit",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      id: ev.timing,
      type: "single",
      title: "When do you need it?",
      summary: "Timing",
      help: "Timing doesn't change the price. Permits take a few days in most cities, so we file as soon as you book.",
      options: [
        {
          id: "now",
          label: "As soon as possible",
          description: "The car is already in the driveway",
          icon: TimerIcon,
        },
        {
          id: "delivery",
          label: "Before my car arrives",
          description: "Delivery is a few weeks out",
          icon: CarIcon,
        },
        {
          id: "planning",
          label: "Just planning ahead",
          description: "Still deciding on a car or a charger",
          icon: CalendarClockIcon,
        },
      ],
    },
  ],
};

const light = {
  type: "electrical-light-type",
  ceiling: "electrical-light-ceiling",
  power: "electrical-light-power",
  count: "electrical-light-count",
  controls: "electrical-light-controls",
  timing: "electrical-light-timing",
} as const;

const lightingProject: CalcService = {
  id: "electrical-calc-lighting",
  name: "Lighting project",
  description: "Recessed lights, new fixtures or landscape lighting, wired and switched the way you want.",
  icon: LightbulbIcon,
  categoryId: CATEGORY.lighting,
  basePrice: 250,
  baseLabel: "Lighting layout, switch wiring and cleanup",
  duration: "4–12 hours",
  firstQuestionId: light.type,
  questions: [
    {
      id: light.type,
      type: "single",
      title: "What kind of lighting?",
      summary: "Lighting type",
      help: "Each type is priced per fixture, so the next questions are about how many and how they are wired.",
      next: light.count,
      options: [
        {
          id: "recessed",
          label: "Recessed lights",
          description: "Slim LED lights set flush into the ceiling",
          icon: LampCeilingIcon,
          badge: "Most popular",
          price: perUnit(PRICE.recessed.unitPrice, light.count),
          next: light.ceiling,
        },
        {
          id: "fixtures",
          label: "Fixtures or ceiling fans",
          description: "Pendants, chandeliers, sconces and fans you supply, hung and wired",
          icon: LampIcon,
          price: perUnit(PRICE.fixtureInstall.unitPrice, light.count),
        },
        {
          id: "landscape",
          label: "Landscape lighting",
          description: "Low-voltage path, spot and accent lights on a transformer",
          icon: TreesIcon,
          lineLabel: "Low-voltage landscape lights",
          price: perUnit(PRICE.landscape.unitPrice, light.count),
          next: light.power,
        },
      ],
    },
    {
      // Branch: recessed lights are wired through the ceiling, so only they are asked what is above it.
      id: light.ceiling,
      type: "single",
      title: "What's above the ceiling?",
      summary: "Ceiling access",
      help: "With attic access we wire from above. Without it we fish wire through the ceiling and patch small holes.",
      next: light.count,
      options: [
        { id: "attic", label: "An attic I can get into", description: "The fastest and cleanest way to wire" },
        {
          id: "finished",
          label: "Another floor, or no access",
          description: "We fish wire between the joists and patch the drywall",
          lineLabel: "Wire fishing and drywall patching",
          price: perUnit(40, light.count),
        },
        { id: "not-sure", label: "Not sure", description: "We'll take a look during the visit" },
      ],
    },
    {
      // Branch: landscape lights run off a plug-in transformer, so only they are asked about an outdoor outlet.
      id: light.power,
      type: "single",
      title: "Is there an outdoor outlet nearby?",
      summary: "Outdoor outlet",
      help: "The transformer plugs into a weatherproof outlet, usually by the front or back door.",
      next: light.count,
      options: [
        { id: "yes", label: "Yes", description: "A covered outlet within a few feet of where the lights start" },
        {
          id: "no",
          label: "No, add one",
          description: "A new weatherproof GFCI outlet for the transformer",
          lineLabel: "Outdoor GFCI outlet for the transformer",
          price: flat(PRICE.outdoorGfci.unitPrice),
        },
      ],
    },
    {
      // Both branches rejoin here: every type is priced per fixture from this one count.
      id: light.count,
      type: "number",
      title: "How many are we installing?",
      summary: "Quantity",
      subtitle: "Count each light, fan or fixture. Your best guess is fine.",
      help: "For recessed lights, plan on about one for every 25 square feet of ceiling.",
      unit: "fixtures",
      min: 2,
      max: 20,
      step: 1,
      defaultValue: 6,
      presets: [
        { label: "A few", value: 4 },
        { label: "One room", value: 8 },
        { label: "Several rooms", value: 16 },
      ],
      next: light.controls,
    },
    {
      id: light.controls,
      type: "multi",
      title: "How do you want to control them?",
      summary: "Controls",
      subtitle: "Optional. A standard switch is included.",
      help: "Dimmers make the biggest difference for the least money. Smart switches add schedules and voice control.",
      next: light.timing,
      options: [
        {
          id: "dimmers",
          label: "Dimmer switches",
          description: "Two LED-rated dimmers for smooth, flicker-free dimming",
          icon: SlidersHorizontalIcon,
          badge: "Popular",
          price: flat(2 * PRICE.dimmer.unitPrice),
        },
        {
          id: "smart",
          label: "Smart switches",
          description: "Control from your phone or by voice, with schedules",
          icon: SmartphoneIcon,
          price: flat(280),
        },
        {
          id: "motion",
          label: "Motion sensor",
          description: "Turns the lights on when you walk in and off when you leave",
          icon: RadarIcon,
          price: flat(160),
        },
        {
          id: "timer",
          label: "Dusk-to-dawn timer",
          description: "Outdoor lights that follow sunset and sunrise on their own",
          icon: SunMoonIcon,
          price: flat(140),
        },
      ],
    },
    {
      id: light.timing,
      type: "single",
      title: "When would you like it done?",
      summary: "Timing",
      help: "Flexible dates let us pair your job with another one nearby, and we pass that saving on to you.",
      options: [
        {
          id: "asap",
          label: "As soon as possible",
          description: "I'd like it done this week or next",
          icon: TimerIcon,
        },
        {
          id: "few-weeks",
          label: "In the next few weeks",
          description: "I have a date in mind",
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

const circuit = {
  needs: "electrical-circuit-needs",
  walls: "electrical-circuit-walls",
  panel: "electrical-circuit-panel",
  room: "electrical-circuit-room",
  timing: "electrical-circuit-timing",
} as const;

const addCircuits: CalcService = {
  id: "electrical-calc-circuits",
  name: "Add circuits or outlets",
  description: "New outlets and dedicated circuits where you need them, wired to code.",
  icon: PlugIcon,
  categoryId: CATEGORY.wiring,
  basePrice: 95,
  baseLabel: "Service call and circuit testing",
  duration: "1–4 hours",
  firstQuestionId: circuit.needs,
  questions: [
    {
      id: circuit.needs,
      type: "multi",
      min: 1,
      title: "What do you need power for?",
      summary: "Work needed",
      subtitle: "Pick everything that applies. Each price covers one.",
      help: "Big appliances need a circuit of their own, so they stop tripping the breaker they share today.",
      next: circuit.walls,
      options: [
        {
          id: "outlet",
          label: "New outlet",
          description: "A standard outlet added to a room or hallway",
          icon: PlugIcon,
          price: flat(PRICE.outlet.unitPrice),
        },
        {
          id: "outdoor",
          label: "Outdoor outlet",
          description: "Weatherproof and GFCI-protected, for a patio, porch or holiday lights",
          icon: SunIcon,
          price: flat(PRICE.outdoorGfci.unitPrice),
        },
        {
          id: "appliance",
          label: "Dedicated appliance circuit",
          description: "For a microwave, freezer, treadmill or space heater",
          icon: RefrigeratorIcon,
          badge: "Most popular",
          price: flat(PRICE.circuit120.unitPrice),
        },
        {
          id: "240v",
          label: "240-volt circuit",
          description: "For a dryer, range, mini-split or workshop tools",
          icon: WashingMachineIcon,
          price: flat(PRICE.circuit240.unitPrice),
        },
        {
          id: "fan-box",
          label: "Ceiling fan or light box",
          description: "A braced box and wall switch where there is no fixture today",
          icon: FanIcon,
          price: flat(230),
        },
        {
          id: "gfci",
          label: "GFCI protection",
          description: "Shock protection added to kitchen, bath and garage outlets",
          icon: ShieldCheckIcon,
          price: flat(190),
        },
      ],
    },
    {
      // Asked straight after the items, so the wall type scales the wiring and not the panel fix or visit fee that follow.
      id: circuit.walls,
      type: "single",
      title: "What are the walls like?",
      summary: "Wall type",
      help: "Open framing is the quickest to wire. Finished walls mean fishing cable and patching small holes.",
      next: circuit.panel,
      options: [
        {
          id: "open",
          label: "Open studs",
          description: "An unfinished basement, garage or a room under renovation",
        },
        {
          id: "drywall",
          label: "Finished drywall",
          description: "We fish cable through the walls and patch any access holes",
          badge: "Most common",
          price: times(1.1),
        },
        {
          id: "masonry",
          label: "Plaster, brick or concrete",
          description: "Slower to open and patch, or wired in surface conduit",
          price: times(1.25),
        },
      ],
    },
    {
      id: circuit.panel,
      type: "single",
      title: "Is there room in your panel?",
      summary: "Panel space",
      subtitle: "Open the panel door and look for unused breaker spaces.",
      help: "Every new circuit needs a breaker slot. A full panel can usually be expanded without replacing it.",
      next: circuit.timing,
      options: [
        { id: "yes", label: "Yes, there are open slots", description: "The new breakers go straight in" },
        {
          id: "full",
          label: "No, it's full",
          description: "We make room for the new breakers",
          next: circuit.room,
        },
        { id: "not-sure", label: "Not sure", description: "We'll check when we arrive" },
      ],
    },
    {
      // Branch: a full panel gets one extra question, then the flow rejoins at timing.
      id: circuit.room,
      type: "single",
      title: "How should we make room?",
      summary: "Panel solution",
      help: "Tandem breakers are the quick fix where the panel allows them. A subpanel is the lasting one.",
      next: circuit.timing,
      options: [
        {
          id: "tandem",
          label: "Tandem breakers",
          description: "Two circuits share one slot, where your panel is rated for it",
          badge: "Lowest cost",
          price: flat(140),
        },
        {
          id: "subpanel",
          label: "Add a subpanel",
          description: "A second, smaller panel with room for future circuits",
          lineLabel: PRICE.subpanel.name,
          price: flat(PRICE.subpanel.unitPrice),
        },
      ],
    },
    {
      id: circuit.timing,
      type: "single",
      title: "When should we come?",
      summary: "Timing",
      help: "Evening and Saturday visits carry a small fee to cover overtime.",
      options: [
        {
          id: "next-available",
          label: "Next available weekday",
          description: "Usually within a week",
          icon: CalendarDaysIcon,
        },
        {
          id: "evening-saturday",
          label: "Evening or Saturday",
          description: "After 5 pm on weekdays, or Saturday morning",
          icon: MoonIcon,
          price: flat(49),
        },
        {
          id: "no-rush",
          label: "No rush",
          description: "Any weekday in the next month works",
          icon: CalendarClockIcon,
        },
      ],
    },
  ],
};

const calculator: CalculatorConfig = {
  moduleId: MODULE_ID,
  headline: "Get a real price for your electrical project",
  intro:
    "Answer a few quick questions and see your price range right away. No phone call needed. When you're ready, a licensed electrician will come out and confirm it at no charge.",
  services: [panelUpgrade, evCharger, lightingProject, addCircuits],
  rangePct: 0.1,
  disclaimer:
    "This is an estimate based on your answers, not a final quote. We confirm your exact price after a free on-site visit, because the condition of the panel, the wiring route and local code can change the scope.",
  published: true,
};

/* ── 6. Module ─────────────────────────────────────────────────────────── */

/** Residential electrical work, where nearly every job runs through a permit and two inspections. */
export const electrical: IndustryModule = {
  id: MODULE_ID,
  name: "Electrical",
  longName: "Electrical, lighting & EV charging",
  tagline: "Panels, EV chargers, lighting and backup power",
  description:
    "Everything an electrical contractor needs to quote, schedule and pass inspection: a service catalog from panel upgrades to standby generators, a flat-rate price book, estimate templates, a workflow with the permit and both inspections built in, and a calculator homeowners can use to price a panel, an EV charger, lighting or new circuits themselves.",
  status: "live",
  icon: ZapIcon,
  tone: MODULE_TONES[MODULE_ID],
  monthlyPrice: 89,
  serviceCategories,
  workflow,
  priceBook,
  estimateTemplates,
  calculator,
  highlights: [
    "Homeowners price a panel upgrade or EV charger online and land in your pipeline as a lead",
    "Flat-rate price book for panels, EV charging, lighting, devices and backup power",
    "Job workflow with the permit, rough-in inspection and final inspection built in",
    "Estimate templates for panel upgrades, EV chargers, recessed lighting and standby generators",
    "Inspection-day updates and review requests sent through GoHighLevel",
  ],
};

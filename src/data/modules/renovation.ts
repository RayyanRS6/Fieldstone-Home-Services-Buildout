/**
 * Home Renovation & Remodeling — bathrooms first, then kitchens, flooring,
 * basements, carpentry and small additions. Same layout as the HVAC reference
 * module (hvac.ts), top to bottom:
 *
 *   1. Service catalog     what the company sells (categories → job types)
 *   2. Job workflow        stages, each with the checklist the crew ticks off
 *   3. Price book          flat-rate items; templates and calculator add-ons price from it
 *   4. Estimate templates  rows built from price-book items
 *   5. Calculator          customer-facing questionnaire, one flow per service
 *   6. Module              everything assembled into the IndustryModule
 *
 * Ids are stable slugs prefixed with the module id. Seeded data and saved
 * company settings point at them, so reword labels freely but never rename ids.
 */
import {
  AccessibilityIcon,
  ArchiveIcon,
  ArmchairIcon,
  BathIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CircleOffIcon,
  CookingPotIcon,
  DoorClosedIcon,
  DoorOpenIcon,
  FanIcon,
  FootprintsIcon,
  HammerIcon,
  HandHelpingIcon,
  HeaterIcon,
  LayersIcon,
  LayoutGridIcon,
  LightbulbIcon,
  MoonStarIcon,
  PaintRollerIcon,
  PersonSittingIcon,
  PersonStandingIcon,
  PersonWalkingCaneIcon,
  PersonWheelchairIcon,
  PersonWheelchairMobilityIcon,
  PiggyBankIcon,
  ShowerHeadIcon,
  SofaIcon,
  SparklesIcon,
  SquareDashedIcon,
  ThermometerIcon,
  TimerIcon,
  ToiletIcon,
  TvIcon,
  UtensilsIcon,
  VolumeOffIcon,
  WavesHorizontalIcon,
  WineIcon,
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

const MODULE_ID: ModuleId = "renovation";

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
  bathroom: "renovation-bathroom",
  kitchen: "renovation-kitchen",
  flooring: "renovation-flooring",
  basement: "renovation-basement",
  carpentry: "renovation-carpentry",
  additions: "renovation-additions",
} as const;

const serviceCategories: ServiceCategory[] = [
  {
    id: CATEGORY.bathroom,
    name: "Bathroom remodels",
    description: "Full remodels, tub-to-shower conversions and refreshes, plus grab bars and curbless showers for aging in place.",
    jobTypes: [
      job("renovation-bathroom-full", "Full bathroom remodel", 110, 15500, 43000),
      job("renovation-bathroom-tub-to-shower", "Tub-to-shower conversion", 36, 7900, 19500),
      job("renovation-bathroom-refresh", "Vanity and fixture refresh", 20, 6800, 14500),
      job("renovation-bathroom-powder-room", "Powder room remodel", 40, 5500, 12500),
      job("renovation-bathroom-accessibility", "Bathroom accessibility upgrades", 5, 950, 9500),
    ],
  },
  {
    id: CATEGORY.kitchen,
    name: "Kitchen remodels",
    description: "From cabinet refacing to a full gut, with layout, cabinetry and countertops settled before demolition starts.",
    jobTypes: [
      job("renovation-kitchen-full", "Full kitchen remodel", 220, 34000, 85000),
      job("renovation-kitchen-refacing", "Cabinet refacing with new countertops", 60, 20500, 38000),
      job("renovation-kitchen-countertops", "Countertop replacement", 5, 3200, 9800),
      job("renovation-kitchen-backsplash", "Kitchen tile backsplash", 5, 1100, 3800),
      job("renovation-kitchen-island", "Kitchen island addition", 24, 3900, 9500),
    ],
  },
  {
    id: CATEGORY.flooring,
    name: "Flooring & tile",
    description: "Hardwood, luxury vinyl and tile, laid over a subfloor that has been leveled and prepared.",
    jobTypes: [
      job("renovation-flooring-lvp", "Luxury vinyl plank flooring", 14, 2100, 8500),
      job("renovation-flooring-hardwood", "Hardwood flooring installation", 26, 3800, 16500),
      job("renovation-flooring-tile", "Tile floor installation", 24, 3400, 19500),
      job("renovation-flooring-refinish", "Wood floor sanding and refinishing", 20, 1800, 5600),
    ],
  },
  {
    id: CATEGORY.basement,
    name: "Basement finishing",
    description: "Unfinished space turned into living space, with framing, bathrooms and egress handled under one permit.",
    jobTypes: [
      job("renovation-basement-finish", "Full basement finish", 320, 31900, 80000),
      job("renovation-basement-bathroom", "Basement bathroom addition", 80, 7800, 16500),
      job("renovation-basement-egress", "Basement egress window", 16, 4200, 6800),
      job("renovation-basement-wet-bar", "Basement wet bar or kitchenette", 36, 4800, 14500),
    ],
  },
  {
    id: CATEGORY.carpentry,
    name: "Interior carpentry & built-ins",
    description: "Custom shelving, trim and doors, built on site and finished to match the home.",
    jobTypes: [
      job("renovation-carpentry-built-ins", "Built-ins and shelving", 32, 2800, 9500),
      job("renovation-carpentry-trim", "Crown molding, baseboard and trim", 16, 1200, 4800),
      job("renovation-carpentry-doors", "Interior door replacement", 4, 450, 3900),
      job("renovation-carpentry-closet", "Closet system or mudroom bench", 20, 1800, 6500),
    ],
  },
  {
    id: CATEGORY.additions,
    name: "Small additions",
    description: "Bump-outs, sunrooms and garage conversions that add square footage without a full-scale build.",
    jobTypes: [
      job("renovation-additions-bump-out", "Room bump-out", 280, 28000, 65000),
      job("renovation-additions-sunroom", "Sunroom or four-season room", 320, 35000, 85000),
      job("renovation-additions-garage-conversion", "Garage conversion to living space", 300, 30000, 70000),
    ],
  },
];

/* ── 2. Job workflow ───────────────────────────────────────────────────── */

const workflow: WorkflowStage[] = [
  {
    id: "renovation-stage-design",
    name: "Design consult & measure",
    description: "Learn the room, the budget and what may be hiding in the walls before anything is drawn.",
    checklist: [
      "Measure the room and photograph existing conditions",
      "Locate the plumbing, electrical and vent runs",
      "Check for water damage, soft subfloor and older wiring",
      "Review layout options and budget with the homeowner",
    ],
  },
  {
    id: "renovation-stage-selections",
    name: "Selections & permits",
    description: "Lock every finish, order the long-lead items and get the permits in hand.",
    checklist: [
      "Finalize tile, fixtures and finishes on a signed selection sheet",
      "Order long-lead materials and confirm delivery dates",
      "Pull the building, plumbing and electrical permits",
    ],
  },
  {
    id: "renovation-stage-demolition",
    name: "Demolition",
    description: "Protect the rest of the home, then take the room down to the agreed scope.",
    checklist: [
      "Lay floor protection and seal doorways for dust control",
      "Shut off water and power to the work area",
      "Demolish to the agreed scope and haul away debris",
      "Inspect framing and subfloor, and report anything unexpected",
    ],
  },
  {
    id: "renovation-stage-rough-in",
    name: "Rough-in & inspection",
    description: "Run plumbing and wiring while the walls are open, and pass inspection before they close.",
    checklist: [
      "Run supply, drain and vent lines, then pressure test",
      "Rough in circuits, boxes and the exhaust fan duct",
      "Install blocking for the vanity, grab bars and glass",
      "Pass rough plumbing and electrical inspections",
    ],
  },
  {
    id: "renovation-stage-waterproofing",
    name: "Waterproofing & tile",
    description: "Close the walls, waterproof the wet areas and set the tile.",
    checklist: [
      "Hang drywall and cement board, then waterproof wet areas",
      "Flood test any shower pan for 24 hours",
      "Set, grout and seal the tile",
    ],
  },
  {
    id: "renovation-stage-finishes",
    name: "Fixtures & finishes",
    description: "Install everything the homeowner will see and touch.",
    checklist: [
      "Set the vanity and its top",
      "Set the cabinets, then template and install the countertops",
      "Install the toilet, faucets, shower trim and glass",
      "Hang lighting, mirrors and accessories",
      "Finish trim, caulk and paint",
    ],
  },
  {
    id: "renovation-stage-walkthrough",
    name: "Punch list & final walkthrough",
    description: "Close the permits, finish every last detail and hand the room over.",
    checklist: [
      "Pass final inspections and close the permits",
      "Walk the room with the homeowner and complete the punch list",
      "Deep clean, hand over warranties and care guides, and collect final payment",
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
  vanity: item("renovation-pb-vanity-36", "equipment", "Fixtures", "36 in vanity with quartz top and faucet", "ea", 1800, 1040, "Soft-close drawers, undermount sink and faucet, installed"),
  toilet: item("renovation-pb-toilet", "equipment", "Fixtures", "Comfort-height toilet", "ea", 620, 345, "Elongated bowl with a soft-close seat, installed"),
  exhaustFan: item("renovation-pb-exhaust-fan", "equipment", "Fixtures", "Quiet exhaust fan, humidity-sensing", "ea", 490, 260, "110 CFM, ducted to the outside"),

  tub: item("renovation-pb-alcove-tub", "equipment", "Shower & tub", "60 in alcove tub with shower valve", "ea", 1380, 800, "Acrylic soaking tub with a pressure-balancing valve, spout and shower head"),
  showerPan: item("renovation-pb-shower-pan", "equipment", "Shower & tub", "Pre-sloped shower pan and drain", "ea", 940, 540, "Ready for tile, with a bonded drain, flood tested"),
  showerValve: item("renovation-pb-shower-valve", "equipment", "Shower & tub", "Pressure-balancing shower valve kit", "ea", 560, 310, "Valve, handle and shower head"),
  glass: item("renovation-pb-frameless-glass", "equipment", "Shower & tub", "Frameless glass shower door", "ea", 1700, 1020, "3/8 in tempered glass, measured after tile"),
  niche: item("renovation-pb-shower-niche", "equipment", "Shower & tub", "Recessed shower niche", "ea", 450, 230, "Waterproofed and finished to match the walls"),
  grabBars: item("renovation-pb-grab-bars", "equipment", "Shower & tub", "Grab bars with wall blocking, set of two", "ea", 340, 160, "Anchored to solid blocking inside the wall"),
  showerSeat: item("renovation-pb-shower-seat", "equipment", "Shower & tub", "Fold-down shower seat", "ea", 560, 290, "Teak or phenolic seat that folds flat, anchored to blocking"),
  handheldShower: item("renovation-pb-handheld-shower", "equipment", "Shower & tub", "Handheld shower on a slide bar", "ea", 290, 150, "Slide bar, 6 ft hose and diverter, installed"),

  tile: item("renovation-pb-porcelain-tile", "material", "Tile & stone", "Porcelain tile, installed", "sq ft", 28, 15, "Set over waterproofed backer board, grouted and sealed"),
  heatedFloor: item("renovation-pb-heating-mat", "material", "Tile & stone", "Electric radiant heating mat", "sq ft", 14, 8, "Floor heat under the tile, with a programmable thermostat"),

  lvp: item("renovation-pb-lvp", "material", "Flooring", "Luxury vinyl plank, installed", "sq ft", 7, 4, "Waterproof click-lock plank over underlayment"),
  hardwood: item("renovation-pb-engineered-hardwood", "material", "Flooring", "Engineered hardwood, installed", "sq ft", 12, 7, "Prefinished oak, glued or floated"),
  baseboard: item("renovation-pb-baseboard", "material", "Doors & trim", "Baseboard, installed and painted", "lf", 9, 5),
  interiorDoor: item("renovation-pb-interior-door", "material", "Doors & trim", "Interior door, prehung and installed", "ea", 640, 350, "Solid-core door with jamb, casing and a lever handle"),

  cabinets: item("renovation-pb-semi-custom-cabinets", "material", "Cabinetry", "Semi-custom cabinetry, installed", "lf", 440, 260, "Plywood boxes with soft-close doors and drawers"),
  // A vanity top or a kitchen counter: one stone item, named so it reads right in a bathroom studio's book as well.
  quartz: item("renovation-pb-quartz-countertop", "material", "Tile & stone", "Quartz top, installed", "sq ft", 88, 50, "Templated on site, with sink cutout and eased edge"),

  crew: item("renovation-pb-remodeling-crew", "labor", "Labor", "Remodeling crew (lead and helper)", "hr", 164, 88, "Framing, drywall, installation and daily cleanup"),
  leadCarpenter: item("renovation-pb-lead-carpenter", "labor", "Labor", "Lead carpenter", "hr", 96, 52, "Finish carpentry, trim and punch-list work"),
  demolition: item("renovation-pb-demolition", "labor", "Labor", "Demolition to the studs, per room", "ea", 1450, 760, "Fixtures, tile and drywall removed and hauled out"),
  plumbingRoughIn: item("renovation-pb-plumbing-rough-in", "labor", "Labor", "Plumbing rough-in, per fixture", "ea", 680, 395, "New supply and drain lines, pressure tested"),
  electricalRoughIn: item("renovation-pb-electrical-rough-in", "labor", "Labor", "Electrical rough-in, per room", "ea", 1180, 660, "Dedicated circuits, GFCI outlets, and switch, fan and lighting boxes"),

  design: item("renovation-pb-design-package", "other", "Design & planning", "Design and selections package", "ea", 950, 480, "Measured drawings, a 3D rendering and a selections meeting"),
  permit: item("renovation-pb-permit", "permit", "Permits & fees", "Building permit and inspections", "ea", 485, 300, "Building, plumbing and electrical, filed with the city"),
  dumpster: item("renovation-pb-dumpster", "other", "Permits & fees", "Dumpster and debris disposal", "ea", 640, 390, "Delivered, swapped as needed and hauled away"),
};

/**
 * The items each service category uses on top of the general ones. A company
 * narrowed to some categories only gets the items of the categories it sells.
 * Items listed under no category — the crew and carpenter rates, baseboard,
 * the permit and the dumpster — belong to every job of the trade.
 */
const USED_IN: Record<(typeof CATEGORY)[keyof typeof CATEGORY], PriceBookItem[]> = {
  [CATEGORY.bathroom]: [
    PRICE.vanity,
    PRICE.toilet,
    PRICE.exhaustFan,
    PRICE.tub,
    PRICE.showerPan,
    PRICE.showerValve,
    PRICE.glass,
    PRICE.niche,
    PRICE.grabBars,
    PRICE.showerSeat,
    PRICE.handheldShower,
    PRICE.tile,
    PRICE.heatedFloor,
    PRICE.quartz,
    PRICE.interiorDoor,
    PRICE.demolition,
    PRICE.plumbingRoughIn,
    PRICE.electricalRoughIn,
    PRICE.design,
  ],
  [CATEGORY.kitchen]: [
    PRICE.tile,
    PRICE.lvp,
    PRICE.hardwood,
    PRICE.cabinets,
    PRICE.quartz,
    PRICE.demolition,
    PRICE.plumbingRoughIn,
    PRICE.electricalRoughIn,
    PRICE.design,
  ],
  [CATEGORY.flooring]: [PRICE.tile, PRICE.heatedFloor, PRICE.lvp, PRICE.hardwood],
  // A basement bathroom and wet bar draw on the bathroom and kitchen items.
  [CATEGORY.basement]: [
    PRICE.vanity,
    PRICE.toilet,
    PRICE.exhaustFan,
    PRICE.showerPan,
    PRICE.showerValve,
    PRICE.glass,
    PRICE.niche,
    PRICE.tile,
    PRICE.heatedFloor,
    PRICE.lvp,
    PRICE.cabinets,
    PRICE.quartz,
    PRICE.interiorDoor,
    PRICE.plumbingRoughIn,
    PRICE.electricalRoughIn,
    PRICE.design,
  ],
  [CATEGORY.carpentry]: [PRICE.cabinets, PRICE.interiorDoor, PRICE.design],
  [CATEGORY.additions]: [
    PRICE.lvp,
    PRICE.hardwood,
    PRICE.interiorDoor,
    PRICE.demolition,
    PRICE.electricalRoughIn,
    PRICE.design,
  ],
};

/** An item's own category, where it is not the first that uses it: the price book files the item under it first. */
const PRIMARY = new Map<PriceBookItem, string>([
  [PRICE.lvp, CATEGORY.flooring],
  [PRICE.hardwood, CATEGORY.flooring],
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
    id: "renovation-tpl-bathroom-full",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.bathroom,
    name: "Full bathroom remodel, 5 × 8 hall bath",
    description: "Hall bath taken to the studs: new tub and tile surround, tile floor, vanity, toilet and permit.",
    lineItems: [
      line(PRICE.demolition, 1),
      line(PRICE.plumbingRoughIn, 3),
      line(PRICE.electricalRoughIn, 1),
      line(PRICE.tile, 130),
      line(PRICE.tub, 1),
      line(PRICE.vanity, 1),
      line(PRICE.toilet, 1),
      line(PRICE.crew, 20),
      line(PRICE.permit, 1),
    ],
    scope:
      "Remove the existing fixtures, tile and drywall down to the studs. Rough in new plumbing for the tub, vanity and toilet, and new electrical with GFCI outlets, lighting and an exhaust fan. Install a 60-inch alcove tub with porcelain tile walls to the ceiling, a porcelain tile floor over waterproofed backer board, a 36-inch vanity with a quartz top, and a comfort-height toilet. Includes drywall, trim and paint, the building permit, all inspections and a final walkthrough.",
    usageCount: 38,
  },
  {
    id: "renovation-tpl-tub-to-shower",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.bathroom,
    name: "Tub-to-shower conversion, tiled",
    description: "Tub out, walk-in shower in: tiled walls and pan, new valve and a frameless glass door.",
    lineItems: [
      line(PRICE.crew, 16),
      line(PRICE.plumbingRoughIn, 1),
      line(PRICE.showerPan, 1),
      line(PRICE.tile, 100),
      line(PRICE.showerValve, 1),
      line(PRICE.glass, 1),
      line(PRICE.permit, 1),
      line(PRICE.niche, 1, true),
      line(PRICE.grabBars, 1, true),
    ],
    scope:
      "Remove the existing tub and wall surround. Convert the drain and valve for a shower, then set a pre-sloped, waterproofed shower pan in the same footprint. Tile the walls to the ceiling in porcelain, install a new pressure-balancing valve and trim, and finish with a frameless glass door measured after the tile is set. Includes blocking in the walls for grab bars, the building permit and a 24-hour flood test before any tile goes down.",
    usageCount: 57,
  },
  {
    id: "renovation-tpl-bathroom-accessibility",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.bathroom,
    name: "Bathroom accessibility upgrades, aging in place",
    description: "Four grab bars, a fold-down seat, a handheld shower, a comfort-height toilet and a slip-resistant tile floor.",
    lineItems: [
      line(PRICE.grabBars, 2),
      line(PRICE.showerSeat, 1),
      line(PRICE.handheldShower, 1),
      line(PRICE.toilet, 1),
      line(PRICE.tile, 35),
      line(PRICE.crew, 6),
      line(PRICE.showerValve, 1, true),
    ],
    scope:
      "Install grab bars anchored to new blocking in the walls, where the person using the bathroom needs them most: beside the toilet, at the tub or shower entry, and along the shower walls. Add a fold-down shower seat and a handheld shower on a slide bar, and replace the toilet with a comfort-height model. Take up the old floor and lay matte porcelain tile that keeps its grip when wet. Includes patching and paint wherever a wall is opened, and a walkthrough with the person who will use the bathroom. A pressure-balancing valve that keeps the shower from turning scalding is optional.",
    usageCount: 23,
  },
  {
    id: "renovation-tpl-kitchen",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.kitchen,
    name: "Kitchen remodel, semi-custom cabinets and quartz",
    description: "New semi-custom cabinetry and quartz countertops in the existing layout, with design and permit.",
    lineItems: [
      line(PRICE.design, 1),
      line(PRICE.demolition, 1),
      line(PRICE.cabinets, 30),
      line(PRICE.quartz, 55),
      line(PRICE.plumbingRoughIn, 2),
      line(PRICE.electricalRoughIn, 1),
      line(PRICE.crew, 40),
      line(PRICE.permit, 1),
      line(PRICE.dumpster, 1),
    ],
    scope:
      "Design the new kitchen with measured drawings and a 3D rendering. Remove the existing cabinets and countertops, then install semi-custom cabinetry with soft-close doors and drawers, and quartz countertops templated on site. Includes updated plumbing for the sink and dishwasher, new dedicated circuits and under-cabinet lighting boxes, trim and hardware, the building permit and debris disposal. Appliances, backsplash tile and flooring are quoted separately.",
    usageCount: 16,
  },
  {
    id: "renovation-tpl-lvp-flooring",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.flooring,
    name: "Luxury vinyl plank flooring, 500 sq ft",
    description: "Old flooring out and 500 sq ft of waterproof plank in, with transitions and optional new baseboard.",
    lineItems: [
      line(PRICE.crew, 6),
      line(PRICE.lvp, 500),
      line(PRICE.leadCarpenter, 4),
      line(PRICE.dumpster, 1),
      line(PRICE.baseboard, 160, true),
    ],
    scope:
      "Remove and dispose of the existing flooring, then check the subfloor for flatness and fasten any loose panels. Install waterproof luxury vinyl plank over underlayment, with transitions at doorways and door casings undercut for a clean fit. Furniture in the work area is moved out and back. New baseboard is optional; without it we reinstall the existing trim.",
    usageCount: 74,
  },
];

/* ── 5. Calculator ─────────────────────────────────────────────────────── */

/*
 * Authoring notes (hvac.ts has the full set)
 * - Each service keeps its question ids in one object, so a mistyped `next`
 *   fails to compile. Question ids are unique across the whole module; option
 *   ids only within their question.
 * - Every flow names the service category it sells (`categoryId`), so a
 *   bathroom-only company offers only the bathroom flows.
 * - The engine names the price lines after each question's `summary`:
 *   "Tile — Designer porcelain" for single choice, "Bathroom size — 50 sq ft"
 *   for numbers, the option label alone for multi choice. Where an answer
 *   would still read oddly on an estimate ("I'm flexible", "Vanity — Single
 *   vanity"), the option's `lineLabel` says what the line should.
 * - A multiplier scales everything priced before it, so question order matters.
 * - A per-unit option only prices when its number question is on the same
 *   path, so room-size pricing stays on the branches that ask for the size.
 * - Validate with: node scripts/run-ts.mjs scripts/checks/calculator.check.ts
 */

/** Adds a fixed amount. A negative amount is a discount. */
const flat = (amount: number): CalcPriceEffect => ({ type: "flat", amount });

/** Adds `amount` for every unit answered in a number question, e.g. per square foot. */
const perUnit = (amount: number, unitQuestionId: string): CalcPriceEffect => ({
  type: "per_unit",
  amount,
  unitQuestionId,
});

/** Scales the running subtotal: 1.1 adds 10%, 0.97 takes 3% off. */
const times = (factor: number): CalcPriceEffect => ({ type: "multiplier", factor });

/* Shower and fan upgrades are offered on more than one bathroom path, so each is written once and priced from the book. */

const framelessGlassOption: CalcOption = {
  id: "frameless-glass",
  label: "Frameless glass",
  description: "Clear, heavy glass in place of a framed door",
  icon: DoorOpenIcon,
  badge: "Popular",
  lineLabel: PRICE.glass.name,
  price: flat(PRICE.glass.unitPrice),
};

const nicheOption: CalcOption = {
  id: "niche",
  label: "Shower niche",
  description: "A recessed shelf for bottles, built into the wall",
  icon: SquareDashedIcon,
  price: flat(PRICE.niche.unitPrice),
};

const quietFanOption: CalcOption = {
  id: "exhaust-fan",
  label: "Quiet exhaust fan",
  description: "Senses humidity and clears steam on its own",
  icon: FanIcon,
  price: flat(PRICE.exhaustFan.unitPrice),
};

/** Closes the longer projects. Timing does not change their price; it tells the office how soon to book the design visit. */
const startTimingOptions: CalcOption[] = [
  {
    id: "asap",
    label: "As soon as possible",
    description: "I'm ready to choose finishes now",
    icon: TimerIcon,
  },
  {
    id: "few-months",
    label: "In the next few months",
    description: "I have a date I'd like it done by",
    icon: CalendarDaysIcon,
  },
  {
    id: "exploring",
    label: "Just exploring",
    description: "Comparing options and prices for now",
    icon: CalendarClockIcon,
  },
];

const bath = {
  scope: "renovation-bath-scope",
  size: "renovation-bath-size",
  layout: "renovation-bath-layout",
  wetArea: "renovation-bath-wet-area",
  tile: "renovation-bath-tile",
  extras: "renovation-bath-extras",
  showerStyle: "renovation-bath-shower-style",
  showerExtras: "renovation-bath-shower-extras",
  refreshItems: "renovation-bath-refresh-items",
  vanity: "renovation-bath-vanity",
  finish: "renovation-bath-finish",
} as const;

/*
 * The scope question sends each kind of remodel down its own route, and all
 * three end on the finish level:
 *   full remodel   size → layout → tub or shower → tile → upgrades → vanity → finish
 *   tub-to-shower  shower style → shower upgrades → finish
 *   refresh        other updates → vanity → finish
 * Finish level is last on purpose: it is the one multiplier, so it scales the whole job.
 */
const bathroomRemodel: CalcService = {
  id: "renovation-calc-bathroom",
  name: "Remodel my bathroom",
  description: "A full remodel, a tub-to-shower conversion or a quick refresh, priced around the finishes you pick.",
  icon: BathIcon,
  categoryId: CATEGORY.bathroom,
  basePrice: 1800,
  baseLabel: "Design, project management and cleanup",
  duration: "1–4 weeks",
  popular: true,
  firstQuestionId: bath.scope,
  questions: [
    {
      id: bath.scope,
      type: "single",
      title: "What kind of remodel?",
      summary: "Project scope",
      subtitle: "Pick the one closest to what you have in mind.",
      help: "The scope decides which questions come next, so we only ask about what is changing.",
      next: bath.size,
      options: [
        {
          id: "full",
          label: "Full remodel",
          description: "Taken down to the studs and rebuilt, with new plumbing, wiring, tile and fixtures",
          icon: HammerIcon,
          badge: "Most popular",
          price: flat(7000),
        },
        {
          id: "tub-to-shower",
          label: "Tub-to-shower conversion",
          description: "The tub comes out and a walk-in shower goes in, and the rest of the room stays",
          icon: ShowerHeadIcon,
          price: flat(3400),
          next: bath.showerStyle,
        },
        {
          id: "refresh",
          label: "Vanity and fixture refresh",
          description: "New vanity, toilet, lighting and paint, with the tub, tile and layout left alone",
          icon: SparklesIcon,
          price: flat(3250),
          next: bath.refreshItems,
        },
      ],
    },
    {
      id: bath.size,
      type: "number",
      title: "How big is the bathroom?",
      summary: "Bathroom size",
      subtitle: "Floor area in square feet. Length times width is close enough.",
      help: "A bigger room takes more demolition, drywall, waterproofing and paint.",
      unit: "sq ft",
      min: 30,
      max: 100,
      step: 5,
      defaultValue: 50,
      pricePerUnit: 40,
      presets: [
        { label: "Small bath", value: 35 },
        { label: "Average bath", value: 50 },
        { label: "Primary bath", value: 90 },
      ],
      next: bath.layout,
    },
    {
      id: bath.layout,
      type: "single",
      title: "Is anything moving?",
      summary: "Layout",
      subtitle: "Think of the toilet, the shower or tub, and the vanity.",
      help: "Fixtures that stay put reuse the drains under the floor. Moving them means new plumbing rough-in.",
      next: bath.wetArea,
      options: [
        {
          id: "keep",
          label: "Keep everything where it is",
          description: "The most budget-friendly layout",
          badge: "Saves the most",
        },
        {
          id: "move-some",
          label: "Move one or two fixtures",
          description: "New drain and supply lines run to the new spots",
          price: flat(1600),
        },
        {
          id: "new-layout",
          label: "A whole new layout",
          description: "Everything can move, walls included",
          lineLabel: "New layout, with fixtures and walls moved",
          price: flat(3000),
        },
        {
          id: "not-sure",
          label: "Not sure yet",
          description: "We'll price it as staying put and sketch options when we visit",
        },
      ],
    },
    {
      id: bath.wetArea,
      type: "single",
      title: "Tub, shower or both?",
      summary: "Tub or shower",
      help: "A shower needs a waterproofed base and more wall tile than a tub, so it costs a little more.",
      next: bath.tile,
      options: [
        {
          id: "tub",
          label: "Bathtub with tiled walls",
          description: "A tub and shower in one, good for kids and resale",
          icon: BathIcon,
          price: flat(3300),
        },
        {
          id: "shower",
          label: "Walk-in shower",
          description: "Tiled walls, a low curb and a glass door",
          icon: ShowerHeadIcon,
          badge: "Most popular",
          price: flat(4400),
        },
        {
          id: "curbless",
          label: "Curbless shower",
          description: "A step-free entry with a linear drain",
          icon: PersonWheelchairMobilityIcon,
          price: flat(5400),
        },
        {
          id: "both",
          label: "Soaking tub and separate shower",
          description: "Best in rooms of about 70 sq ft or more",
          icon: WavesHorizontalIcon,
          price: flat(7000),
        },
      ],
    },
    {
      id: bath.tile,
      type: "single",
      title: "Which tile do you like?",
      summary: "Tile",
      subtitle: "For the floor and the shower or tub walls.",
      help: "Tile is priced by the size of the room, so the same look costs less in a smaller bath.",
      next: bath.extras,
      options: [
        {
          id: "porcelain",
          label: "Classic porcelain",
          description: "Durable, easy to clean and available in hundreds of looks",
          price: perUnit(20, bath.size),
        },
        {
          id: "designer",
          label: "Designer porcelain",
          description: "Large-format or patterned tile with an accent wall",
          badge: "Most popular",
          price: perUnit(30, bath.size),
        },
        {
          id: "stone",
          label: "Natural stone",
          description: "Marble, travertine or slate, sealed and set by hand",
          price: perUnit(40, bath.size),
        },
      ],
    },
    {
      id: bath.extras,
      type: "multi",
      title: "Any upgrades?",
      summary: "Upgrades",
      subtitle: "Optional. Skip this if the basics are enough.",
      help: "These are far easier to add while the walls and floor are open.",
      next: bath.vanity,
      options: [
        {
          id: "heated-floor",
          label: "Heated floor",
          description: "Electric radiant heat under the tile, on its own thermostat",
          icon: HeaterIcon,
          price: perUnit(PRICE.heatedFloor.unitPrice, bath.size),
        },
        nicheOption,
        framelessGlassOption,
        {
          id: "smart-toilet",
          label: "Smart toilet",
          description: "Heated seat, built-in bidet and a night light",
          icon: ToiletIcon,
          price: flat(1150),
        },
        quietFanOption,
      ],
    },
    {
      // Branch: a conversion keeps the room as it is, so it only asks about the shower itself.
      id: bath.showerStyle,
      type: "single",
      title: "What kind of shower?",
      summary: "Shower type",
      subtitle: "It goes where the tub is now and uses the same drain.",
      help: "Wall panels go in fastest. Tile takes longer and gives you far more choice in how it looks.",
      next: bath.showerExtras,
      options: [
        {
          id: "panels",
          label: "Acrylic base and wall panels",
          description: "Grout-free and low maintenance, finished in a few days",
          price: flat(2700),
        },
        {
          id: "tiled",
          label: "Tiled walls and a low-curb base",
          description: "Porcelain tile to the ceiling over a waterproofed base",
          badge: "Most popular",
          price: flat(4700),
        },
        {
          id: "curbless",
          label: "Fully tiled, curbless entry",
          description: "A step-free tiled floor with a linear drain",
          price: flat(7600),
        },
      ],
    },
    {
      id: bath.showerExtras,
      type: "multi",
      title: "Any shower upgrades?",
      summary: "Shower upgrades",
      subtitle: "Optional. Skip this if the basics are enough.",
      help: "Benches and grab bars need blocking inside the wall, so now is the time to add them.",
      next: bath.finish,
      options: [
        framelessGlassOption,
        nicheOption,
        {
          id: "bench",
          label: "Built-in bench",
          description: "A tiled corner seat, or a fold-down teak one",
          icon: ArmchairIcon,
          lineLabel: "Built-in shower bench",
          price: flat(780),
        },
        {
          id: "grab-bars",
          label: "Grab bars",
          description: "Two bars anchored to solid blocking",
          icon: PersonWheelchairMobilityIcon,
          lineLabel: PRICE.grabBars.name,
          price: flat(PRICE.grabBars.unitPrice),
        },
        {
          id: "handheld",
          label: "Handheld sprayer",
          description: "A second shower head on a slide bar",
          icon: ShowerHeadIcon,
          lineLabel: PRICE.handheldShower.name,
          price: flat(290),
        },
      ],
    },
    {
      // Branch: a refresh leaves the tile and tub alone, so it asks what else to update and rejoins at the vanity.
      id: bath.refreshItems,
      type: "multi",
      title: "What else should we update?",
      summary: "Other updates",
      subtitle: "Optional. A new toilet, lighting, mirror and paint are included. The vanity comes next.",
      help: "Small updates cost less together, because the crew and the plumber are already there.",
      next: bath.vanity,
      options: [
        {
          id: "shower-trim",
          label: "New tub and shower trim",
          description: "Shower head, handle and spout in a finish that matches the faucet",
          icon: ShowerHeadIcon,
          price: flat(640),
        },
        {
          id: "vinyl-floor",
          label: "Waterproof vinyl floor",
          description: "Luxury vinyl plank laid over the existing floor",
          icon: LayersIcon,
          price: flat(1450),
        },
        {
          id: "reglaze",
          label: "Tub reglazing",
          description: "A worn or dated tub refinished in place",
          icon: PaintRollerIcon,
          price: flat(620),
        },
        quietFanOption,
      ],
    },
    {
      id: bath.vanity,
      type: "single",
      title: "Which vanity?",
      summary: "Vanity",
      subtitle: "Each comes with a quartz top, sink and faucet.",
      help: "A custom vanity is built to fit, which helps with odd wall lengths and plumbing that cannot move.",
      next: bath.finish,
      options: [
        {
          id: "single",
          label: "Single vanity",
          description: "30 to 36 inches wide, with one sink",
          badge: "Most popular",
          lineLabel: "Single vanity, quartz top and faucet",
          price: flat(PRICE.vanity.unitPrice),
        },
        {
          id: "double",
          label: "Double vanity",
          description: "60 to 72 inches wide, with two sinks",
          lineLabel: "Double vanity, quartz top and two sinks",
          price: flat(2900),
        },
        {
          id: "custom",
          label: "Custom-built vanity",
          description: "Made to measure in any size, wood and finish",
          lineLabel: "Custom-built vanity with quartz top",
          price: flat(3600),
        },
      ],
    },
    {
      id: bath.finish,
      type: "single",
      title: "What level of finish?",
      summary: "Finish level",
      subtitle: "Sets the grade of fixtures, hardware and trim throughout.",
      help: "Finish level touches almost every line of the job, so it moves the price more than any single item.",
      options: [
        {
          id: "standard",
          label: "Standard",
          description: "Trusted brands in chrome or brushed nickel, clean and durable",
        },
        {
          id: "designer",
          label: "Designer",
          description: "Upgraded fixtures in matte black or brass, with more tile and lighting detail",
          badge: "Most popular",
          price: times(1.1),
        },
        {
          id: "luxury",
          label: "Luxury",
          description: "Premium fixture lines, custom details and specialty finishes",
          price: times(1.2),
        },
      ],
    },
  ],
};

const safety = {
  mobility: "renovation-safety-mobility",
  doorway: "renovation-safety-doorway",
  tubEntry: "renovation-safety-tub-entry",
  grabBars: "renovation-safety-grab-bars",
  extras: "renovation-safety-extras",
  timing: "renovation-safety-timing",
} as const;

/*
 * Safety upgrades that keep the room as it is. A step-free shower in place of
 * the tub is a tub-to-shower conversion, priced in "Remodel my bathroom".
 * A walker or wheelchair takes a detour to the doorway, then every route
 * continues the same way:
 *   mobility → (doorway width) → tub entry → grab bars → add-ons → timing
 */
const bathroomSafety: CalcService = {
  id: "renovation-calc-bathroom-safety",
  name: "Make my bathroom safer",
  description: "Grab bars, a shower seat and an easier step into the tub, for aging in place or coming home after surgery.",
  icon: AccessibilityIcon,
  categoryId: CATEGORY.bathroom,
  basePrice: 650,
  baseLabel: "Safety assessment, setup and cleanup",
  duration: "1–2 days",
  firstQuestionId: safety.mobility,
  questions: [
    {
      id: safety.mobility,
      type: "single",
      title: "How does the person using the bathroom get around?",
      summary: "Mobility",
      subtitle: "If it's for more than one person, pick whoever needs the most help.",
      help: "It tells us which upgrades matter most, and whether a walker or wheelchair needs a wider doorway.",
      next: safety.tubEntry,
      options: [
        {
          id: "steady",
          label: "Steady on their feet",
          description: "Planning ahead, so the bathroom stays safe for years",
          icon: PersonStandingIcon,
        },
        {
          id: "unsteady",
          label: "A little unsteady",
          description: "Balance trouble, a cane, or getting back on their feet after surgery",
          icon: HandHelpingIcon,
        },
        {
          id: "walker",
          label: "With a walker",
          description: "A walker or rollator for most of the day",
          icon: PersonWalkingCaneIcon,
          next: safety.doorway,
        },
        {
          id: "wheelchair",
          label: "In a wheelchair",
          description: "Full time or for part of the day",
          icon: PersonWheelchairIcon,
          next: safety.doorway,
        },
      ],
    },
    {
      // Branch: only a walker or wheelchair needs the doorway measured, then the flow rejoins at the tub.
      id: safety.doorway,
      type: "single",
      title: "How wide is the bathroom doorway?",
      summary: "Doorway width",
      subtitle: "Measure the opening with the door fully open.",
      help: "A walker needs about 30 inches to get through and a wheelchair about 32. Many older bathroom doors are only 24 to 28 inches.",
      next: safety.tubEntry,
      options: [
        { id: "wide", label: "32 inches or more", description: "Wide enough as it is" },
        {
          id: "tight",
          label: "28 to 31 inches",
          description: "Swing-clear hinges move the door out of the way for about 2 more inches",
          lineLabel: "Swing-clear hinges for a wider opening",
          price: flat(240),
        },
        {
          id: "narrow",
          label: "Under 28 inches",
          description: "We widen the opening to 36 inches and hang a new door",
          lineLabel: "Doorway widened to 36 in, with a new door",
          price: flat(1650),
        },
        { id: "not-sure", label: "Not sure", description: "We'll measure it during the visit" },
      ],
    },
    {
      id: safety.tubEntry,
      type: "single",
      title: "Should we make the tub easier to step into?",
      summary: "Tub entry",
      help: "Stepping over a 15-inch tub wall is where many bathroom falls happen. Both options keep the tub you have. A roll-in shower in its place is a full tub-to-shower conversion.",
      next: safety.grabBars,
      options: [
        {
          id: "leave",
          label: "Keep the tub or shower as it is",
          description: "Stepping in is still easy, or there's no tub",
          icon: CircleOffIcon,
        },
        {
          id: "cut-out",
          label: "Step-through cut-out",
          description: "Part of the tub wall is cut away and sealed, so the step in is just a few inches",
          icon: FootprintsIcon,
          price: flat(1150),
        },
        {
          id: "door",
          label: "Step-through with a door",
          description: "The same cut-out, closed by a watertight door so baths still work",
          icon: DoorClosedIcon,
          price: flat(1950),
        },
      ],
    },
    {
      id: safety.grabBars,
      type: "number",
      title: "How many grab bars?",
      summary: "Grab bars with blocking",
      subtitle: "Each one is anchored to solid blocking inside the wall.",
      help: "Most bathrooms need three: beside the toilet, at the tub or shower entry and on the back wall. A bar held only by drywall anchors can pull out.",
      unit: "bars",
      min: 2,
      max: 6,
      step: 1,
      defaultValue: 3,
      // The book prices grab bars in pairs.
      pricePerUnit: PRICE.grabBars.unitPrice / 2,
      presets: [
        { label: "Tub or shower only", value: 2 },
        { label: "Plus the toilet", value: 3 },
        { label: "Around the room", value: 5 },
      ],
      next: safety.extras,
    },
    {
      id: safety.extras,
      type: "multi",
      title: "What else would help?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if grab bars are enough for now.",
      help: "These go in on the same visit as the grab bars, so adding one now costs less than a second trip later.",
      next: safety.timing,
      options: [
        {
          id: "seat",
          label: "Fold-down shower seat",
          description: "Folds flat against the wall when no one needs it",
          icon: PersonSittingIcon,
          badge: "Popular",
          price: flat(PRICE.showerSeat.unitPrice),
        },
        {
          id: "handheld",
          label: "Handheld shower on a slide bar",
          description: "Rinse off sitting down, with the head at any height",
          icon: ShowerHeadIcon,
          price: flat(PRICE.handheldShower.unitPrice),
        },
        {
          id: "comfort-toilet",
          label: "Comfort-height toilet",
          description: "About 2 inches taller, so sitting down and standing up take less effort",
          icon: ToiletIcon,
          price: flat(PRICE.toilet.unitPrice),
        },
        {
          id: "anti-scald",
          label: "Anti-scald shower valve",
          description: "Holds the temperature steady, so a flush elsewhere can't make the water scalding",
          icon: ThermometerIcon,
          price: flat(PRICE.showerValve.unitPrice),
        },
        {
          id: "floor",
          label: "Slip-resistant tile floor",
          description: "Matte porcelain that keeps its grip when it's wet",
          icon: LayersIcon,
          price: flat(1650),
        },
        {
          id: "night-light",
          label: "Motion-sensor night light",
          description: "Comes on by itself, so no one hunts for a switch at night",
          icon: MoonStarIcon,
          price: flat(280),
        },
      ],
    },
    {
      id: safety.timing,
      type: "single",
      title: "When do you need it done?",
      summary: "Timing",
      help: "Timing doesn't change the price. We keep install days open every week for safety work, so we can usually come within a week.",
      options: [
        {
          id: "asap",
          label: "As soon as possible",
          description: "Someone is coming home from the hospital or rehab",
          icon: TimerIcon,
        },
        {
          id: "few-weeks",
          label: "In the next few weeks",
          description: "Before it becomes urgent",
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

const kitchen = {
  size: "renovation-kitchen-size",
  cabinets: "renovation-kitchen-cabinets",
  layout: "renovation-kitchen-layout",
  counters: "renovation-kitchen-counters",
  appliances: "renovation-kitchen-appliances",
  extras: "renovation-kitchen-extras",
  timing: "renovation-kitchen-timing",
} as const;

const kitchenRemodel: CalcService = {
  id: "renovation-calc-kitchen",
  name: "Remodel my kitchen",
  description: "New cabinets, countertops and appliances, planned around the way you cook.",
  icon: CookingPotIcon,
  categoryId: CATEGORY.kitchen,
  basePrice: 11400,
  baseLabel: "Design, permit, demolition, backsplash and paint",
  duration: "4–8 weeks",
  firstQuestionId: kitchen.size,
  questions: [
    {
      id: kitchen.size,
      type: "number",
      title: "How big is your kitchen?",
      summary: "Kitchen size",
      subtitle: "Floor area in square feet. A rough number is fine.",
      help: "Flooring, lighting, drywall and paint all scale with the size of the room.",
      unit: "sq ft",
      min: 80,
      max: 220,
      step: 10,
      defaultValue: 150,
      pricePerUnit: 38,
      presets: [
        { label: "Galley or condo", value: 90 },
        { label: "Average kitchen", value: 150 },
        { label: "Large kitchen", value: 210 },
      ],
      next: kitchen.cabinets,
    },
    {
      id: kitchen.cabinets,
      type: "single",
      title: "What should we do with the cabinets?",
      summary: "Cabinets",
      help: "Cabinets are the biggest line in most kitchens. Refacing keeps the boxes and replaces everything you see.",
      next: kitchen.layout,
      options: [
        {
          // Skip ahead: refacing keeps the cabinet boxes where they are, so there is no layout to ask about.
          id: "reface",
          label: "Reface what I have",
          description: "New doors, drawer fronts and hardware on your existing cabinet boxes",
          lineLabel: "Cabinet refacing, new doors and drawer fronts",
          price: perUnit(58, kitchen.size),
          next: kitchen.counters,
        },
        {
          id: "semi-custom",
          label: "New semi-custom cabinets",
          description: "Plywood boxes and soft-close hardware in a wide range of sizes and finishes",
          badge: "Most popular",
          lineLabel: "New semi-custom cabinets",
          price: perUnit(100, kitchen.size),
        },
        {
          id: "custom",
          label: "New custom cabinets",
          description: "Built to order for your room in any wood, color and configuration",
          lineLabel: "New custom cabinets",
          price: perUnit(138, kitchen.size),
        },
      ],
    },
    {
      id: kitchen.layout,
      type: "single",
      title: "Are we keeping the layout?",
      summary: "Layout",
      help: "Leaving the sink, range and walls where they are avoids new plumbing, gas and structural work.",
      next: kitchen.counters,
      options: [
        {
          id: "keep",
          label: "Same layout",
          description: "Sink, range and refrigerator stay where they are",
          badge: "Saves the most",
        },
        {
          id: "move",
          label: "Move the sink or appliances",
          description: "New plumbing, gas and electrical runs to the new spots",
          price: flat(3400),
        },
        {
          id: "open-wall",
          label: "Open up a wall",
          description: "A wall removed or shortened, with a beam where the structure needs one",
          price: flat(6500),
        },
      ],
    },
    {
      id: kitchen.counters,
      type: "single",
      title: "Which countertops?",
      summary: "Countertops",
      subtitle: "Fabricated and installed, with the sink cutout.",
      help: "Priced from the size of your kitchen. Most have about one square foot of counter for every three of floor.",
      next: kitchen.appliances,
      options: [
        {
          id: "butcher-block",
          label: "Butcher block or laminate",
          description: "Warm, budget-friendly and easy to replace later",
          price: perUnit(18, kitchen.size),
        },
        {
          id: "quartz",
          label: "Quartz or granite",
          description: "Hard-wearing stone in a wide range of colors",
          badge: "Most popular",
          price: perUnit(28, kitchen.size),
        },
        {
          id: "premium-stone",
          label: "Quartzite or marble",
          description: "Dramatic veining in thicker slabs, sealed and finished by hand",
          price: perUnit(38, kitchen.size),
        },
      ],
    },
    {
      id: kitchen.appliances,
      type: "single",
      title: "What about appliances?",
      summary: "Appliances",
      help: "New packages include delivery, installation and hauling away the old ones.",
      next: kitchen.extras,
      options: [
        {
          id: "keep",
          label: "Keep mine",
          description: "We disconnect them, store them safely and put them back",
        },
        {
          id: "standard",
          label: "New stainless package",
          description: "Range, refrigerator, dishwasher and microwave hood",
          badge: "Most popular",
          price: flat(6200),
        },
        {
          id: "pro",
          label: "Chef's package",
          description: "A 36-inch pro range, built-in refrigerator, quiet dishwasher and vented hood",
          price: flat(12400),
        },
      ],
    },
    {
      id: kitchen.extras,
      type: "multi",
      title: "Want to add anything?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the basics.",
      help: "These are far easier to build in now than to add once the cabinets are set.",
      next: kitchen.timing,
      options: [
        {
          id: "island",
          label: "Island with seating",
          description: "A work surface with storage below and room for stools",
          icon: UtensilsIcon,
          badge: "Popular",
          price: flat(3900),
        },
        {
          id: "under-cabinet-lighting",
          label: "Under-cabinet lighting",
          description: "Dimmable LED strips that light the whole counter",
          icon: LightbulbIcon,
          price: flat(1150),
        },
        {
          id: "pantry",
          label: "Pantry cabinet",
          description: "Floor to ceiling, with roll-out shelves",
          icon: ArchiveIcon,
          price: flat(1650),
        },
        {
          id: "organizers",
          label: "Drawer organizers and pull-outs",
          description: "A trash pull-out, spice rack and cutlery dividers",
          icon: LayoutGridIcon,
          price: flat(600),
        },
      ],
    },
    {
      id: kitchen.timing,
      type: "single",
      title: "When would you like to start?",
      summary: "Timing",
      help: "Timing doesn't change the price. Cabinets take four to eight weeks to arrive, so it helps us plan your start date.",
      options: startTimingOptions,
    },
  ],
};

const floor = {
  area: "renovation-floor-area",
  material: "renovation-floor-material",
  existing: "renovation-floor-existing",
  subfloor: "renovation-floor-subfloor",
  stairs: "renovation-floor-stairs",
  steps: "renovation-floor-steps",
  timing: "renovation-floor-timing",
} as const;

const newFlooring: CalcService = {
  id: "renovation-calc-flooring",
  name: "New flooring or tile",
  description: "Hardwood, luxury vinyl or tile, installed over a subfloor we level and prepare.",
  icon: LayersIcon,
  categoryId: CATEGORY.flooring,
  basePrice: 1100,
  baseLabel: "Furniture moving, baseboard reset and cleanup",
  duration: "2–5 days",
  firstQuestionId: floor.area,
  questions: [
    {
      id: floor.area,
      type: "number",
      title: "How much floor are we covering?",
      summary: "Floor area",
      subtitle: "Total square feet across every room. A rough number is fine.",
      help: "Multiply each room's length by its width and add them up. We order extra for cuts and waste.",
      unit: "sq ft",
      min: 150,
      max: 800,
      step: 25,
      defaultValue: 400,
      presets: [
        { label: "One room", value: 200 },
        { label: "Main living area", value: 450 },
        { label: "Most of a floor", value: 750 },
      ],
      next: floor.material,
    },
    {
      id: floor.material,
      type: "single",
      title: "Which floor do you like?",
      summary: "Flooring",
      help: "Each price covers the flooring itself, underlayment and installation.",
      next: floor.existing,
      options: [
        {
          id: "lvp",
          label: "Luxury vinyl plank",
          description: "Waterproof, tough and the easiest on the budget",
          badge: "Most popular",
          price: perUnit(PRICE.lvp.unitPrice, floor.area),
        },
        {
          id: "engineered",
          label: "Engineered hardwood",
          description: "A real wood surface that handles humidity better than solid wood",
          price: perUnit(PRICE.hardwood.unitPrice, floor.area),
        },
        {
          id: "solid",
          label: "Solid hardwood",
          description: "Nailed down, sanded and finished on site, and refinishable for decades",
          price: perUnit(14.5, floor.area),
        },
        {
          id: "tile",
          label: "Porcelain tile",
          description: "The most durable choice for kitchens, baths and entries",
          price: perUnit(16, floor.area),
        },
      ],
    },
    {
      id: floor.existing,
      type: "single",
      title: "What are we removing?",
      summary: "Old floor removal",
      subtitle: "The floor that is there today.",
      help: "Carpet comes up fast. Tile and glued-down floors take the longest to remove.",
      next: floor.subfloor,
      options: [
        {
          id: "carpet",
          label: "Carpet",
          description: "Pulled up with the pad and tack strips",
          price: perUnit(0.9, floor.area),
        },
        {
          id: "vinyl-wood",
          label: "Vinyl, laminate or wood",
          description: "Lifted or scraped up, down to the subfloor",
          price: perUnit(1.5, floor.area),
        },
        {
          id: "tile",
          label: "Tile",
          description: "Chipped out and ground smooth, with dust control",
          price: perUnit(3, floor.area),
        },
        {
          id: "nothing",
          label: "Nothing, it's bare subfloor",
          description: "New construction, or the old floor is already out",
        },
      ],
    },
    {
      id: floor.subfloor,
      type: "single",
      title: "How is the floor underneath?",
      summary: "Subfloor condition",
      help: "New flooring only lies flat and stays quiet on a subfloor that is level and solid.",
      next: floor.stairs,
      options: [
        { id: "solid", label: "Flat and solid", description: "No dips, squeaks or soft spots" },
        {
          id: "uneven",
          label: "Some dips or squeaks",
          description: "We level the low spots and screw down loose panels",
          lineLabel: "Subfloor leveling and fastening",
          price: perUnit(1.75, floor.area),
        },
        { id: "not-sure", label: "Not sure", description: "We'll check it with a straightedge during the visit" },
      ],
    },
    {
      id: floor.stairs,
      type: "single",
      title: "Any stairs to cover?",
      summary: "Stairs",
      help: "Each step is cut and fitted by hand, so stairs are priced by the step.",
      next: floor.timing,
      options: [
        { id: "no", label: "No stairs", description: "Floors only" },
        {
          id: "yes",
          label: "Yes, include the stairs",
          description: "Treads and risers finished to match the new floor",
          next: floor.steps,
        },
      ],
    },
    {
      // Branch: only homes with stairs are asked for a step count, then the flow rejoins at timing.
      id: floor.steps,
      type: "number",
      title: "How many steps?",
      summary: "Stair treads and risers",
      subtitle: "Count each one you put a foot on.",
      help: "A full flight between floors is usually 13 to 15 steps.",
      unit: "steps",
      min: 2,
      max: 16,
      step: 1,
      defaultValue: 13,
      pricePerUnit: 110,
      presets: [
        { label: "A few steps", value: 3 },
        { label: "Full flight", value: 14 },
      ],
      next: floor.timing,
    },
    {
      id: floor.timing,
      type: "single",
      title: "When would you like it done?",
      summary: "Timing",
      help: "Flexible dates let us fit your floor between larger projects, and we pass that saving on to you.",
      options: [
        {
          id: "asap",
          label: "As soon as possible",
          description: "The old floor is damaged or already out",
          icon: TimerIcon,
        },
        {
          id: "few-weeks",
          label: "In the next few weeks",
          description: "I have a date I'd like it done by",
          icon: CalendarDaysIcon,
        },
        {
          id: "flexible",
          label: "I'm flexible",
          description: "Let us fit you into an open week and take 3% off",
          icon: PiggyBankIcon,
          badge: "Save 3%",
          lineLabel: "Flexible scheduling discount",
          price: times(0.97),
        },
      ],
    },
  ],
};

const basement = {
  size: "renovation-basement-size",
  bathroom: "renovation-basement-bathroom",
  roughIn: "renovation-basement-rough-in",
  bedroom: "renovation-basement-bedroom",
  extras: "renovation-basement-extras",
  timing: "renovation-basement-timing",
} as const;

const basementFinish: CalcService = {
  id: "renovation-calc-basement",
  name: "Finish my basement",
  description: "Framing, wiring, drywall and flooring that turn storage into living space.",
  icon: SofaIcon,
  categoryId: CATEGORY.basement,
  basePrice: 13900,
  baseLabel: "Design, permits, subpanel and stairway finish",
  duration: "6–10 weeks",
  firstQuestionId: basement.size,
  questions: [
    {
      id: basement.size,
      type: "number",
      title: "How much space are we finishing?",
      summary: "Finished area",
      subtitle: "Square feet of finished area, not the whole basement.",
      help: "Leave out the mechanical room and any storage you want to keep unfinished.",
      unit: "sq ft",
      min: 500,
      max: 1000,
      step: 50,
      defaultValue: 750,
      pricePerUnit: 36,
      presets: [
        { label: "A rec room", value: 500 },
        { label: "Most of the space", value: 750 },
        { label: "The whole level", value: 1000 },
      ],
      next: basement.bathroom,
    },
    {
      id: basement.bathroom,
      type: "single",
      title: "Do you want a bathroom down there?",
      summary: "Basement bathroom",
      help: "A basement bathroom adds more resale value than anything else on this list.",
      next: basement.bedroom,
      options: [
        { id: "none", label: "No bathroom", description: "Living space only", icon: CircleOffIcon },
        {
          id: "half",
          label: "Half bath",
          description: "A toilet and a sink",
          icon: ToiletIcon,
          price: flat(7800),
          next: basement.roughIn,
        },
        {
          id: "full",
          label: "Full bath with shower",
          description: "Toilet, vanity and a tiled shower",
          icon: ShowerHeadIcon,
          badge: "Most popular",
          price: flat(12800),
          next: basement.roughIn,
        },
      ],
    },
    {
      // Branch: only asked when a bathroom is added, then the flow rejoins at the bedroom question.
      id: basement.roughIn,
      type: "single",
      title: "Is the plumbing roughed in?",
      summary: "Plumbing rough-in",
      subtitle: "Look for capped pipes sticking up from the floor.",
      help: "Without a rough-in we cut the slab for new drains, and often add a pump to lift waste up to the sewer line.",
      next: basement.bedroom,
      options: [
        { id: "yes", label: "Yes, I see capped pipes", description: "The drains are already under the slab" },
        {
          id: "no",
          label: "No, it's bare concrete",
          description: "We cut the slab, run new drains and add an ejector pump if it needs one",
          lineLabel: "Slab cutting and new drain lines",
          price: flat(3600),
        },
        { id: "not-sure", label: "Not sure", description: "We'll check during the visit" },
      ],
    },
    {
      id: basement.bedroom,
      type: "single",
      title: "Will anyone sleep down there?",
      summary: "Bedroom",
      help: "Code requires an egress window in every basement bedroom, big enough to climb out of in a fire.",
      next: basement.extras,
      options: [
        { id: "no", label: "No bedroom", description: "Open living space only" },
        {
          id: "ready",
          label: "Yes, with a large window or door",
          description: "We frame the bedroom with a closet and a door",
          lineLabel: "Bedroom framing, closet and door",
          price: flat(1800),
        },
        {
          id: "needs-egress",
          label: "Yes, it needs an egress window",
          description: "We cut the foundation and add a code-size window and well",
          lineLabel: "Bedroom with a new egress window and well",
          price: flat(6200),
        },
      ],
    },
    {
      id: basement.extras,
      type: "multi",
      title: "Want to add anything?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the basics.",
      help: "Wiring and plumbing for these go in before the drywall, so they cost far less now than later.",
      next: basement.timing,
      options: [
        {
          id: "wet-bar",
          label: "Wet bar",
          description: "Cabinets, a countertop, a sink and a beverage fridge",
          icon: WineIcon,
          badge: "Popular",
          price: flat(4800),
        },
        {
          id: "sound-insulation",
          label: "Sound insulation",
          description: "Mineral wool in the ceiling to quiet footsteps and movie nights",
          icon: VolumeOffIcon,
          price: perUnit(2, basement.size),
        },
        {
          id: "media-wiring",
          label: "Home theater wiring",
          description: "In-wall speaker wire, a TV outlet and conduit for a projector",
          icon: TvIcon,
          price: flat(780),
        },
      ],
    },
    {
      id: basement.timing,
      type: "single",
      title: "When would you like to start?",
      summary: "Timing",
      help: "Timing doesn't change the price. Basement permits take two to four weeks, so it helps to start the drawings early.",
      options: startTimingOptions,
    },
  ],
};

const calculator: CalculatorConfig = {
  moduleId: MODULE_ID,
  headline: "Get a real price for your remodeling project",
  intro:
    "Pick your project, choose the finishes you like and watch the price change as you go. No phone call needed. When you're ready, we'll come out, measure and confirm it at no charge.",
  services: [bathroomRemodel, bathroomSafety, kitchenRemodel, newFlooring, basementFinish],
  // Remodels carry more unknowns than an equipment swap, so the range is a little wider than HVAC's.
  rangePct: 0.12,
  disclaimer:
    "This is an estimate based on your answers, not a final quote. We confirm your exact price after a free in-home design visit, because what is behind the walls, your final selections and local code can change the scope.",
  published: true,
};

/* ── 6. Module ─────────────────────────────────────────────────────────── */

/** Remodeling, led by bathrooms: the module with the richest calculator, where homeowners pick finishes to fit a budget. */
export const renovation: IndustryModule = {
  id: MODULE_ID,
  name: "Renovation",
  longName: "Home renovation & remodeling",
  tagline: "Bathroom, kitchen, flooring and basement remodels",
  description:
    "Everything a remodeling company needs to sell and run a project: a service catalog from bathrooms to small additions, a price book in square feet and linear feet, estimate templates, a workflow that runs from the design consult through inspections to the punch list, and a calculator where homeowners pick materials and features to fit their budget.",
  status: "live",
  icon: HammerIcon,
  tone: MODULE_TONES[MODULE_ID],
  monthlyPrice: 129,
  serviceCategories,
  workflow,
  priceBook,
  estimateTemplates,
  calculator,
  highlights: [
    "Homeowners price a bathroom, kitchen or basement online and land in your pipeline as a lead",
    "Bathroom calculator that follows the scope: full remodel, tub-to-shower conversion or refresh",
    "Price book in square feet and linear feet for tile, flooring, cabinetry and countertops",
    "Job workflow from design consult through rough-in inspection to the final walkthrough",
    "Selection reminders, progress updates and review requests sent through GoHighLevel",
  ],
};

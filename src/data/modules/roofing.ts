/**
 * Roofing — replacements, repairs, inspections and insurance claims, gutters,
 * skylights and exterior trim. Same layout as the HVAC reference module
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
 *
 * Roofing units: "sq" is a square (100 sq ft of roof, or of wall for siding),
 * "lf" a linear foot, "sheet" one 4 × 8 ft sheet of decking.
 */
import {
  AirVentIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CircleOffIcon,
  CircleQuestionMarkIcon,
  ClipboardCheckIcon,
  CloudLightningIcon,
  CloudRainIcon,
  DroneIcon,
  DropletsIcon,
  FileTextIcon,
  HammerIcon,
  HandshakeIcon,
  HouseIcon,
  KeyRoundIcon,
  LayersIcon,
  ShieldCheckIcon,
  SunIcon,
  TimerIcon,
  WindIcon,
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

const MODULE_ID: ModuleId = "roofing";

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
    id: "roofing-replacement",
    name: "Roof replacement",
    description: "Full tear-off and a new roof in asphalt, metal, tile or flat-roof membrane, permitted and warrantied.",
    jobTypes: [
      job("roofing-replacement-asphalt", "Asphalt shingle roof replacement", 16, 11500, 24000),
      job("roofing-replacement-metal", "Metal roof replacement (standing seam)", 36, 24000, 48000),
      job("roofing-replacement-tile", "Tile roof replacement (concrete or clay)", 40, 24000, 52000),
      job("roofing-replacement-flat-tpo", "Flat roof, TPO membrane", 16, 11000, 26000),
    ],
  },
  {
    id: "roofing-repair",
    name: "Roof repair",
    description: "Leaks, flashing and storm damage, fixed with matching materials and photos of the finished repair.",
    jobTypes: [
      job("roofing-repair-leak", "Roof leak repair", 2.5, 380, 1250),
      job("roofing-repair-flashing", "Flashing repair (chimney, wall or valley)", 3, 450, 1400),
      job("roofing-repair-storm-damage", "Storm damage repair (wind or hail)", 4, 550, 2800),
      job("roofing-repair-pipe-boot", "Pipe boot flashing repair", 1, 190, 420),
      job("roofing-repair-emergency-tarp", "Emergency roof tarp", 1.5, 350, 900),
    ],
  },
  {
    id: "roofing-inspections-claims",
    name: "Inspections & insurance claims",
    description: "Written, photo-documented reports for home sales and storm claims, plus the tune-ups that keep a roof going.",
    jobTypes: [
      job("roofing-inspections-claims-inspection", "Roof inspection with photo report", 1, 175, 295),
      job("roofing-inspections-claims-certification", "Roof inspection and certification letter", 1.5, 175, 395),
      job("roofing-inspections-claims-storm-report", "Storm damage report for an insurance claim", 2, 175, 350),
      job("roofing-inspections-claims-tune-up", "Roof maintenance tune-up", 2, 250, 600),
    ],
  },
  {
    id: "roofing-gutters",
    name: "Gutters & downspouts",
    description: "Seamless gutters formed on site, with guards, downspouts and the fascia repairs that go with them.",
    jobTypes: [
      job("roofing-gutters-seamless", "Seamless aluminum gutter installation", 6, 1200, 3600),
      job("roofing-gutters-downspouts", "Downspout installation or reroute", 1, 180, 450),
      job("roofing-gutters-rehang", "Gutter re-hang and reseal", 1.5, 180, 520),
      job("roofing-gutters-cleaning", "Gutter cleaning and tune-up", 1.5, 150, 380),
    ],
  },
  {
    id: "roofing-skylights-ventilation",
    name: "Skylights & ventilation",
    description: "Skylights, ridge vents and attic fans that bring in daylight and keep the roof deck dry and cool.",
    jobTypes: [
      job("roofing-skylights-ventilation-skylight", "Skylight installation", 3, 1300, 2800),
      job("roofing-skylights-ventilation-ridge-vent", "Ridge vent installation", 3, 500, 1400),
      job("roofing-skylights-ventilation-attic-fan", "Solar attic fan installation", 2, 650, 1300),
    ],
  },
  {
    id: "roofing-siding-trim",
    name: "Siding & exterior trim",
    description: "Fascia, soffit and siding work, done by the same crew so the whole exterior sheds water together.",
    jobTypes: [
      job("roofing-siding-trim-fascia-soffit", "Fascia and soffit installation", 8, 1200, 4200),
      job("roofing-siding-trim-siding-repair", "Siding repair", 4, 450, 1800),
      job("roofing-siding-trim-fiber-cement", "Fiber cement siding installation", 32, 18000, 38000),
    ],
  },
];

/** The category ids above, for filing price-book items, templates and calculator flows under them. */
const CATEGORY = {
  replacement: "roofing-replacement",
  repair: "roofing-repair",
  inspections: "roofing-inspections-claims",
  gutters: "roofing-gutters",
  skylights: "roofing-skylights-ventilation",
  siding: "roofing-siding-trim",
} as const;

/* ── 2. Job workflow ───────────────────────────────────────────────────── */

const workflow: WorkflowStage[] = [
  {
    id: "roofing-stage-inspection",
    name: "Inspection & measurement",
    description: "Measure the roof and document its condition before a single shingle is ordered.",
    checklist: [
      "Measure every roof plane, ridge, valley and eave",
      "Photograph shingles, flashing, vents and any storm damage",
      "Check the attic for leaks, ventilation and decking condition",
      "Count the existing layers and note pitch and access",
    ],
  },
  {
    id: "roofing-stage-permit-order",
    name: "Permit & material order",
    description: "Lock in the selections, the paperwork and the delivery so the crew starts on schedule.",
    checklist: [
      "Confirm the shingle line, color and accessories with the customer",
      "Reconcile the scope with the insurance estimate when there is a claim",
      "Pull the roofing permit and post it on site",
      "Order materials and schedule the rooftop delivery and dumpster",
    ],
  },
  {
    id: "roofing-stage-tear-off",
    name: "Tear-off & decking",
    description: "Strip the old roof and make the deck sound, with the home and yard protected.",
    checklist: [
      "Protect landscaping, siding and windows with tarps and plywood",
      "Tear off the old roofing down to the deck",
      "Replace soft or rotted decking and re-nail the deck to code",
      "Photograph the bare deck for the inspector and the customer file",
    ],
  },
  {
    id: "roofing-stage-dry-in",
    name: "Dry-in & flashing",
    description: "Make the roof watertight before any shingles go on.",
    checklist: [
      "Install drip edge, then ice and water shield at eaves and valleys",
      "Lay synthetic underlayment over the whole deck",
      "Replace step, wall and chimney flashing and every pipe boot",
      "Call for the dry-in inspection where the city requires one",
    ],
  },
  {
    id: "roofing-stage-install",
    name: "Roofing installation",
    description: "Lay the new roof to the manufacturer's specification so the warranty holds.",
    checklist: [
      "Install starter strip at the eaves and rakes",
      "Lay field shingles to the manufacturer's nailing pattern",
      "Cut in the ridge vent and cap the hips and ridges",
      "Seal exposed fasteners and paint vents to match",
    ],
  },
  {
    id: "roofing-stage-cleanup",
    name: "Cleanup & final inspection",
    description: "Leave the property cleaner than we found it and close out the permit.",
    checklist: [
      "Run a magnetic sweep of the yard, driveway and planting beds",
      "Clean the gutters and haul away the dumpster",
      "Pass the final building inspection",
    ],
  },
  {
    id: "roofing-stage-closeout",
    name: "Walkthrough & warranty",
    description: "Hand the roof over with its warranties and finish the paperwork.",
    checklist: [
      "Walk the finished roof and the photos with the customer",
      "Register the manufacturer warranty and hand over the workmanship warranty",
      "Send the completion certificate to the insurer and collect final payment",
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
  shingles: item("roofing-pb-architectural-shingles", "material", "Shingle roof system", "Architectural asphalt shingles", "sq", 165, 98, "Class A fire rating, 130 mph wind warranty, limited lifetime"),
  underlayment: item("roofing-pb-underlayment", "material", "Shingle roof system", "Synthetic underlayment with ice and water shield", "sq", 48, 25, "Ice barrier at eaves, valleys and penetrations, synthetic felt everywhere else"),
  dripEdge: item("roofing-pb-drip-edge", "material", "Shingle roof system", "Aluminum drip edge", "lf", 4, 2, "Color matched, at every eave and rake"),
  tearOff: item("roofing-pb-tear-off", "labor", "Shingle roof system", "Tear-off and disposal, one layer", "sq", 85, 47, "Stripped to the deck, dumpster and landfill fees included"),
  install: item("roofing-pb-shingle-install", "labor", "Shingle roof system", "Shingle installation", "sq", 135, 78, "Crew labor on a walkable pitch, with starter strip and ridge cap"),

  // One group per roof covering, so items suggested from a group never mix shingles, metal, tile and membrane.
  metalPanels: item("roofing-pb-standing-seam-panels", "material", "Metal roofing", "Standing seam metal panels, 24-gauge", "sq", 640, 395, "Concealed fasteners and a baked-on finish"),
  tpo: item("roofing-pb-tpo-membrane", "material", "Flat roofing", "TPO membrane, 60-mil", "sq", 310, 182, "Fully adhered, with heat-welded seams"),
  tile: item("roofing-pb-concrete-tile", "material", "Tile roofing", "Concrete roof tile", "sq", 380, 225, "Class A, 50-year limited warranty, set on battens over two-ply underlayment"),

  decking: item("roofing-pb-decking", "material", "Decking & flashing", "OSB decking, 7/16 in", "sheet", 98, 54, "4 × 8 ft sheet, replaced wherever the roof deck is soft or rotted"),
  pipeBoot: item("roofing-pb-pipe-boot", "material", "Decking & flashing", "Pipe boot flashing", "ea", 65, 30, "Around each plumbing vent"),
  stepFlashing: item("roofing-pb-step-flashing", "material", "Decking & flashing", "Step and wall flashing", "lf", 14, 7, "Where the roof meets a wall, dormer or chimney side"),
  chimneyFlashing: item("roofing-pb-chimney-flashing", "material", "Decking & flashing", "Chimney flashing kit, installed", "ea", 680, 365, "Apron, step and counter flashing cut into the mortar joints"),

  ridgeVent: item("roofing-pb-ridge-vent", "equipment", "Skylights & ventilation", "Ridge vent, installed", "ea", 560, 290, "Shingle-over vent with an external baffle, up to 40 feet of ridge"),
  skylight: item("roofing-pb-skylight", "equipment", "Skylights & ventilation", "Fixed skylight with flashing kit, installed", "ea", 1450, 860, "Deck mounted, 2 × 4 ft, laminated glass"),
  atticFan: item("roofing-pb-solar-attic-fan", "equipment", "Skylights & ventilation", "Solar attic fan, installed", "ea", 780, 430, "Thermostat controlled, no wiring needed"),

  gutter: item("roofing-pb-seamless-gutter", "material", "Gutters", "Seamless aluminum gutter, 5 in, installed", "lf", 9, 5, "Formed on site, with hidden hangers every 2 feet"),
  downspout: item("roofing-pb-downspout", "material", "Gutters", "Downspout, 2 × 3 in, installed", "ea", 110, 58, "Up to 10 feet, with elbows and straps"),
  gutterGuard: item("roofing-pb-gutter-guard", "material", "Gutters", "Micro-mesh gutter guard, installed", "lf", 8, 4, "Stainless mesh that keeps out leaves, needles and shingle grit"),
  gutterRemoval: item("roofing-pb-gutter-removal", "labor", "Gutters", "Removal and haul-away", "ea", 165, 82, "Old gutters and downspouts, taken down and recycled"),
  gutterCleaning: item("roofing-pb-gutter-cleaning", "labor", "Gutters", "Gutter cleaning and flush", "ea", 185, 88, "Every run and downspout cleared by hand, then flushed with a hose"),

  fascia: item("roofing-pb-fascia-board", "material", "Siding & trim", "Primed fascia board, 16 ft, installed", "ea", 230, 118, "1 × 6 board, caulked and ready for paint"),
  soffit: item("roofing-pb-vented-soffit", "material", "Siding & trim", "Vented aluminum soffit, installed", "lf", 18, 9, "Perforated panels that draw fresh air into the attic, with J-channel and trim"),
  siding: item("roofing-pb-fiber-cement-siding", "material", "Siding & trim", "Fiber cement lap siding, installed", "sq", 1050, 640, "Pre-primed planks, blind nailed and caulked, with a 30-year product warranty"),
  sidingRemoval: item("roofing-pb-siding-removal", "labor", "Siding & trim", "Siding removal and disposal", "sq", 95, 50, "Old siding stripped to the sheathing and hauled away"),
  houseWrap: item("roofing-pb-house-wrap", "material", "Siding & trim", "House wrap", "sq", 55, 28, "Weather-resistive barrier behind the new siding, taped at every seam"),
  trim: item("roofing-pb-fiber-cement-trim", "material", "Siding & trim", "Fiber cement trim, installed", "lf", 12, 6, "Corner, window and frieze boards, primed and caulked"),

  crew: item("roofing-pb-crew", "labor", "Labor", "Roofing crew (foreman and two roofers)", "hr", 235, 125, "Billed by the crew hour, with safety gear and equipment"),

  repairTech: item("roofing-pb-repair-tech", "labor", "Repairs & inspections", "Roof repair technician", "hr", 125, 60, "Billed in half-hour increments, sealants included"),
  inspection: item("roofing-pb-inspection", "labor", "Repairs & inspections", "Inspection with photo report", "ea", 195, 90, "Every slope, flashing and penetration, with photos of anything that needs attention"),
  certification: item("roofing-pb-certification-letter", "other", "Repairs & inspections", "Roof certification letter", "ea", 125, 58, "Signed statement that the roof is leak free, backed by a two-year guarantee"),
  tarp: item("roofing-pb-emergency-tarp", "other", "Repairs & inspections", "Emergency tarp-off", "ea", 425, 210, "Heavy-duty tarp fastened with battens, good for up to 30 days"),

  permit: item("roofing-pb-permit", "permit", "Permits & fees", "Building permit", "ea", 350, 225, "Roofing permit filed with the city, inspections scheduled"),
};

/**
 * The service categories that use each item, so a company narrowed to some of
 * them still has a price book that covers its work. "general" items go with
 * every job of the trade — the labor rates and the permit — and carry none.
 */
const USED_BY: Record<keyof typeof PRICE, string[] | "general"> = {
  // Skylights and vents are shingled back in; tune-ups replace a few.
  shingles: [CATEGORY.replacement, CATEGORY.repair, CATEGORY.inspections, CATEGORY.skylights],
  underlayment: [CATEGORY.replacement, CATEGORY.repair, CATEGORY.skylights],
  // Doubles as the gutter apron behind new gutters, and is re-hung with new fascia.
  dripEdge: [CATEGORY.replacement, CATEGORY.gutters, CATEGORY.siding],
  tearOff: [CATEGORY.replacement, CATEGORY.repair],
  install: [CATEGORY.replacement, CATEGORY.repair],
  metalPanels: [CATEGORY.replacement],
  tpo: [CATEGORY.replacement, CATEGORY.repair],
  tile: [CATEGORY.replacement],
  // Old skylights leave soft decking around them.
  decking: [CATEGORY.replacement, CATEGORY.repair, CATEGORY.skylights],
  pipeBoot: [CATEGORY.replacement, CATEGORY.repair, CATEGORY.inspections],
  // Skylight curbs, and every wall where new siding meets the roof.
  stepFlashing: [CATEGORY.replacement, CATEGORY.repair, CATEGORY.skylights, CATEGORY.siding],
  chimneyFlashing: [CATEGORY.replacement, CATEGORY.repair],
  // Their own category first: the price book files an item under its first category.
  ridgeVent: [CATEGORY.skylights, CATEGORY.replacement],
  skylight: [CATEGORY.skylights, CATEGORY.replacement],
  atticFan: [CATEGORY.skylights, CATEGORY.inspections],
  // Roofers sell gutters with a new roof; the replacement calculator offers them as an add-on.
  gutter: [CATEGORY.gutters, CATEGORY.replacement],
  downspout: [CATEGORY.gutters, CATEGORY.replacement],
  gutterGuard: [CATEGORY.gutters],
  gutterRemoval: [CATEGORY.gutters],
  gutterCleaning: [CATEGORY.gutters, CATEGORY.inspections],
  fascia: [CATEGORY.gutters, CATEGORY.siding],
  // Vented soffit is the intake half of attic ventilation.
  soffit: [CATEGORY.siding, CATEGORY.skylights],
  siding: [CATEGORY.siding],
  sidingRemoval: [CATEGORY.siding],
  houseWrap: [CATEGORY.siding],
  trim: [CATEGORY.siding],
  crew: "general",
  repairTech: "general",
  inspection: [CATEGORY.inspections, CATEGORY.repair],
  certification: [CATEGORY.inspections],
  // Storm claims often start with a tarp.
  tarp: [CATEGORY.repair, CATEGORY.inspections],
  permit: "general",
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
    id: "roofing-tpl-shingle-replacement",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.replacement,
    name: "Architectural shingle roof replacement, 25 squares",
    description: "Full tear-off and a new architectural shingle roof with underlayment, ridge vent, decking allowance and permit.",
    lineItems: [
      line(PRICE.tearOff, 25),
      // 25 squares of roof plus about 10% for waste, hips and valleys.
      line(PRICE.shingles, 28),
      line(PRICE.install, 25),
      line(PRICE.underlayment, 25),
      line(PRICE.dripEdge, 220),
      line(PRICE.ridgeVent, 1),
      line(PRICE.pipeBoot, 4),
      line(PRICE.decking, 3),
      line(PRICE.permit, 1),
    ],
    scope:
      "Tear off one layer of existing roofing down to the deck and install a new architectural shingle roof. Includes synthetic underlayment with ice and water shield at the eaves and valleys, new drip edge, starter strip, pipe boots, a ridge vent with matching ridge cap, an allowance for replacing damaged decking, the roofing permit and inspections, daily cleanup with a magnetic nail sweep, and haul-away of all debris.",
    usageCount: 64,
  },
  {
    id: "roofing-tpl-leak-repair",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.repair,
    name: "Roof leak and storm damage repair",
    description: "Damaged area opened up and rebuilt with new underlayment, flashing and matching shingles.",
    lineItems: [
      line(PRICE.repairTech, 3),
      line(PRICE.shingles, 1),
      line(PRICE.underlayment, 1),
      line(PRICE.stepFlashing, 12),
      line(PRICE.pipeBoot, 1),
      line(PRICE.decking, 1, true),
      line(PRICE.chimneyFlashing, 1, true),
    ],
    scope:
      "Find the source of the leak or the extent of the storm damage, remove the damaged shingles and underlayment around it, and rebuild the area with new underlayment, step flashing and matching architectural shingles. Includes a new pipe boot, sealing of exposed fasteners nearby, a water test before we leave, and photos of the finished repair for you and your insurer.",
    usageCount: 118,
  },
  {
    id: "roofing-tpl-gutters",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.gutters,
    name: "Seamless gutters and downspouts, 160 feet",
    description: "Old gutters removed and 5-inch seamless aluminum installed, with guards and fascia repair as options.",
    lineItems: [
      line(PRICE.gutter, 160),
      line(PRICE.downspout, 5),
      line(PRICE.gutterRemoval, 1),
      line(PRICE.gutterGuard, 160, true),
      line(PRICE.fascia, 2, true),
    ],
    scope:
      "Remove and haul away the existing gutters and install 5-inch seamless aluminum gutter along the eaves, formed on site in your choice of color, with downspouts where the water needs to go. Includes hidden hangers every two feet, sealed corners and end caps, and a water test of every run.",
    usageCount: 41,
  },
  {
    id: "roofing-tpl-inspection-tune-up",
    moduleId: MODULE_ID,
    categoryId: CATEGORY.inspections,
    name: "Roof inspection and tune-up",
    description: "Full inspection with a photo report, plus the small repairs that prevent most leaks.",
    lineItems: [
      line(PRICE.inspection, 1),
      line(PRICE.repairTech, 2),
      line(PRICE.pipeBoot, 2),
      line(PRICE.shingles, 1, true),
      line(PRICE.atticFan, 1, true),
    ],
    scope:
      "A full inspection of every slope, flashing and penetration, followed by the small repairs that prevent most leaks. Includes resealing exposed fasteners and flashing, two new pipe boots, clearing debris from the valleys and gutters, and a written report with photos of anything we recommend.",
    usageCount: 203,
  },
];

/* ── 5. Calculator ─────────────────────────────────────────────────────── */

/*
 * Authoring notes (the full set is in ./hvac.ts)
 * - Each service keeps its question ids in one object, so a mistyped `next`
 *   fails to compile. Question ids are unique across the whole module; option
 *   ids only within their question.
 * - Branch with an option's `next`: send one answer to an extra question that
 *   rejoins the main flow (storm damage → insurance claim), or skip ahead past
 *   a question that does not apply (flat roof → no pitch question).
 * - The engine names the price lines with each question's `summary`: "Roof
 *   pitch — Steep" for single choice, "Damaged area — 30 sq ft" for a priced
 *   number, the option label alone for multi choice. So give add-ons labels
 *   that stand on their own, and give an option a `lineLabel` where its
 *   wording would read oddly on an estimate ("Today, it's leaking").
 * - A multiplier scales everything priced before it, so question order matters:
 *   pitch and height scale the roof itself, never the add-ons asked after them.
 * - Validate with: node scripts/run-ts.mjs scripts/checks/calculator.check.ts
 */

/** Adds a fixed amount. A negative amount is a discount. */
const flat = (amount: number): CalcPriceEffect => ({ type: "flat", amount });

/** Adds `amount` for every unit answered in a number question, e.g. per roofing square. */
const perUnit = (amount: number, unitQuestionId: string): CalcPriceEffect => ({
  type: "per_unit",
  amount,
  unitQuestionId,
});

/** Scales the running subtotal: 1.05 adds 5%. */
const times = (factor: number): CalcPriceEffect => ({ type: "multiplier", factor });

const roof = {
  size: "roofing-roof-size",
  material: "roofing-roof-material",
  pitch: "roofing-roof-pitch",
  stories: "roofing-roof-stories",
  layers: "roofing-roof-layers",
  decking: "roofing-roof-decking",
  extras: "roofing-roof-extras",
} as const;

const roofReplacement: CalcService = {
  id: "roofing-calc-replacement",
  name: "Replace my roof",
  description: "A full tear-off and a new roof in shingles, metal, tile or flat-roof membrane, with permit and cleanup included.",
  icon: HouseIcon,
  categoryId: CATEGORY.replacement,
  basePrice: 2400,
  baseLabel: "Permit, dumpster, delivery and cleanup",
  duration: "1–3 days",
  popular: true,
  firstQuestionId: roof.size,
  questions: [
    {
      id: roof.size,
      type: "number",
      title: "How big is your roof?",
      summary: "Roof size",
      subtitle: "In roofing squares. One square covers 100 square feet of roof.",
      help: "Not sure? A single-story 1,800 sq ft home has about 22 squares. We measure the exact size before we quote.",
      unit: "squares",
      min: 15,
      max: 30,
      step: 1,
      defaultValue: 22,
      presets: [
        { label: "Smaller home", value: 17 },
        { label: "Average home", value: 22 },
        { label: "Larger home", value: 28 },
      ],
      next: roof.material,
    },
    {
      id: roof.material,
      type: "single",
      title: "Which roofing material?",
      // Each option prices the whole installed roof, so its line reads "New roof — Standing seam metal".
      summary: "New roof",
      subtitle: "Priced per square, installed.",
      help: "Every option includes tear-off of one layer, new underlayment, flashing and a workmanship warranty.",
      next: roof.pitch,
      options: [
        {
          id: "architectural",
          label: "Architectural shingles",
          description: "Dimensional asphalt shingles with a limited lifetime warranty",
          badge: "Most popular",
          price: perUnit(520, roof.size),
        },
        {
          id: "impact-resistant",
          label: "Impact-resistant shingles",
          description: "Class 4 hail rating, which earns an insurance discount in many states",
          icon: ShieldCheckIcon,
          price: perUnit(600, roof.size),
        },
        {
          id: "metal",
          label: "Standing seam metal",
          description: "Lasts 40 to 60 years, with no exposed fasteners to leak",
          price: perUnit(940, roof.size),
        },
        {
          id: "tile",
          label: "Concrete tile",
          description: "A 50-year roof with a classic look. We confirm the framing can carry the weight",
          price: perUnit(980, roof.size),
        },
        {
          // Skip ahead: a flat roof has no pitch to ask about.
          id: "tpo",
          label: "Flat roof membrane (TPO)",
          description: "A white, heat-welded membrane for flat and low-slope roofs",
          price: perUnit(690, roof.size),
          next: roof.stories,
        },
      ],
    },
    {
      id: roof.pitch,
      type: "single",
      title: "How steep is your roof?",
      summary: "Roof pitch",
      help: "Steeper roofs need harnesses and roof jacks, and the crew covers less roof each day.",
      next: roof.stories,
      options: [
        {
          id: "walkable",
          label: "Low or moderate",
          description: "You could walk on it comfortably",
          badge: "Most common",
        },
        {
          id: "steep",
          label: "Steep",
          description: "You would want a rope to stand on it",
          price: times(1.05),
        },
        {
          id: "very-steep",
          label: "Very steep",
          description: "Closer to a wall than a floor, like an A-frame or a mansard",
          price: times(1.1),
        },
        {
          id: "not-sure",
          label: "Not sure",
          description: "We'll measure the pitch during the visit",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      id: roof.stories,
      type: "single",
      title: "How tall is your home?",
      summary: "Home height",
      help: "Taller homes take more setup: longer ladders, material lifts and extra fall protection.",
      next: roof.layers,
      options: [
        { id: "one", label: "One story", description: "The roof edge is about 10 feet up" },
        { id: "two", label: "Two stories", description: "The roof edge is about 20 feet up", price: times(1.03) },
        { id: "three", label: "Three stories", description: "Lifts and extra safety lines", price: times(1.05) },
      ],
    },
    {
      id: roof.layers,
      type: "single",
      title: "How many layers are on the roof now?",
      summary: "Existing layers",
      subtitle: "Look at the roof edge. Stacked shingle edges mean more than one layer.",
      help: "Every layer has to come off before the new roof goes on. Tear-off of one layer is already in the price.",
      next: roof.extras,
      options: [
        {
          id: "one",
          label: "One layer",
          description: "Nothing to add",
          badge: "Most common",
        },
        {
          // Branch: a second layer usually hides tired decking, so only these roofs are asked to budget for it.
          id: "two",
          label: "Two layers",
          description: "A second layer adds tear-off labor and dump fees",
          icon: LayersIcon,
          lineLabel: "Second-layer tear-off and disposal",
          price: perUnit(45, roof.size),
          next: roof.decking,
        },
        {
          id: "not-sure",
          label: "Not sure",
          description: "We'll check during the inspection",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      id: roof.decking,
      type: "number",
      title: "How much decking should we plan for?",
      summary: "Decking allowance",
      subtitle: "Decking is the wood under the shingles. Roofs with two layers often hide soft spots.",
      help: "You only pay for the sheets we replace. Most two-layer roofs need three to six.",
      unit: "sheets",
      min: 0,
      max: 10,
      step: 1,
      defaultValue: 4,
      pricePerUnit: PRICE.decking.unitPrice,
      presets: [
        { label: "None", value: 0 },
        { label: "A few", value: 4 },
        { label: "Plan for more", value: 8 },
      ],
      next: roof.extras,
    },
    {
      id: roof.extras,
      type: "multi",
      title: "Want to add anything?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the roof.",
      help: "Adding these while the crew and the dumpster are on site costs less than a separate visit.",
      options: [
        {
          id: "ridge-vent",
          label: "Ridge vent",
          description: "Lets hot, damp air out along the peak, so the attic and the shingles last longer",
          icon: AirVentIcon,
          badge: "Popular",
          price: flat(PRICE.ridgeVent.unitPrice),
        },
        {
          id: "skylight",
          label: "Skylight replacement",
          description: "A new fixed skylight with its own flashing kit. The best time to swap an old one",
          icon: SunIcon,
          price: flat(PRICE.skylight.unitPrice),
        },
        {
          id: "gutters",
          label: "New seamless gutters",
          description: "5-inch aluminum gutters and downspouts, sized to your roof",
          icon: CloudRainIcon,
          price: perUnit(60, roof.size),
        },
      ],
    },
  ],
};

const repair = {
  cause: "roofing-repair-cause",
  claim: "roofing-repair-claim",
  size: "roofing-repair-size",
  access: "roofing-repair-access",
  extras: "roofing-repair-extras",
  timing: "roofing-repair-timing",
} as const;

const roofRepair: CalcService = {
  id: "roofing-calc-repair",
  name: "Repair a leak or damage",
  description: "A leak stopped, shingles replaced or storm damage fixed, with help on the insurance claim if you want it.",
  icon: HammerIcon,
  categoryId: CATEGORY.repair,
  basePrice: 345,
  baseLabel: "Repair visit, setup and sealants",
  duration: "2–4 hours",
  firstQuestionId: repair.cause,
  questions: [
    {
      id: repair.cause,
      type: "single",
      title: "What needs fixing?",
      summary: "Repair type",
      help: "The cause tells us which materials to load on the truck.",
      next: repair.size,
      options: [
        {
          id: "leak",
          label: "A leak",
          description: "A drip, or a water stain on a ceiling or wall",
          icon: DropletsIcon,
          badge: "Most common",
        },
        {
          id: "shingles",
          label: "Missing or damaged shingles",
          description: "Lifted, cracked or blown off",
          icon: WindIcon,
        },
        {
          id: "flashing",
          label: "Flashing or a vent",
          description: "Around a chimney, skylight, wall or pipe, where custom metal work takes longer",
          lineLabel: "Flashing or vent repair",
          price: flat(185),
        },
        {
          id: "storm",
          label: "Storm damage",
          description: "Hail, high wind or a fallen branch",
          icon: CloudLightningIcon,
          next: repair.claim,
        },
        {
          id: "not-sure",
          label: "Not sure",
          description: "We'll find the cause before any work starts",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      // Branch: only storm damage is asked about insurance, then the flow rejoins at the size of the damage.
      id: repair.claim,
      type: "single",
      title: "Do you want help with an insurance claim?",
      summary: "Insurance claim",
      subtitle: "Storm damage is usually covered by homeowners insurance.",
      help: "Claim help is free. We document the damage, meet your adjuster on the roof and write our estimate in the insurer's format.",
      next: repair.size,
      options: [
        {
          id: "help-me-file",
          label: "Yes, help me file",
          description: "We photograph the damage and walk you through the claim",
          icon: HandshakeIcon,
          badge: "No charge",
        },
        {
          id: "already-filed",
          label: "I've already filed",
          description: "Give us the claim number and we'll meet your adjuster",
          icon: FileTextIcon,
        },
        {
          id: "no-claim",
          label: "No, I'll pay myself",
          description: "For damage below your deductible, or if you'd rather not file",
        },
      ],
    },
    {
      id: repair.size,
      type: "number",
      title: "How big is the damaged area?",
      summary: "Damaged area",
      subtitle: "A rough guess is fine. A door is about 20 square feet.",
      help: "We measure on the roof before any work starts. Damage over 200 sq ft is quoted as a section replacement.",
      unit: "sq ft",
      min: 10,
      max: 200,
      step: 10,
      defaultValue: 30,
      pricePerUnit: 5.5,
      presets: [
        { label: "A few shingles", value: 10 },
        { label: "A door-sized patch", value: 30 },
        { label: "A whole section", value: 100 },
      ],
      next: repair.access,
    },
    {
      id: repair.access,
      type: "single",
      title: "How do we reach it?",
      summary: "Roof access",
      help: "Height and pitch decide the ladders and safety gear the repair needs.",
      next: repair.extras,
      options: [
        { id: "one-story", label: "One story, easy to walk", description: "A standard ladder and a short carry" },
        { id: "two-story", label: "Two stories", description: "Taller ladders and a safety line", price: flat(120) },
        {
          id: "steep",
          label: "Steep, or three stories",
          description: "A full harness setup and roof jacks",
          price: flat(180),
        },
      ],
    },
    {
      id: repair.extras,
      type: "multi",
      title: "Add anything while we're up there?",
      summary: "Add-ons",
      subtitle: "Optional. Each one saves a separate trip.",
      help: "Small jobs that are easy to do once the ladders are already up.",
      next: repair.timing,
      options: [
        {
          id: "decking",
          label: "New decking under the repair",
          description: "One sheet, for wood that has gone soft from the leak",
          price: flat(PRICE.decking.unitPrice),
        },
        {
          id: "pipe-boots",
          label: "Two new pipe boots",
          description: "Cracked rubber boots are the most common cause of small leaks",
          price: flat(2 * PRICE.pipeBoot.unitPrice),
        },
        {
          id: "inspection",
          label: "Full roof inspection",
          description: "Every slope and flashing checked, with a photo report",
          icon: ClipboardCheckIcon,
          price: flat(PRICE.inspection.unitPrice),
        },
      ],
    },
    {
      id: repair.timing,
      type: "single",
      title: "How soon do you need us?",
      summary: "Timing",
      help: "For an active leak we tarp the roof the same day, then come back for the permanent repair on the next dry day.",
      options: [
        {
          id: "this-week",
          label: "This week",
          description: "It isn't leaking right now",
          icon: CalendarDaysIcon,
        },
        {
          id: "two-days",
          label: "In the next two days",
          description: "Rain is coming and I'd like it done first",
          icon: CalendarClockIcon,
          lineLabel: "Rush scheduling, within two days",
          price: flat(85),
        },
        {
          id: "emergency",
          label: "Today, it's leaking",
          description: "Emergency tarp today, permanent repair on the next dry day",
          icon: TimerIcon,
          lineLabel: "Same-day emergency tarp",
          price: flat(265),
        },
      ],
    },
  ],
};

const gutter = {
  length: "roofing-gutter-length",
  material: "roofing-gutter-material",
  existing: "roofing-gutter-existing",
  fascia: "roofing-gutter-fascia",
  guards: "roofing-gutter-guards",
  stories: "roofing-gutter-stories",
  extras: "roofing-gutter-extras",
} as const;

const gutters: CalcService = {
  id: "roofing-calc-gutters",
  name: "Gutters & downspouts",
  description: "Seamless gutters formed on site to fit your home, with guards and downspouts where you need them.",
  icon: CloudRainIcon,
  categoryId: CATEGORY.gutters,
  basePrice: 300,
  baseLabel: "Downspouts, corners and end caps",
  duration: "4–6 hours",
  firstQuestionId: gutter.length,
  questions: [
    {
      id: gutter.length,
      type: "number",
      title: "How much gutter do you need?",
      summary: "Gutter length",
      subtitle: "Add up the roof edges that need gutters. A rough number is fine.",
      help: "One big step is about three feet. Most homes need 120 to 180 feet, and we measure exactly before we quote.",
      unit: "ft",
      min: 80,
      max: 180,
      step: 10,
      defaultValue: 140,
      pricePerUnit: PRICE.gutter.unitPrice,
      presets: [
        { label: "Front and back", value: 90 },
        { label: "Average home", value: 140 },
        { label: "All the way around", value: 180 },
      ],
      next: gutter.material,
    },
    {
      id: gutter.material,
      type: "single",
      title: "Which gutter material?",
      summary: "Gutter type",
      help: "Bigger gutters move more water. Steel shrugs off ladders and ice better than aluminum.",
      next: gutter.existing,
      options: [
        {
          id: "aluminum-5",
          label: "5-inch aluminum",
          description: "Seamless, in more than 20 colors, and right for most homes",
          badge: "Most popular",
        },
        {
          id: "aluminum-6",
          label: "6-inch aluminum",
          description: "Carries about 40% more water, for big or steep roofs and heavy rain",
          price: perUnit(1, gutter.length),
        },
        {
          id: "steel",
          label: "Galvanized steel",
          description: "A heavier gauge that stands up to ladders, ice and falling branches",
          price: perUnit(2, gutter.length),
        },
      ],
    },
    {
      id: gutter.existing,
      type: "single",
      title: "What is on the house now?",
      summary: "Existing gutters",
      help: "Taking down old gutters is when hidden wood damage shows up, so we ask about that next.",
      next: gutter.guards,
      options: [
        {
          id: "old-gutters",
          label: "Old gutters to remove",
          description: "We take them down and haul them away",
          badge: "Most common",
          lineLabel: "Old gutter removal and haul-away",
          price: flat(PRICE.gutterRemoval.unitPrice),
          next: gutter.fascia,
        },
        { id: "none", label: "No gutters yet", description: "A first-time install" },
      ],
    },
    {
      // Branch: only homes with old gutters are asked about the board those gutters hang from.
      id: gutter.fascia,
      type: "single",
      title: "How is the wood behind the gutters?",
      summary: "Fascia condition",
      subtitle: "The fascia is the board the gutters hang from.",
      help: "Overflowing gutters rot the fascia first, and new gutters need solid wood to hold their hangers.",
      next: gutter.guards,
      options: [
        { id: "solid", label: "Solid, as far as I can tell", description: "Nothing to add" },
        {
          id: "some-rot",
          label: "Soft or peeling in places",
          description: "We replace one 16-foot fascia board, primed and ready for paint",
          lineLabel: "Fascia board replacement, 16 ft",
          price: flat(PRICE.fascia.unitPrice),
        },
        {
          id: "not-sure",
          label: "Not sure",
          description: "We check once the old gutters are down, and price any repair before doing it",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      id: gutter.guards,
      type: "single",
      title: "Add gutter guards?",
      summary: "Gutter guards",
      help: "Guards keep leaves out, so the gutters need cleaning far less often. They pay off fastest under trees.",
      next: gutter.stories,
      options: [
        {
          id: "none",
          label: "No guards",
          description: "Plan on cleaning the gutters twice a year",
          icon: CircleOffIcon,
        },
        {
          id: "screens",
          label: "Mesh screens",
          description: "Aluminum screens that stop leaves and twigs",
          price: perUnit(4, gutter.length),
        },
        {
          id: "micro-mesh",
          label: "Micro-mesh guards",
          description: "Stainless mesh that also stops pine needles and shingle grit",
          badge: "Best protection",
          lineLabel: "Micro-mesh gutter guards",
          price: perUnit(PRICE.gutterGuard.unitPrice, gutter.length),
        },
      ],
    },
    {
      id: gutter.stories,
      type: "single",
      title: "How tall is your home?",
      summary: "Home height",
      help: "Second-story gutters take taller ladders and a second installer.",
      next: gutter.extras,
      options: [
        { id: "one", label: "One story", description: "Every gutter is reachable from a standard ladder" },
        {
          id: "split",
          label: "Part one story, part two",
          description: "A split-level, or two stories on one side",
          price: flat(80),
        },
        { id: "two", label: "Two stories", description: "Every gutter is on the upper roofline", price: flat(150) },
      ],
    },
    {
      id: gutter.extras,
      type: "multi",
      title: "Want to add anything?",
      summary: "Add-ons",
      subtitle: "Optional. Skip this if you only need the basics.",
      help: "Small parts that move water farther away from your foundation.",
      options: [
        {
          id: "extra-downspout",
          label: "Extra downspout",
          description: "Helps a long run drain during heavy rain",
          price: flat(PRICE.downspout.unitPrice),
        },
        {
          id: "extensions",
          label: "Downspout extensions",
          description: "Hinged extensions that carry water four feet from the foundation",
          price: flat(65),
        },
        {
          id: "splash-blocks",
          label: "Splash blocks",
          description: "A block under each downspout that stops erosion",
          price: flat(45),
        },
      ],
    },
  ],
};

const inspection = {
  purpose: "roofing-inspection-purpose",
  report: "roofing-inspection-report",
  claim: "roofing-inspection-claim",
  age: "roofing-inspection-age",
  extras: "roofing-inspection-extras",
  timing: "roofing-inspection-timing",
} as const;

/**
 * Charged for every inspection and credited toward any work that follows.
 * Deliberately not free: a $0 total would reach the pipeline as an empty estimate.
 */
const INSPECTION_VISIT_FEE = 95;

const roofInspection: CalcService = {
  id: "roofing-calc-inspection",
  name: "Roof inspection",
  description: "A trained set of eyes on your roof, for a home sale, a storm claim or simple peace of mind.",
  icon: ClipboardCheckIcon,
  categoryId: CATEGORY.inspections,
  basePrice: INSPECTION_VISIT_FEE,
  baseLabel: "Roof inspection visit",
  duration: "About 1 hour",
  firstQuestionId: inspection.purpose,
  questions: [
    {
      id: inspection.purpose,
      type: "single",
      title: "What is the inspection for?",
      summary: "Reason for inspection",
      help: "The visit fee is credited toward any repair or replacement you approve. A home sale needs a signed report, which costs more.",
      next: inspection.age,
      options: [
        {
          id: "maintenance",
          label: "A routine check-up",
          description: "A look at shingles, flashing and vents before small problems grow",
          icon: ClipboardCheckIcon,
          badge: "Most common",
        },
        {
          // Branch: storm inspections ask where the insurance claim stands.
          id: "storm",
          label: "Storm damage or a claim",
          description: "After hail or high wind, or when your insurer asks for an inspection",
          icon: CloudLightningIcon,
          next: inspection.claim,
        },
        {
          // Branch: a home sale asks which document the transaction needs.
          id: "real-estate",
          label: "Buying or selling a home",
          description: "A signed report with photos for the buyer, lender or insurer",
          icon: KeyRoundIcon,
          lineLabel: "Signed photo report for a home sale",
          // Brings the visit up to the price-book inspection with photo report.
          price: flat(PRICE.inspection.unitPrice - INSPECTION_VISIT_FEE),
          next: inspection.report,
        },
      ],
    },
    {
      id: inspection.claim,
      type: "single",
      title: "Where are you with the insurance claim?",
      summary: "Claim status",
      help: "We meet adjusters on the roof at no extra charge, so nothing gets missed in their report.",
      next: inspection.age,
      options: [
        { id: "not-filed", label: "I haven't filed", description: "I want to know if there is damage first" },
        {
          id: "open",
          label: "A claim is open",
          description: "We'll meet your adjuster on the roof",
          icon: HandshakeIcon,
        },
        {
          id: "denied",
          label: "It was denied or came in low",
          description: "We document what was missed and help you ask for a second look",
          icon: FileTextIcon,
        },
      ],
    },
    {
      id: inspection.report,
      type: "single",
      title: "What does the sale need?",
      summary: "Report type",
      help: "Lenders and insurers often ask for a certification on roofs older than 15 years.",
      next: inspection.age,
      options: [
        {
          id: "photo-report",
          label: "A photo report",
          description: "The condition of every slope, with the remaining life estimated",
        },
        {
          id: "certification",
          label: "A roof certification letter",
          description: "States that the roof is leak free, with a two-year guarantee behind it",
          lineLabel: PRICE.certification.name,
          price: flat(PRICE.certification.unitPrice),
        },
        {
          id: "not-sure",
          label: "Not sure",
          description: "We'll ask your agent what the lender wants",
          icon: CircleQuestionMarkIcon,
        },
      ],
    },
    {
      id: inspection.age,
      type: "number",
      title: "About how old is the roof?",
      summary: "Roof age",
      subtitle: "Your best guess is fine.",
      help: "Age tells the inspector what kind of wear to look for. It doesn't change the price.",
      unit: "years",
      min: 1,
      max: 40,
      step: 1,
      defaultValue: 15,
      presets: [
        { label: "Under 10 years", value: 5 },
        { label: "About 15", value: 15 },
        { label: "20 or older", value: 25 },
      ],
      next: inspection.extras,
    },
    {
      id: inspection.extras,
      type: "multi",
      title: "Add anything to the inspection?",
      summary: "Add-ons",
      subtitle: "Optional. Both add detail to the report you receive.",
      help: "The attic shows leaks and ventilation problems that can't be seen from the roof.",
      next: inspection.timing,
      options: [
        {
          id: "attic",
          label: "Attic and ventilation check",
          description: "Looks for moisture, mold and blocked vents from inside the attic",
          price: flat(45),
        },
        {
          id: "drone",
          label: "Drone photos of every slope",
          description: "High-resolution aerial photos, useful for claims and listings",
          icon: DroneIcon,
          price: flat(35),
        },
      ],
    },
    {
      id: inspection.timing,
      type: "single",
      title: "When do you need it?",
      summary: "Timing",
      help: "Timing doesn't change the price. Closings and adjuster visits go to the front of the line.",
      options: [
        {
          id: "two-days",
          label: "Within two days",
          description: "A closing date or an adjuster visit is coming up",
          icon: TimerIcon,
        },
        {
          id: "this-week",
          label: "This week",
          description: "Any day that works for you",
          icon: CalendarDaysIcon,
        },
        {
          id: "flexible",
          label: "No rush",
          description: "Fit me in when a crew is nearby",
          icon: CalendarClockIcon,
        },
      ],
    },
  ],
};

const calculator: CalculatorConfig = {
  moduleId: MODULE_ID,
  headline: "Get a real price for your roofing project",
  intro:
    "Answer a few quick questions and see your price range right away. No phone call needed. When you're ready, we'll come out, measure the roof and confirm it at no charge.",
  services: [roofReplacement, roofRepair, gutters, roofInspection],
  rangePct: 0.12,
  disclaimer:
    "This is an estimate based on your answers, not a final quote. We confirm your exact price after a free roof measurement and inspection, because decking, flashing and local code can change the scope.",
  published: true,
};

/* ── 6. Module ─────────────────────────────────────────────────────────── */

/** Roofing: replacements priced by the square, repairs, gutters and inspections, with a calculator for each. */
export const roofing: IndustryModule = {
  id: MODULE_ID,
  name: "Roofing",
  longName: "Roofing, gutters & exteriors",
  tagline: "Roof replacements, repairs, gutters and inspections",
  description:
    "Everything a roofing contractor needs to quote, schedule and finish the job: a service catalog from replacements to insurance claims, a price book in squares, linear feet and sheets of decking, estimate templates, a workflow that runs from measurement and permit through tear-off, dry-in and final inspection, and a calculator homeowners can use to price a new roof, a repair or gutters themselves.",
  status: "live",
  icon: HouseIcon,
  tone: MODULE_TONES[MODULE_ID],
  monthlyPrice: 99,
  serviceCategories,
  workflow,
  priceBook,
  estimateTemplates,
  calculator,
  highlights: [
    "Homeowners price a new roof by the square online and land in your pipeline as a lead",
    "Price book in roofing units: squares, linear feet and sheets of decking",
    "Job workflow from measurement and permit through tear-off, dry-in and final inspection",
    "Estimate templates for replacements, leak repairs, gutters and tune-ups",
    "Storm-season follow-ups and review requests sent through GoHighLevel",
  ],
};

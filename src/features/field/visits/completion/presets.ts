/**
 * Trade-specific shortcuts for writing up a visit on a phone: starter phrases
 * for the summary and the measurements each trade records on site. The copy
 * is trade-wide (never names a service line), so it holds for a company whose
 * module is narrowed to a few service categories — a bathroom-only remodeler
 * is never offered a kitchen.
 */
import type { AppointmentType, ModuleId } from "@/types";

export interface FindingPreset {
  label: string;
  /** Example value, shown as the input's placeholder. */
  example: string;
}

interface TradePresets {
  /** Starter phrases for a site visit (an assessment before an estimate). */
  assessment: readonly string[];
  /** Starter phrases for a maintenance visit. */
  maintenance: readonly string[];
  findings: readonly FindingPreset[];
}

const TRADES: Partial<Record<ModuleId, TradePresets>> = {
  hvac: {
    assessment: [
      "Walked the system with the homeowner and talked through the options.",
      "Existing equipment is at the end of its life; the customer wants good, better and best pricing.",
      "The comfort complaint is an airflow problem — measured static pressure and mapped the duct runs.",
      "Customer wants the work done before the next cold snap and asked about financing.",
    ],
    maintenance: [
      "Tune-up complete; the system is running within spec.",
      "One part is wearing and worth replacing before peak season.",
      "Replaced the filter and cleared the condensate line.",
    ],
    findings: [
      { label: "System age", example: "14 years" },
      { label: "Unit size", example: "3 ton" },
      { label: "Home size", example: "2,180 sq ft" },
      { label: "Static pressure", example: "0.92 in. w.c." },
      { label: "Refrigerant", example: "R-22" },
      { label: "Filter size", example: "16 × 25 × 1" },
    ],
  },
  plumbing: {
    assessment: [
      "Walked the home with the customer and located the main shut-off.",
      "The water heater is past its service life; rust at the base of the tank.",
      "Measured the space and confirmed fixture locations with the customer.",
      "Customer wants prices for both a repair and a replacement.",
    ],
    maintenance: [
      "Flushed the water heater and tested the relief valve.",
      "Checked every fixture and shut-off; no leaks found.",
      "Water pressure is high; recommended a pressure-reducing valve.",
    ],
    findings: [
      { label: "Water heater age", example: "12 years" },
      { label: "Tank size", example: "50 gal" },
      { label: "Pipe material", example: "Copper, some galvanized" },
      { label: "Water pressure", example: "85 psi" },
      { label: "Fixtures", example: "2 toilets, 3 sinks, 1 tub" },
      { label: "Shut-off", example: "Garage, left wall" },
    ],
  },
  roofing: {
    assessment: [
      "Inspected every slope and checked the decking from the attic.",
      "Shingles are past their life: granule loss, curling and lifted tabs on the south slope.",
      "Documented the storm damage with photos for the insurance claim.",
      "Customer wants the work done before the rainy season.",
    ],
    maintenance: [
      "Cleared the gutters and resealed the flashing at the chimney.",
      "Replaced a few lifted shingles; the roof is sound.",
      "Found two soft spots worth watching near the valley.",
    ],
    findings: [
      { label: "Roof squares", example: "24" },
      { label: "Pitch", example: "6/12" },
      { label: "Layers", example: "2" },
      { label: "Roof age", example: "18 years" },
      { label: "Decking", example: "Soft spots near the valley" },
      { label: "Gutters", example: "160 lf" },
    ],
  },
  renovation: {
    assessment: [
      "Walked the space with the homeowner and confirmed the layout they want.",
      "Measured the room and checked the subfloor and plumbing access.",
      "Customer wants to keep the existing layout to stay on budget.",
      "Both decision-makers were present; they want to start within six weeks.",
    ],
    maintenance: [
      "Checked the finished work; caulk and grout are holding up.",
      "Adjusted the doors and hardware; everything closes cleanly.",
      "Customer is happy with the space and asked about a second project.",
    ],
    findings: [
      { label: "Square footage", example: "85 sq ft" },
      { label: "Fixtures", example: "Tub, toilet, vanity" },
      { label: "Ceiling height", example: "8 ft" },
      { label: "Subfloor", example: "Solid, no soft spots" },
      { label: "Plumbing moves", example: "None" },
      { label: "Access", example: "Second floor, narrow stairs" },
    ],
  },
  electrical: {
    assessment: [
      "Checked the panel and the service size; photographed the panel schedule.",
      "The panel is at capacity, with no spare breaker spaces for the new circuits.",
      "Mapped the circuit runs and confirmed outlet and fixture locations.",
      "Customer wants the work done in one day to keep the outage short.",
    ],
    maintenance: [
      "Tested every GFCI and AFCI; all trip and reset correctly.",
      "Tightened the panel connections; no hot spots on the thermal scan.",
      "Smoke and CO detectors tested; two need replacing.",
    ],
    findings: [
      { label: "Panel amperage", example: "100 A" },
      { label: "Panel brand", example: "Square D" },
      { label: "Open spaces", example: "2" },
      { label: "Wiring", example: "Romex, some cloth" },
      { label: "Grounding", example: "Grounded at the meter" },
      { label: "Service", example: "Overhead, 120/240 V" },
    ],
  },
};

const FALLBACK: TradePresets = {
  assessment: [
    "Walked the property with the customer and confirmed the scope.",
    "Took measurements and photos of the existing conditions.",
    "Customer wants pricing at two levels.",
  ],
  maintenance: ["Service complete; everything checked out.", "Reviewed the findings with the customer."],
  findings: [
    { label: "Measurements", example: "12 × 14 ft" },
    { label: "Condition", example: "Fair, some wear" },
    { label: "Access", example: "Side gate, no steps" },
  ],
};

const FOLLOW_UP: readonly string[] = [
  "Checked the finished work with the customer; no issues found.",
  "Did one small touch-up on the spot.",
  "Customer is happy and agreed to leave a review.",
  "Customer asked for a price on a second project.",
];

/** Three or four tappable starters for the visit summary. */
export function starterPhrases(moduleId: ModuleId, type: AppointmentType): readonly string[] {
  const trade = TRADES[moduleId] ?? FALLBACK;
  if (type === "follow_up") return FOLLOW_UP;
  if (type === "maintenance") return trade.maintenance;
  return trade.assessment;
}

/** The measurements a technician of this trade usually records. */
export function findingPresets(moduleId: ModuleId): readonly FindingPreset[] {
  return (TRADES[moduleId] ?? FALLBACK).findings;
}

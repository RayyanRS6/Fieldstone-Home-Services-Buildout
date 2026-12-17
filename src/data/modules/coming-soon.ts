/**
 * Future-expansion industries. They appear in the module catalog with their
 * planned service menu and add-on price, but cannot be activated yet — so
 * there is no workflow, price book, estimate template or calculator behind them.
 */
import { BugIcon, PaintRollerIcon, SparklesIcon, TreesIcon, WarehouseIcon } from "lucide-react";
import type { IndustryModule, JobType } from "@/types";
import { MODULE_TONES } from "./tones";

/** One job type: typical crew hours on site and the usual price range. */
const job = (id: string, name: string, typicalHours: number, priceFrom: number, priceTo: number): JobType => ({
  id,
  name,
  typicalHours,
  priceFrom,
  priceTo,
});

type CatalogEntry = Pick<
  IndustryModule,
  | "id"
  | "name"
  | "longName"
  | "tagline"
  | "description"
  | "icon"
  | "monthlyPrice"
  | "serviceCategories"
  | "highlights"
>;

/** A catalog-only module: the identity and service menu of a live one, with the working parts left empty. */
const comingSoon = (entry: CatalogEntry): IndustryModule => ({
  ...entry,
  status: "coming_soon",
  tone: MODULE_TONES[entry.id],
  workflow: [],
  priceBook: [],
  estimateTemplates: [],
});

const landscaping = comingSoon({
  id: "landscaping",
  name: "Landscaping",
  longName: "Landscaping & lawn care",
  tagline: "Recurring lawn care and one-time outdoor projects",
  description:
    "Route-based lawn maintenance alongside planting, hardscape and irrigation projects, with per-square-foot pricing and seasonal upsells built in.",
  icon: TreesIcon,
  monthlyPrice: 69,
  serviceCategories: [
    {
      id: "landscaping-lawn-care",
      name: "Lawn care & maintenance",
      description: "Recurring visits that keep a yard healthy all season.",
      jobTypes: [
        job("landscaping-lawn-care-mowing", "Weekly mowing and edging", 1, 45, 95),
        job("landscaping-lawn-care-fertilization", "Fertilization and weed control", 1, 65, 140),
        job("landscaping-lawn-care-aeration", "Aeration and overseeding", 2, 160, 380),
      ],
    },
    {
      id: "landscaping-planting",
      name: "Planting & garden beds",
      description: "New beds, fresh sod and seasonal refreshes.",
      jobTypes: [
        job("landscaping-planting-beds", "Planting bed installation", 8, 900, 3500),
        job("landscaping-planting-sod", "Sod installation", 8, 1400, 4800),
        job("landscaping-planting-mulch", "Mulch and rock refresh", 4, 350, 1200),
      ],
    },
    {
      id: "landscaping-hardscape",
      name: "Hardscaping",
      description: "Patios, walls and walkways built to last.",
      jobTypes: [
        job("landscaping-hardscape-patio", "Paver patio", 24, 4500, 14000),
        job("landscaping-hardscape-retaining-wall", "Retaining wall", 16, 3200, 9500),
        job("landscaping-hardscape-walkway", "Paver or stone walkway", 12, 1800, 5500),
      ],
    },
    {
      id: "landscaping-irrigation",
      name: "Irrigation & lighting",
      description: "Sprinkler systems and low-voltage lighting, installed and serviced.",
      jobTypes: [
        job("landscaping-irrigation-install", "Sprinkler system installation", 12, 2800, 5500),
        job("landscaping-irrigation-service", "Sprinkler repair and winterization", 1.5, 95, 350),
        job("landscaping-irrigation-lighting", "Landscape lighting", 6, 1500, 4500),
      ],
    },
  ],
  highlights: [
    "Recurring routes for mowing and maintenance crews",
    "Per-square-foot pricing for sod, pavers and mulch",
    "Seasonal upsell campaigns sent through GoHighLevel",
  ],
});

const pestControl = comingSoon({
  id: "pest_control",
  name: "Pest control",
  longName: "Pest & termite control",
  tagline: "Protection plans and one-time treatments",
  description:
    "Quarterly service plans, termite work and wildlife jobs, with treatment records on every visit and renewals that run themselves.",
  icon: BugIcon,
  monthlyPrice: 59,
  serviceCategories: [
    {
      id: "pest-control-general",
      name: "General pest control",
      description: "Ants, roaches, spiders and seasonal invaders.",
      jobTypes: [
        job("pest-control-general-one-time", "One-time treatment", 1, 150, 350),
        job("pest-control-general-quarterly", "Quarterly protection plan visit", 0.75, 95, 160),
        job("pest-control-general-mosquito", "Mosquito and tick yard treatment", 0.75, 75, 140),
      ],
    },
    {
      id: "pest-control-termite",
      name: "Termite services",
      description: "Inspections, treatments and ongoing monitoring.",
      jobTypes: [
        job("pest-control-termite-inspection", "Termite inspection and report", 1, 85, 175),
        job("pest-control-termite-liquid", "Liquid barrier treatment", 6, 1200, 2800),
        job("pest-control-termite-bait", "Bait station system", 3, 900, 1800),
      ],
    },
    {
      id: "pest-control-wildlife",
      name: "Rodents & wildlife",
      description: "Trapping, exclusion and cleanup.",
      jobTypes: [
        job("pest-control-wildlife-exclusion", "Rodent exclusion and sealing", 4, 450, 1500),
        job("pest-control-wildlife-removal", "Wildlife removal", 2, 250, 700),
        job("pest-control-wildlife-attic", "Attic cleanup and sanitizing", 6, 1200, 3500),
      ],
    },
  ],
  highlights: [
    "Recurring service plans with automatic renewal reminders",
    "Treatment and product records logged on every visit",
    "Inspection-to-quote flow for termite and rodent jobs",
  ],
});

const cleaning = comingSoon({
  id: "cleaning",
  name: "Cleaning",
  longName: "Residential & commercial cleaning",
  tagline: "Recurring cleans, deep cleans and move-outs",
  description:
    "Pricing by bedrooms, bathrooms and square footage, with recurring schedules, crew checklists and photo proof for every clean.",
  icon: SparklesIcon,
  monthlyPrice: 59,
  serviceCategories: [
    {
      id: "cleaning-recurring",
      name: "Recurring home cleaning",
      description: "Weekly, biweekly and monthly visits.",
      jobTypes: [
        job("cleaning-recurring-biweekly", "Weekly or biweekly cleaning", 2.5, 120, 220),
        job("cleaning-recurring-monthly", "Monthly cleaning", 3, 160, 280),
      ],
    },
    {
      id: "cleaning-deep",
      name: "Deep & move-out cleaning",
      description: "Top-to-bottom cleans for a fresh start.",
      jobTypes: [
        job("cleaning-deep-clean", "Deep clean", 5, 250, 480),
        job("cleaning-deep-move-out", "Move-in or move-out clean", 6, 300, 600),
        job("cleaning-deep-post-construction", "Post-construction clean", 8, 450, 1200),
      ],
    },
    {
      id: "cleaning-specialty",
      name: "Specialty services",
      description: "Carpets, windows and exterior surfaces.",
      jobTypes: [
        job("cleaning-specialty-carpet", "Carpet cleaning", 2, 150, 400),
        job("cleaning-specialty-windows", "Window cleaning", 3, 180, 450),
        job("cleaning-specialty-pressure-washing", "Pressure washing", 3, 200, 550),
      ],
    },
    {
      id: "cleaning-commercial",
      name: "Office & commercial",
      description: "After-hours cleaning for small offices and storefronts.",
      jobTypes: [
        job("cleaning-commercial-office", "Office cleaning visit", 2, 90, 250),
        job("cleaning-commercial-floors", "Floor stripping and waxing", 5, 350, 900),
      ],
    },
  ],
  highlights: [
    "Instant pricing by bedrooms, bathrooms and square footage",
    "Recurring visits with crew checklists and photo proof",
    "Automatic rebooking and review requests after every clean",
  ],
});

const garageDoor = comingSoon({
  id: "garage_door",
  name: "Garage doors",
  longName: "Garage door installation & repair",
  tagline: "Same-day repairs and new door installs",
  description:
    "Flat-rate repair pricing for springs, cables and openers, plus a door configurator for replacements by size, style and insulation.",
  icon: WarehouseIcon,
  monthlyPrice: 59,
  serviceCategories: [
    {
      id: "garage-door-install",
      name: "Door installation",
      description: "Steel, insulated and custom doors, hung and balanced.",
      jobTypes: [
        job("garage-door-install-single", "Single-car door replacement", 4, 1100, 2400),
        job("garage-door-install-double", "Double-car door replacement", 5, 1600, 3800),
        job("garage-door-install-custom", "Custom or carriage-house door", 6, 3500, 8500),
      ],
    },
    {
      id: "garage-door-repair",
      name: "Repairs",
      description: "Broken springs, frayed cables and doors off the track.",
      jobTypes: [
        job("garage-door-repair-spring", "Spring replacement", 1, 220, 480),
        job("garage-door-repair-cable-roller", "Cable or roller repair", 1, 150, 350),
        job("garage-door-repair-off-track", "Off-track or panel repair", 1.5, 180, 650),
      ],
    },
    {
      id: "garage-door-openers",
      name: "Openers & smart access",
      description: "Quiet openers, keypads and phone control.",
      jobTypes: [
        job("garage-door-openers-install", "Opener installation", 2, 450, 850),
        job("garage-door-openers-smart", "Smart opener upgrade", 1, 150, 350),
      ],
    },
    {
      id: "garage-door-maintenance",
      name: "Maintenance",
      description: "Annual service that keeps doors quiet and safe.",
      jobTypes: [
        job("garage-door-maintenance-tune-up", "Tune-up and safety inspection", 0.75, 89, 149),
        job("garage-door-maintenance-weather-seal", "Weather seal replacement", 1, 120, 280),
      ],
    },
  ],
  highlights: [
    "Door configurator by size, style and insulation",
    "Same-day repair dispatch with flat-rate parts pricing",
    "Annual tune-up reminders sent through GoHighLevel",
  ],
});

const painting = comingSoon({
  id: "painting",
  name: "Painting",
  longName: "Painting & drywall",
  tagline: "Interior, exterior and drywall work, quoted room by room",
  description:
    "Room-by-room estimating from square footage, coats and prep level, with color selections and punch lists carried through to the final walkthrough.",
  icon: PaintRollerIcon,
  monthlyPrice: 69,
  serviceCategories: [
    {
      id: "painting-interior",
      name: "Interior painting",
      description: "Walls, ceilings, trim and cabinets.",
      jobTypes: [
        job("painting-interior-room", "Single room repaint", 6, 350, 900),
        job("painting-interior-whole-home", "Whole-home interior", 40, 3500, 9500),
        job("painting-interior-cabinets", "Cabinet refinishing", 24, 2800, 6500),
      ],
    },
    {
      id: "painting-exterior",
      name: "Exterior painting",
      description: "Siding, trim, decks and fences.",
      jobTypes: [
        job("painting-exterior-full", "Full exterior repaint", 48, 4500, 12000),
        job("painting-exterior-trim", "Trim, doors and shutters", 10, 800, 2400),
        job("painting-exterior-deck-fence", "Deck or fence staining", 8, 600, 2200),
      ],
    },
    {
      id: "painting-drywall",
      name: "Drywall",
      description: "Patches, new walls and texture work.",
      jobTypes: [
        job("painting-drywall-patch", "Patch and repair", 2, 150, 450),
        job("painting-drywall-hang-finish", "Hang and finish", 16, 1800, 5500),
        job("painting-drywall-texture", "Texture matching and popcorn removal", 8, 900, 2800),
      ],
    },
  ],
  highlights: [
    "Room-by-room estimates from square footage and coats",
    "Color and sheen selections saved to every job",
    "Progress photos and punch lists for the final walkthrough",
  ],
});

/** The five industries planned after launch, in catalog order. */
export const comingSoonModules: IndustryModule[] = [landscaping, pestControl, cleaning, garageDoor, painting];

/**
 * The industry module catalog. One file per module; the platform admin
 * activates any combination of live modules per company.
 */
import type { IndustryModule, ModuleId } from "@/types";
import { comingSoonModules } from "./coming-soon";
import { electrical } from "./electrical";
import { hvac } from "./hvac";
import { plumbing } from "./plumbing";
import { renovation } from "./renovation";
import { roofing } from "./roofing";

/** The five launch industries, in catalog order. */
export const LIVE_MODULES: IndustryModule[] = [hvac, plumbing, roofing, renovation, electrical];

/** Future expansion industries (shown in the catalog, not yet activatable). */
export const COMING_SOON_MODULES: IndustryModule[] = comingSoonModules;

/** Every module, live first. */
export const MODULES: IndustryModule[] = [...LIVE_MODULES, ...COMING_SOON_MODULES];

export const MODULE_BY_ID = Object.fromEntries(MODULES.map((m) => [m.id, m])) as Record<
  ModuleId,
  IndustryModule
>;

export { MODULE_TONES } from "./tones";

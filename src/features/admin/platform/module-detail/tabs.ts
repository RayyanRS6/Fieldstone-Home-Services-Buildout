import type { IndustryModule } from "@/types";

export type ModuleTab = "overview" | "services" | "workflow" | "price-book" | "templates" | "calculator" | "companies";

export const MODULE_TAB_LABEL: Record<ModuleTab, string> = {
  overview: "Overview",
  services: "Services",
  workflow: "Workflow",
  "price-book": "Price book",
  templates: "Templates",
  calculator: "Calculator",
  companies: "Companies",
};

const LIVE_TABS: ModuleTab[] = ["overview", "services", "workflow", "price-book", "templates", "calculator", "companies"];
/** A coming-soon module has a service menu and nothing behind it yet. */
const ROADMAP_TABS: ModuleTab[] = ["overview", "services"];

/** The tabs a module has, in order. */
export function tabsFor(mod: Pick<IndustryModule, "status">): ModuleTab[] {
  return mod.status === "live" ? LIVE_TABS : ROADMAP_TABS;
}

/** The tab named in the URL when the module has it; Overview otherwise. */
export function parseTab(value: unknown, available: readonly ModuleTab[]): ModuleTab {
  return available.find((tab) => tab === value) ?? "overview";
}

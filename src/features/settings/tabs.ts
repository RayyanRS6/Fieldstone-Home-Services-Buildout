import {
  BellIcon,
  BookOpenIcon,
  Building2Icon,
  FileStackIcon,
  LayersIcon,
  type LucideIcon,
  PlugZapIcon,
  ShieldCheckIcon,
} from "lucide-react";
import type { SettingsTab } from "@/app/paths";

export interface SettingsTabMeta {
  id: SettingsTab;
  /** Full name: the vertical nav, the tab's own heading and the breadcrumb. */
  label: string;
  /** One word or two for the phone tab row. */
  short: string;
  /** One line under the label in the vertical nav. */
  hint: string;
  icon: LucideIcon;
}

export interface SettingsTabGroup {
  label: string;
  tabs: SettingsTabMeta[];
}

export const SETTINGS_GROUPS: SettingsTabGroup[] = [
  {
    label: "Company",
    tabs: [
      {
        id: "company",
        label: "Company profile",
        short: "Company",
        hint: "Brand, contact details and hours",
        icon: Building2Icon,
      },
      {
        id: "integrations",
        label: "Integrations",
        short: "Integrations",
        // Short enough for the 15rem nav: "GoHighLevel connection and sync" was cut off at every width.
        hint: "GoHighLevel connection",
        icon: PlugZapIcon,
      },
    ],
  },
  {
    label: "Catalog",
    tabs: [
      {
        id: "services",
        label: "Industries & services",
        short: "Services",
        hint: "The service lines you offer",
        icon: LayersIcon,
      },
      {
        id: "price-book",
        label: "Price book",
        short: "Price book",
        hint: "Items, prices and margins",
        icon: BookOpenIcon,
      },
      {
        id: "templates",
        label: "Estimate templates",
        short: "Templates",
        hint: "Reusable quotes by service",
        icon: FileStackIcon,
      },
    ],
  },
  {
    label: "Access & alerts",
    tabs: [
      {
        id: "permissions",
        label: "Roles & permissions",
        short: "Permissions",
        hint: "Who can see and do what",
        icon: ShieldCheckIcon,
      },
      {
        id: "notifications",
        label: "Notifications",
        short: "Notifications",
        hint: "Alerts for you and your team",
        icon: BellIcon,
      },
    ],
  },
];

export const SETTINGS_TABS: SettingsTabMeta[] = SETTINGS_GROUPS.flatMap((group) => group.tabs);

export const DEFAULT_SETTINGS_TAB: SettingsTab = "company";

export function isSettingsTab(value: string | undefined): value is SettingsTab {
  return SETTINGS_TABS.some((tab) => tab.id === value);
}

export function settingsTabMeta(id: SettingsTab): SettingsTabMeta {
  return SETTINGS_TABS.find((tab) => tab.id === id) ?? SETTINGS_TABS[0];
}

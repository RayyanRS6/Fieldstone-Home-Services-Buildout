import { type ComponentType, type LazyExoticComponent, lazy } from "react";
import type { SettingsTab } from "@/app/paths";

type TabModule = Promise<{ default: ComponentType }>;

/** Each tab is its own chunk. */
const LOADERS: Record<SettingsTab, () => TabModule> = {
  company: () => import("./company/company-tab"),
  integrations: () => import("./integrations/integrations-tab"),
  services: () => import("./services/services-tab"),
  "price-book": () => import("./price-book/price-book-tab"),
  templates: () => import("./templates/templates-tab"),
  permissions: () => import("./permissions/permissions-tab"),
  notifications: () => import("./notifications/notifications-tab"),
};

export const TAB_CONTENT: Record<SettingsTab, LazyExoticComponent<ComponentType>> = {
  company: lazy(LOADERS.company),
  integrations: lazy(LOADERS.integrations),
  services: lazy(LOADERS.services),
  "price-book": lazy(LOADERS["price-book"]),
  templates: lazy(LOADERS.templates),
  permissions: lazy(LOADERS.permissions),
  notifications: lazy(LOADERS.notifications),
};

/** Warm a tab's chunk before it is opened (nav hover / focus), so switching never shows the fallback. */
export function preloadTab(tab: SettingsTab): void {
  void LOADERS[tab]();
}

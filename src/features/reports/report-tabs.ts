import { paths } from "@/app/paths";

export type ReportTab = "overview" | "sales" | "operations" | "team" | "financial";

export const REPORT_TABS: readonly { id: ReportTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "sales", label: "Sales" },
  { id: "operations", label: "Operations" },
  { id: "team", label: "Team" },
  { id: "financial", label: "Financial" },
];

/** The `?tab=` query param. */
export const TAB_PARAM = "tab";

export function parseReportTab(value: string | null): ReportTab {
  return REPORT_TABS.find((tab) => tab.id === value)?.id ?? "overview";
}

/** Reports opened on a tab (the overview needs no param). */
export function reportTabHref(tab: ReportTab): string {
  return tab === "overview" ? paths.app.reports : `${paths.app.reports}?${new URLSearchParams({ [TAB_PARAM]: tab })}`;
}

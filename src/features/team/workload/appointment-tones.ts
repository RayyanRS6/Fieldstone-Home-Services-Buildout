import { APPOINTMENT_TYPE } from "@/data/labels";
import type { AppointmentType } from "@/types";

/**
 * Timeline colours per kind of stop. Data colours, not status: the chart
 * palette plus one sky tint, never the brand orange (that is the now-line).
 */
export const TYPE_COLOR: Record<AppointmentType, string> = {
  job: "var(--chart-4)",
  site_visit: "var(--chart-5)",
  maintenance: "var(--color-sky-500)",
  follow_up: "var(--chart-3)",
};

export const TYPE_ORDER: readonly AppointmentType[] = ["job", "site_visit", "maintenance", "follow_up"];

export const TYPE_LEGEND = TYPE_ORDER.map((type) => ({ type, label: APPOINTMENT_TYPE[type].label, color: TYPE_COLOR[type] }));

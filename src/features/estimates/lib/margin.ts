import type { Tone } from "@/data/labels";

export type MarginHealth = "healthy" | "watch" | "low";

/** Where gross margin stops being healthy, and where it becomes a problem. */
export const MARGIN_THRESHOLDS = { healthy: 0.4, watch: 0.25 } as const;

export const MARGIN_HEALTH: Record<MarginHealth, { label: string; tone: Tone }> = {
  healthy: { label: "Healthy", tone: "success" },
  watch: { label: "Watch", tone: "warning" },
  low: { label: "Low", tone: "error" },
};

/** 40% and up is healthy, 25–40% worth watching, under 25% low. */
export function marginHealth(margin: number): MarginHealth {
  if (margin >= MARGIN_THRESHOLDS.healthy) return "healthy";
  if (margin >= MARGIN_THRESHOLDS.watch) return "watch";
  return "low";
}

import { type CSSProperties, createContext, useContext } from "react";
import type { Company } from "@/types";

/**
 * The company's colour as `--tenant` (and `--brand`, for shared components
 * that reach for the accent). Set on the flow itself, so it is right inside the
 * builder preview too, and again on anything portaled out of it (the drawer).
 */
export function tenantStyle(company: Pick<Company, "brandColor">): CSSProperties {
  return { "--tenant": company.brandColor, "--brand": company.brandColor } as CSSProperties;
}

export interface EstimatorContextValue {
  company: Company;
  /** Inside the calculator builder's live preview: nothing is sent, paddings are compact. */
  embedded: boolean;
}

export const EstimatorContext = createContext<EstimatorContextValue | null>(null);

/** The company and mode of the estimator around a screen. */
export function useEstimatorContext(): EstimatorContextValue {
  const value = useContext(EstimatorContext);
  if (!value) throw new Error("useEstimatorContext must be used inside <EstimatorFlow>");
  return value;
}

/** Room a screen's top keeps when it scrolls into view: the company header on the full page. */
export function scrollMarginClass(embedded: boolean): string {
  return embedded ? "scroll-mt-4" : "scroll-mt-24";
}

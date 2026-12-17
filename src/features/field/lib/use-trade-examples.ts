import { useMemo } from "react";
import { useCatalog } from "@/store";

export interface TradeExamples {
  /** A job this company sells, e.g. "Full bathroom remodel". */
  job?: string;
  /** A material from its own price book, e.g. "Porcelain floor tile". */
  material?: string;
}

/**
 * Example copy for form placeholders, taken from what the open company sells —
 * so a bathroom-only remodeler is never shown a water heater as the example,
 * and a roofer never sees PEX fittings.
 */
export function useTradeExamples(): TradeExamples {
  const { categories, priceBook } = useCatalog();
  return useMemo(
    () => ({
      job: categories.find((category) => category.jobTypes.length > 0)?.jobTypes[0]?.name,
      material: priceBook.find((item) => item.kind === "material")?.name,
    }),
    [categories, priceBook],
  );
}

import type { ReactElement } from "react";
import { EstimateBuilder } from "./builder/estimate-builder";
import { LockedEstimate } from "./builder/locked-estimate";
import { useBuilderSeed } from "./builder/use-builder-seed";

/**
 * /app/estimates/new — the job estimator. Deep links: ?lead= (prefill from a
 * lead and link it), ?customer=, ?edit= (a saved draft).
 */
export default function EstimateBuilderPage(): ReactElement {
  const seed = useBuilderSeed();
  if (seed.locked) return <LockedEstimate estimate={seed.locked} />;
  // A new deep link starts the form over.
  return <EstimateBuilder key={seed.key} seed={seed} />;
}

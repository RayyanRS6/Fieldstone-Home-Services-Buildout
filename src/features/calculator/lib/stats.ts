import { subDays } from "date-fns";
import { linkParams, paths } from "@/app/paths";
import type { Lead, ModuleId } from "@/types";

export interface CalculatorStats {
  /** Leads the calculator created for this industry in the last 30 days. */
  submissions: number;
  /** Calculator leads for this industry that became won jobs. */
  won: number;
  /** All calculator leads for this industry on record. */
  leads: number;
  /** Mean value of those leads (what customers priced), or undefined when there are none. */
  average?: number;
}

/**
 * The industry's calculator leads, narrowed to the service categories the platform grants the company (their
 * names): a scope narrowed later leaves the other lines' old leads out.
 */
export function calculatorLeadStats(
  leads: readonly Lead[],
  moduleId: ModuleId,
  inScope: ReadonlySet<string>,
  now: Date,
): CalculatorStats {
  const since = subDays(now, 30).getTime();
  let submissions = 0;
  let won = 0;
  let count = 0;
  let total = 0;
  for (const lead of leads) {
    if (lead.source !== "calculator" || lead.moduleId !== moduleId || !inScope.has(lead.serviceCategory)) continue;
    count += 1;
    total += lead.value;
    if (lead.stage === "won") won += 1;
    if (new Date(lead.createdAt).getTime() >= since) submissions += 1;
  }
  return { submissions, won, leads: count, average: count > 0 ? Math.round(total / count) : undefined };
}

/** The public estimator, opened on one industry: a path for links inside the app. */
export function estimatorPath(slug: string, moduleId?: ModuleId): string {
  const base = paths.estimate(slug);
  return moduleId ? `${base}?${new URLSearchParams({ [linkParams.module]: moduleId }).toString()}` : base;
}

/** The same link as a full URL, for copying, sharing and the embed snippet. */
export function estimatorUrl(slug: string, moduleId?: ModuleId): string {
  return `${window.location.origin}${estimatorPath(slug, moduleId)}`;
}

export function embedSnippet(url: string, companyName: string): string {
  return [
    `<iframe`,
    `  src="${url}"`,
    `  title="${companyName.replaceAll('"', "&quot;")} — instant estimate"`,
    `  width="100%" height="780" loading="lazy"`,
    `  style="border:0;border-radius:16px"`,
    `></iframe>`,
  ].join("\n");
}

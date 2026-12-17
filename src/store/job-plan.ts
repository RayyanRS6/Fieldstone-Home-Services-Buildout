/**
 * What a job created in the app from an estimate is: the kind of work, its
 * title, its tasks and how long it runs — worked out the way the seeded jobs
 * are (src/data/gen/jobs.ts), so a converted job looks like its neighbours: a
 * diagnostic call never gets "Complete the Manual J load calculation", and a
 * job from a customer-built estimate is named after the work ("Full bathroom
 * remodel"), not after the calculator flow ("Remodel my bathroom").
 */
import { buildTrades, type JobTypeRef, similarity, type TradeModule, tokens } from "@/data/gen/catalog";
import { metroFor } from "@/data/gen/geo";
import { planTasks } from "@/data/gen/tasks";
import type { Company, Estimate, Lead } from "@/types";

export interface JobPlan {
  title: string;
  /** Category name, the way leads and jobs store it. */
  serviceCategory: string;
  /** In workflow order; `stage` is the index of the task's workflow stage. */
  tasks: { label: string; stageId: string; stage: number }[];
  /** Workdays on site for one technician. */
  days: number;
}

/** A job never runs longer than this many workdays on the calendar it is first booked onto. */
const MAX_DAYS = 30;

/**
 * The catalog job type an estimate is for: the one its template quotes; otherwise, within the category the
 * estimate was filed under (its calculator flow's category, else its lead's), the one its title names best
 * and its price could buy.
 */
function jobTypeFor(trade: TradeModule, estimate: Estimate, lead: Lead | undefined, price: number): JobTypeRef | undefined {
  const quoted = estimate.templateId ? trade.jobTypes.find((ref) => ref.template?.id === estimate.templateId) : undefined;
  if (quoted) return quoted;

  const flowCategory =
    estimate.origin === "calculator" ? trade.services.find((entry) => entry.service.name === estimate.title)?.category : undefined;
  const categoryName = flowCategory?.name ?? lead?.serviceCategory;
  const inCategory = trade.jobTypes.filter((ref) => ref.category.name === categoryName);
  const pool = inCategory.length > 0 ? inCategory : trade.jobTypes;

  const asked = tokens(`${estimate.title} ${lead?.title ?? ""}`);
  let best: JobTypeRef | undefined;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const ref of pool) {
    const affordable = price >= ref.type.priceFrom * 0.8 && price <= ref.type.priceTo * 1.75;
    const middle = Math.max(1, (ref.type.priceFrom + ref.type.priceTo) / 2);
    // Words decide first, then whether the price fits the job, then how close it sits to the job's usual price.
    const score = similarity(asked, tokens(ref.type.name)) * 10 + (affordable ? 5 : 0) - Math.abs(Math.log(Math.max(1, price) / middle));
    if (score > bestScore) {
      best = ref;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Plan the job an accepted estimate turns into. Undefined when the company no
 * longer sells the estimate's industry — the caller falls back to the module's
 * plain workflow.
 * @param price what the job is worth (the estimate's subtotal after discount)
 */
export function planJob(
  company: Pick<Company, "id" | "modules" | "serviceScope" | "city" | "state" | "phone">,
  estimate: Estimate,
  lead: Lead | undefined,
  price: number,
): JobPlan | undefined {
  if (!company.modules.includes(estimate.moduleId)) return undefined;
  const [trade] = buildTrades({ ...company, modules: [estimate.moduleId] }, metroFor(company), 0);
  if (!trade) return undefined;
  const ref = jobTypeFor(trade, estimate, lead, price);
  if (!ref) return undefined;

  // A permit is pulled when the estimate carries one; a customer-built estimate prices the work the trade permits anyway.
  const permit =
    estimate.lineItems.some((line) => !line.optional && (line.kind === "permit" || /permit/i.test(line.name))) ||
    (estimate.origin === "calculator" && trade.profile.permitted.test(ref.title));

  return {
    title: estimate.origin === "calculator" ? ref.title : estimate.title,
    serviceCategory: lead?.serviceCategory ?? ref.category.name,
    tasks: planTasks(trade, ref, permit).map(({ label, stageId, stage }) => ({ label, stageId, stage })),
    days: Math.min(MAX_DAYS, Math.max(1, Math.ceil(ref.type.typicalHours / 8))),
  };
}

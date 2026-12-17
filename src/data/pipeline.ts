import type { LeadStageId, PipelineStage } from "@/types";

/**
 * The sales pipeline. Mirrors a GoHighLevel opportunity pipeline 1:1 — moving
 * a card here updates the opportunity's stage there (and vice versa).
 */
export const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: "new",
    name: "New lead",
    description: "Just came in — not contacted yet",
    probability: 0.1,
    ghlStageName: "New Lead",
    dot: "bg-[#f39f64] dark:bg-[#9e4421]",
  },
  {
    id: "contacted",
    name: "Contacted",
    description: "We've spoken and qualified the request",
    probability: 0.2,
    ghlStageName: "Contacted",
    dot: "bg-[#f46e1a] dark:bg-[#cd571b]",
  },
  {
    id: "visit_scheduled",
    name: "Site visit",
    description: "Visit booked or done — estimate pending",
    probability: 0.4,
    ghlStageName: "Appointment Booked",
    dot: "bg-[#d2520f] dark:bg-[#f0772d]",
  },
  {
    id: "estimate_sent",
    name: "Estimate sent",
    description: "Waiting on the customer's decision",
    probability: 0.6,
    ghlStageName: "Estimate Sent",
    dot: "bg-[#a43e13] dark:bg-[#faa969]",
  },
  {
    id: "negotiation",
    name: "Negotiation",
    description: "Adjusting scope, price or timing",
    probability: 0.8,
    ghlStageName: "Negotiation",
    dot: "bg-[#79311b] dark:bg-[#ffcb94]",
  },
  {
    id: "won",
    name: "Won",
    description: "Accepted — ready to schedule the job",
    probability: 1,
    ghlStageName: "Won",
    dot: "bg-success",
  },
  {
    id: "lost",
    name: "Lost",
    description: "Declined or gone cold",
    probability: 0,
    ghlStageName: "Lost",
    dot: "bg-destructive",
  },
];

export const STAGE_BY_ID = Object.fromEntries(PIPELINE_STAGES.map((s) => [s.id, s])) as Record<
  LeadStageId,
  PipelineStage
>;

/** Stages that count as open pipeline (everything except won / lost). */
export const OPEN_STAGE_IDS: LeadStageId[] = [
  "new",
  "contacted",
  "visit_scheduled",
  "estimate_sent",
  "negotiation",
];

/**
 * The life of a job as GoHighLevel sees it: the events Fieldstone sends while
 * work moves along, in order. The trigger map draws these as a track and hangs
 * every workflow under the event it listens to.
 */
import {
  CalendarCheckIcon,
  CalendarClockIcon,
  CircleCheckBigIcon,
  ClipboardCheckIcon,
  FileCheckIcon,
  HardHatIcon,
  type LucideIcon,
  ReceiptTextIcon,
  SendIcon,
  UserPlusIcon,
  UserXIcon,
} from "lucide-react";
import { JOB_STATUS } from "@/data/labels";
import { STAGE_BY_ID } from "@/data/pipeline";
import type { Automation, AutomationTriggerType, JobStatus, LeadStageId } from "@/types";

export type LifecycleNodeId =
  | "new_lead"
  | "appointment_booked"
  | "site_visit_completed"
  | "estimate_sent"
  | "estimate_accepted"
  | "job_scheduled"
  | "job_in_progress"
  | "job_completed"
  | "invoice_overdue"
  | "lead_lost";

export interface LifecycleNode {
  id: LifecycleNodeId;
  label: string;
  icon: LucideIcon;
}

/** The main track, in the order work happens. */
export const LIFECYCLE: readonly LifecycleNode[] = [
  { id: "new_lead", label: "New lead", icon: UserPlusIcon },
  { id: "appointment_booked", label: "Appointment booked", icon: CalendarCheckIcon },
  { id: "site_visit_completed", label: "Site visit completed", icon: ClipboardCheckIcon },
  { id: "estimate_sent", label: "Estimate sent", icon: SendIcon },
  { id: "estimate_accepted", label: "Estimate accepted", icon: FileCheckIcon },
  { id: "job_scheduled", label: "Job scheduled", icon: CalendarClockIcon },
  { id: "job_in_progress", label: "Job in progress", icon: HardHatIcon },
  { id: "job_completed", label: "Job completed", icon: CircleCheckBigIcon },
  { id: "invoice_overdue", label: "Invoice overdue", icon: ReceiptTextIcon },
];

/** Off the track: a lead can be lost at any stage. */
export const LEAD_LOST_NODE: LifecycleNode = { id: "lead_lost", label: "Lead lost", icon: UserXIcon };

export const NODE_BY_ID = Object.fromEntries(
  [...LIFECYCLE, LEAD_LOST_NODE].map((node) => [node.id, node]),
) as Record<LifecycleNodeId, LifecycleNode>;

const STAGE_NODE: Record<LeadStageId, LifecycleNodeId> = {
  new: "new_lead",
  contacted: "new_lead",
  visit_scheduled: "appointment_booked",
  estimate_sent: "estimate_sent",
  negotiation: "estimate_sent",
  won: "estimate_accepted",
  lost: "lead_lost",
};

const JOB_STATUS_NODE: Record<JobStatus, LifecycleNodeId> = {
  scheduled: "job_scheduled",
  in_progress: "job_in_progress",
  on_hold: "job_in_progress",
  completed: "job_completed",
  invoiced: "job_completed",
  cancelled: "job_scheduled",
};

type DirectTrigger = Exclude<AutomationTriggerType, "lead_stage_changed" | "job_status_changed">;

const TRIGGER_NODE: Record<DirectTrigger, LifecycleNodeId> = {
  lead_created: "new_lead",
  appointment_booked: "appointment_booked",
  appointment_reminder: "appointment_booked",
  site_visit_completed: "site_visit_completed",
  estimate_sent: "estimate_sent",
  estimate_not_viewed: "estimate_sent",
  estimate_accepted: "estimate_accepted",
  job_scheduled: "job_scheduled",
  job_completed: "job_completed",
  invoice_overdue: "invoice_overdue",
};

/** The lifecycle event a workflow listens to. */
export function lifecycleNodeOf(trigger: Automation["trigger"]): LifecycleNodeId {
  if (trigger.type === "lead_stage_changed") return trigger.stage ? STAGE_NODE[trigger.stage] : "new_lead";
  if (trigger.type === "job_status_changed") return trigger.jobStatus ? JOB_STATUS_NODE[trigger.jobStatus] : "job_in_progress";
  return TRIGGER_NODE[trigger.type];
}

interface TriggerOrigin {
  /** Where the event comes from, in the office's words. */
  source: string;
  /** Timed by GoHighLevel's own clock rather than sent the moment something happens in Fieldstone. */
  timed: boolean;
}

const TRIGGER_ORIGIN: Record<AutomationTriggerType, TriggerOrigin> = {
  lead_created: { source: "A lead is added on the pipeline, from the price calculator or from the inbox", timed: false },
  lead_stage_changed: { source: "A lead is moved on the pipeline board", timed: false },
  appointment_booked: { source: "A site visit or crew day is booked on the schedule", timed: false },
  appointment_reminder: { source: "GoHighLevel counts down from each appointment’s start time", timed: true },
  site_visit_completed: { source: "A technician completes the visit in the field app", timed: false },
  estimate_sent: { source: "An estimate is marked sent in Estimates", timed: false },
  estimate_not_viewed: { source: "GoHighLevel checks two days after an estimate is sent", timed: true },
  estimate_accepted: { source: "The customer approves the estimate online, or the office marks it accepted", timed: false },
  job_scheduled: { source: "An accepted estimate becomes a scheduled job", timed: false },
  job_status_changed: { source: "A job’s status changes on the jobs board or in the field app", timed: false },
  job_completed: { source: "A job is marked completed in the office or the field app", timed: false },
  invoice_overdue: { source: "GoHighLevel watches each invoice’s due date", timed: true },
};

export function triggerOrigin(type: AutomationTriggerType): TriggerOrigin {
  return TRIGGER_ORIGIN[type];
}

/** The stage or status a trigger is narrowed to, in plain words — or nothing when it fires on every event. */
export function triggerCondition(trigger: Automation["trigger"]): string | undefined {
  if (trigger.stage) return `Only when the lead enters ${STAGE_BY_ID[trigger.stage].name}`;
  if (trigger.jobStatus) return `Only when the job’s status becomes ${JOB_STATUS[trigger.jobStatus].label}`;
  return undefined;
}

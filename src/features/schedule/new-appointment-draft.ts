/**
 * The new-appointment form's state: what a deep link or "Book again" seeds it
 * with, the title it suggests, how long each kind of visit runs, and the first
 * free slot for the chosen people.
 */
import { addMinutes } from "date-fns";
import { tradeProfile } from "@/data/gen/trades";
import type { Lookups } from "@/store";
import type { Appointment, AppointmentType, Job, Lead, ModuleId, TeamMember } from "@/types";
import { nextFreeSlot } from "./selectors";

export const APPOINTMENT_TYPES: readonly AppointmentType[] = ["site_visit", "job", "maintenance", "follow_up"];

export function isAppointmentType(value: string | null): value is AppointmentType {
  return value !== null && (APPOINTMENT_TYPES as readonly string[]).includes(value);
}

/** Where a new appointment starts from: a deep link, a lead, a job, or a cancelled visit being rebooked. */
export interface NewAppointmentSeed {
  type?: AppointmentType;
  customerId?: string;
  leadId?: string;
  jobId?: string;
  moduleId?: ModuleId;
  assigneeIds?: string[];
  title?: string;
}

export interface NewAppointmentDraft {
  type: AppointmentType;
  customerId: string | undefined;
  leadId: string | undefined;
  jobId: string | undefined;
  moduleId: ModuleId | undefined;
  /** Service category name, to word the title when nothing is linked. */
  category: string | undefined;
  title: string;
  /** The title was typed by hand: stop suggesting. */
  titleEdited: boolean;
  assigneeIds: string[];
  start: Date;
  end: Date;
  /** The time was picked by hand: stop moving it to the next free slot. */
  timeEdited: boolean;
  notes: string;
}

/** Typical length of each kind of appointment, in minutes. */
export function defaultMinutes(type: AppointmentType, moduleId: ModuleId | undefined): number {
  switch (type) {
    case "site_visit":
      return moduleId ? tradeProfile(moduleId).visitMinutes : 60;
    case "job":
      return 240;
    case "maintenance":
    case "follow_up":
      return 60;
  }
}

/** "Comfort consultation — Replace AC or heat pump" · "Warranty callback — Boiler replacement" … */
export function suggestTitle({
  type,
  moduleId,
  lead,
  job,
  category,
}: {
  type: AppointmentType;
  moduleId: ModuleId | undefined;
  lead: Lead | undefined;
  job: Job | undefined;
  category: string | undefined;
}): string {
  const subject = job?.title ?? lead?.title ?? category;
  switch (type) {
    case "site_visit": {
      const noun = moduleId ? tradeProfile(moduleId).visitNoun : "Site visit";
      return subject ? `${noun} — ${subject}` : noun;
    }
    case "job":
      return subject ?? "";
    case "maintenance":
      return subject ? `Maintenance visit — ${subject}` : "Maintenance visit";
    case "follow_up":
      if (job) return `Warranty callback — ${job.title}`;
      if (lead) return `Estimate review — ${lead.title}`;
      return subject ? `Follow-up — ${subject}` : "Follow-up visit";
  }
}

/** People who should go: the job's crew, else the lead's owner when they go out on calls. */
export function suggestAssignees(
  lead: Lead | undefined,
  job: Job | undefined,
  member: (id: string) => TeamMember | undefined,
): string[] {
  if (job) return [...new Set([job.leadTechId, ...job.crewIds])].filter((id) => member(id) !== undefined);
  const owner = lead ? member(lead.ownerId) : undefined;
  if (owner && owner.role !== "admin" && owner.role !== "dispatcher" && owner.skills.includes(lead?.moduleId ?? owner.skills[0])) {
    return [owner.id];
  }
  return [];
}

/** The first free window for these people, from now on. */
export function slotFor(
  appointments: readonly Appointment[],
  assigneeIds: readonly string[],
  minutes: number,
  hours: { start: number; end: number },
  from: Date = new Date(),
): { start: Date; end: Date } {
  const start = nextFreeSlot(appointments, assigneeIds, from, minutes, hours);
  return { start, end: addMinutes(start, minutes) };
}

/** A complete draft from a seed: linked records fill in the customer, the trade, the crew and the title. */
export function draftFromSeed({
  seed,
  lookups,
  onlyModule,
  appointments,
  hours,
}: {
  seed: NewAppointmentSeed;
  lookups: Lookups;
  /** The company's module when it has exactly one. */
  onlyModule: ModuleId | undefined;
  appointments: readonly Appointment[];
  hours: { start: number; end: number };
}): NewAppointmentDraft {
  const type = seed.type ?? "site_visit";
  const lead = lookups.lead(seed.leadId);
  const job = lookups.job(seed.jobId);
  const moduleId = seed.moduleId ?? job?.moduleId ?? lead?.moduleId ?? onlyModule;
  const assigneeIds = seed.assigneeIds ?? suggestAssignees(lead, job, (id) => lookups.member(id));
  const title = seed.title ?? suggestTitle({ type, moduleId, lead, job, category: undefined });
  // A link can carry a stale or mistyped id: only records that exist fill the form.
  const customer = lookups.customer(seed.customerId ?? job?.customerId ?? lead?.customerId);
  return {
    type,
    customerId: customer?.id,
    leadId: lead?.id,
    jobId: job?.id,
    moduleId,
    category: undefined,
    title,
    titleEdited: seed.title !== undefined,
    assigneeIds,
    ...slotFor(appointments, assigneeIds, defaultMinutes(type, moduleId), hours),
    timeEdited: false,
    notes: "",
  };
}

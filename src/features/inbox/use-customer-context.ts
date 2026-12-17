import { useMemo } from "react";
import { OPEN_STAGE_IDS } from "@/data/pipeline";
import { useWorkspaceSlice } from "@/store";
import type { Appointment, AppointmentStatus, Estimate, Job, JobStatus, Lead } from "@/types";

/** What the office wants to know about a customer while answering them. */
export interface CustomerContext {
  openLead?: Lead;
  activeJob?: Job;
  nextAppointment?: Appointment;
  latestEstimate?: Estimate;
  /** Their most recently finished job (completed or invoiced). */
  lastJob?: Job;
}

/** Most urgent first: work under way, then paused, then booked. */
const ACTIVE_JOB: readonly JobStatus[] = ["in_progress", "on_hold", "scheduled"];
const FINISHED_JOB: readonly JobStatus[] = ["completed", "invoiced"];
const SETTLED_VISIT: ReadonlySet<AppointmentStatus> = new Set<AppointmentStatus>(["completed", "cancelled", "no_show"]);

/** When a finished job finished; one without a date sorts last. */
const finishedAt = (job: Job): number => (job.completedAt ? Date.parse(job.completedAt) : 0);

export function useCustomerContext(customerId: string | undefined, now: number): CustomerContext {
  const leads = useWorkspaceSlice("leads");
  const jobs = useWorkspaceSlice("jobs");
  const appointments = useWorkspaceSlice("appointments");
  const estimates = useWorkspaceSlice("estimates");
  return useMemo(() => {
    if (!customerId) return {};
    const openLead = leads
      .filter((lead) => lead.customerId === customerId && OPEN_STAGE_IDS.includes(lead.stage))
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
    const activeJob = jobs
      .filter((job) => job.customerId === customerId && ACTIVE_JOB.includes(job.status))
      .sort(
        (a, b) =>
          ACTIVE_JOB.indexOf(a.status) - ACTIVE_JOB.indexOf(b.status) ||
          Date.parse(a.scheduledStart) - Date.parse(b.scheduledStart),
      )[0];
    const nextAppointment = appointments
      .filter(
        (appointment) =>
          appointment.customerId === customerId &&
          !SETTLED_VISIT.has(appointment.status) &&
          Date.parse(appointment.end) >= now,
      )
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
    const latestEstimate = estimates
      .filter((estimate) => estimate.customerId === customerId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    const lastJob = jobs
      .filter((job) => job.customerId === customerId && FINISHED_JOB.includes(job.status))
      .sort((a, b) => finishedAt(b) - finishedAt(a))[0];
    return { openLead, activeJob, nextAppointment, latestEstimate, lastJob };
  }, [customerId, leads, jobs, appointments, estimates, now]);
}

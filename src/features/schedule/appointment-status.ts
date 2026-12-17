/**
 * How an appointment moves forward from the office: Confirm → En route →
 * In progress → Completed. A site visit finishes with its outcome form
 * instead of a bare status change.
 */
import { CarFrontIcon, CheckCheckIcon, CheckIcon, ClipboardCheckIcon, type LucideIcon, PlayIcon } from "lucide-react";
import type { Appointment, AppointmentStatus } from "@/types";

export type StatusStep =
  | { kind: "status"; status: AppointmentStatus; label: string; icon: LucideIcon }
  /** Opens the outcome form; `completeVisit` sets the status. */
  | { kind: "complete_visit"; label: string; icon: LucideIcon };

const FLOW: readonly AppointmentStatus[] = ["scheduled", "confirmed", "en_route", "in_progress", "completed"];

function stepTo(appointment: Appointment, status: AppointmentStatus): StatusStep | undefined {
  const visit = appointment.type === "site_visit";
  switch (status) {
    case "confirmed":
      return { kind: "status", status, label: "Confirm", icon: CheckIcon };
    case "en_route":
      return { kind: "status", status, label: "Mark en route", icon: CarFrontIcon };
    case "in_progress":
      return { kind: "status", status, label: visit ? "Start visit" : "Start work", icon: PlayIcon };
    case "completed":
      return visit
        ? { kind: "complete_visit", label: "Complete visit", icon: ClipboardCheckIcon }
        : { kind: "status", status, label: "Mark completed", icon: CheckCheckIcon };
    default:
      return undefined;
  }
}

/** The one next step, or nothing once it is finished or fell through. */
export function nextStatusStep(appointment: Appointment): StatusStep | undefined {
  const index = FLOW.indexOf(appointment.status);
  if (index === -1 || index === FLOW.length - 1) return undefined;
  return stepTo(appointment, FLOW[index + 1]);
}

/** Later steps the office can jump to (a tech forgot to tap "On my way"), after the next one. */
export function laterStatusSteps(appointment: Appointment): StatusStep[] {
  const index = FLOW.indexOf(appointment.status);
  if (index === -1) return [];
  return FLOW.slice(index + 2).flatMap((status) => stepTo(appointment, status) ?? []);
}

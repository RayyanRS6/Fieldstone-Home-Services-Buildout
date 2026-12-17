import type { ReactElement } from "react";
import { Navigate, useParams } from "react-router";
import { paths } from "@/app/paths";
import { isCrewDay } from "@/features/field/lib/appointments";
import { useLookups } from "@/store";
import { VisitNotFound } from "./visits/visit-not-found";
import { VisitScreen } from "./visits/visit-screen";

/**
 * Site visit (also maintenance and follow-up stops): everything the
 * technician needs on site, the lifecycle buttons and the completion flow.
 */
export default function FieldVisitPage(): ReactElement {
  const { appointmentId } = useParams();
  const lookups = useLookups();
  const stop = lookups.appointment(appointmentId);

  if (!stop) return <VisitNotFound />;
  // Crew days belong to their job: send a stale link there.
  if (isCrewDay(stop)) return <Navigate replace to={paths.field.job(stop.jobId)} />;
  return <VisitScreen key={stop.id} stop={stop} />;
}

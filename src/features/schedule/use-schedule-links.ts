import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { linkParams } from "@/app/paths";
import { useLookups } from "@/store";
import { isAppointmentType, type NewAppointmentSeed } from "./new-appointment-draft";
import { dateKey } from "./time";
import { DATE_PARAM, DEEP_LINK_KEYS } from "./use-schedule-params";

/**
 * Deep links addressed to the schedule, handled once and then cleared from the URL:
 *   ?appointment=<id>                          opens it (and shows its day)
 *   ?new=<type>&lead=&job=&customer=           opens the booking sheet, pre-filled
 */
export function useScheduleLinks({
  onOpenAppointment,
  onBook,
}: {
  onOpenAppointment: (appointmentId: string) => void;
  onBook: (seed: NewAppointmentSeed) => void;
}): void {
  const [searchParams, setSearchParams] = useSearchParams();
  const lookups = useLookups();
  /**
   * The link last handled. Until the cleared URL lands (a quick hand can book before it does), a store
   * change runs this again on a render that still reads the link: handling it twice would replace the
   * booking being filled in, or open a fresh sheet right after a booking.
   */
  const handled = useRef<string | undefined>(undefined);

  useEffect(() => {
    const appointmentId = searchParams.get(linkParams.appointment);
    const newType = searchParams.get(linkParams.new);
    if (appointmentId === null && newType === null) {
      handled.current = undefined;
      return;
    }
    const link = DEEP_LINK_KEYS.map((key) => searchParams.get(key) ?? "").join("|");
    if (handled.current === link) return;
    handled.current = link;
    const next = new URLSearchParams(searchParams);
    for (const key of DEEP_LINK_KEYS) next.delete(key);
    const target = lookups.appointment(appointmentId ?? undefined);
    if (target) {
      next.set(DATE_PARAM, dateKey(new Date(target.start)));
      onOpenAppointment(target.id);
    }
    if (newType !== null) {
      onBook({
        type: isAppointmentType(newType) ? newType : "site_visit",
        leadId: searchParams.get(linkParams.lead) ?? undefined,
        jobId: searchParams.get(linkParams.job) ?? undefined,
        customerId: searchParams.get(linkParams.customer) ?? undefined,
      });
    }
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, lookups, onOpenAppointment, onBook]);
}

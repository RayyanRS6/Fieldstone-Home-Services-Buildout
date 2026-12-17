/**
 * How each kind of stop is drawn in the technician app. Labels come from
 * `APPOINTMENT_TYPE` in `@/data/labels`; this adds the icon.
 *
 * @example
 * const Icon = APPOINTMENT_KIND_ICON[stop.type];
 * <Icon aria-hidden="true" /> {APPOINTMENT_TYPE[stop.type].label}
 */
import { ClipboardListIcon, type LucideIcon, RotateCcwIcon, ShieldCheckIcon, WrenchIcon } from "lucide-react";
import type { AppointmentType } from "@/types";

export const APPOINTMENT_KIND_ICON: Record<AppointmentType, LucideIcon> = {
  site_visit: ClipboardListIcon,
  job: WrenchIcon,
  maintenance: ShieldCheckIcon,
  follow_up: RotateCcwIcon,
};

import type { ReactElement, ReactNode } from "react";
import { paths } from "@/app/paths";
import { ModuleDot } from "@/components/shared/module-badge";
import { AvatarStack } from "@/components/shared/person";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { dayLabel, firstName, time } from "@/lib/format";
import { useLookups } from "@/store";
import type { Appointment, ModuleId } from "@/types";
import { RecordRow } from "./record-row";

/** A record title led by its trade's dot — only where the company has more than one trade to tell apart. */
export function ModuleTitle({
  moduleId,
  showModule,
  children,
}: {
  moduleId: ModuleId;
  showModule: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <>
      {showModule && <ModuleDot className="me-2" moduleId={moduleId} />}
      {children}
    </>
  );
}

/** One visit: when, what, who is going and where it stands. */
export function AppointmentRow({
  appointment,
  showModule,
}: {
  appointment: Appointment;
  showModule: boolean;
}): ReactElement {
  const lookups = useLookups();
  const crew = appointment.assigneeIds.flatMap((id) => lookups.member(id) ?? []);
  const who = crew.map((member) => firstName(member.name)).join(", ");
  const type = APPOINTMENT_TYPE[appointment.type].label;

  // In a narrow card the status joins the meta line, so the title keeps the width it needs ("… Day 9 of 12").
  return (
    <RecordRow
      leading={
        <span className="flex w-[5.5rem] shrink-0 flex-col @lg:w-28">
          <span className="nums truncate font-medium text-sm leading-5">{dayLabel(appointment.start)}</span>
          <span className="nums truncate text-muted-foreground text-xs leading-4">{time(appointment.start)}</span>
        </span>
      }
      meta={
        <>
          <AppointmentStatusBadge className="me-1.5 @lg:hidden" size="sm" status={appointment.status} />
          {who ? `${type} · ${who}` : type}
        </>
      }
      title={
        <ModuleTitle moduleId={appointment.moduleId} showModule={showModule}>
          {appointment.title}
        </ModuleTitle>
      }
      to={paths.app.appointment(appointment.id)}
      trailing={
        <>
          <AppointmentStatusBadge status={appointment.status} />
          {crew.length > 0 && <AvatarStack max={3} people={crew} size="xs" />}
        </>
      }
      trailingClassName="hidden @lg:flex"
    />
  );
}

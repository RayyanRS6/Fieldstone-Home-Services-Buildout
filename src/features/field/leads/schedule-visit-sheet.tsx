import { addDays, addMinutes, isSunday, set, startOfDay } from "date-fns";
import { CircleAlertIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { DateField, DurationSelect, TimeSelect } from "@/components/shared/date-fields";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { PersonAvatar } from "@/components/shared/person";
import { useFieldActions } from "@/components/shell/field-screen";
import { useNow } from "@/components/shell/sync-clock";
import { Textarea } from "@/components/ui/textarea";
import { tradeProfile } from "@/data/gen/trades";
import { syncPhrase, useGhlReach } from "@/features/field/lib/sync-phrase";
import { type FormErrors, hasErrors, useSheetForm } from "@/features/field/today/use-sheet-form";
import { timeRange } from "@/lib/format";
import { useFieldMember, useWorkspaceSlice } from "@/store";
import type { Appointment, Customer, Lead } from "@/types";

interface VisitDraft {
  day: Date | undefined;
  /** "HH:mm" */
  start: string;
  minutes: number;
  notes: string;
}

/** Tomorrow, or Monday when tomorrow is a Sunday. */
function nextWorkday(now: Date): Date {
  const tomorrow = startOfDay(addDays(now, 1));
  return isSunday(tomorrow) ? addDays(tomorrow, 1) : tomorrow;
}

/** The visit's start and end on the chosen day. */
function windowOf(day: Date, start: string, minutes: number): { start: Date; end: Date } {
  const [hours = 9, mins = 0] = start.split(":").map(Number);
  const from = set(day, { hours, minutes: mins, seconds: 0, milliseconds: 0 });
  return { start: from, end: addMinutes(from, minutes) };
}

/** "07:30" */
function clock(minutesOfDay: number): string {
  return `${String(Math.floor(minutesOfDay / 60)).padStart(2, "0")}:${String(minutesOfDay % 60).padStart(2, "0")}`;
}

/**
 * The earliest half-hour start in business hours when the technician is free
 * for the whole visit — later than now when the day is today. Falls back to
 * the start of the day when it is fully booked.
 */
function firstFreeStart(
  appointments: readonly Appointment[],
  memberId: string,
  day: Date,
  minutes: number,
  hours: { start: number; end: number },
): string {
  const busy = appointments
    .filter((a) => a.assigneeIds.includes(memberId) && a.status !== "cancelled")
    .map((a) => ({ from: new Date(a.start).getTime(), to: new Date(a.end).getTime() }));
  const now = Date.now();
  for (let at = hours.start * 60; at + minutes <= hours.end * 60; at += 30) {
    const slot = windowOf(day, clock(at), minutes);
    const from = slot.start.getTime();
    const to = slot.end.getTime();
    if (from > now && !busy.some((b) => b.from < to && b.to > from)) return clock(at);
  }
  return clock(hours.start * 60);
}

export interface ScheduleVisitSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead: Lead;
  customer: Customer;
}

/**
 * Book a site visit for this lead, assigned to the technician. The store
 * moves an early lead to Site visit by itself; the visit lands on their
 * schedule and in GoHighLevel's calendar.
 */
export function ScheduleVisitSheet({ open, onOpenChange, lead, customer }: ScheduleVisitSheetProps): ReactElement {
  const member = useFieldMember();
  const actions = useFieldActions();
  const now = useNow();
  const appointments = useWorkspaceSlice("appointments");
  const settings = useWorkspaceSlice("settings");
  const hours = settings.businessHours;
  const reach = useGhlReach();
  const { draft, update, errors, setErrors } = useSheetForm<VisitDraft>(open, () => {
    const day = nextWorkday(new Date());
    return { day, start: firstFreeStart(appointments, member.id, day, 60, hours), minutes: 60, notes: "" };
  });

  const slot = draft.day ? windowOf(draft.day, draft.start, draft.minutes) : undefined;
  const fromMs = slot?.start.getTime();
  const toMs = slot?.end.getTime();
  // Something already on the technician's calendar at that time — worth a heads-up, not a hard stop.
  const clash = useMemo(
    () =>
      fromMs === undefined || toMs === undefined
        ? undefined
        : appointments.find(
            (a) =>
              a.assigneeIds.includes(member.id) &&
              a.status !== "cancelled" &&
              new Date(a.start).getTime() < toMs &&
              new Date(a.end).getTime() > fromMs,
          ),
    [appointments, member.id, fromMs, toMs],
  );

  const submit = (): boolean | undefined => {
    const found: FormErrors<VisitDraft> = {
      day: draft.day ? undefined : "Pick a day.",
      start: slot && slot.start.getTime() <= Date.now() ? "That time has passed — pick a later one." : undefined,
    };
    if (!slot || hasErrors(found)) {
      setErrors(found);
      return false;
    }
    actions.addAppointment({
      type: "site_visit",
      title: `${tradeProfile(lead.moduleId).visitNoun} — ${lead.title}`,
      customerId: customer.id,
      moduleId: lead.moduleId,
      assigneeIds: [member.id],
      start: slot.start.toISOString(),
      end: slot.end.toISOString(),
      leadId: lead.id,
      notes: draft.notes.trim(),
      address: customer.address,
    });
    return undefined;
  };

  return (
    <FormSheet
      description={`At ${customer.address.line1}, ${customer.address.city}. It goes on your schedule and ${syncPhrase(reach)}.`}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Book visit"
      title="Schedule a site visit"
    >
      <FormField error={errors.day} label="Day">
        <DateField
          min={startOfDay(now)}
          onChange={(day) =>
            // A new day starts at its first free slot; the time can still be changed after.
            update(day ? { day, start: firstFreeStart(appointments, member.id, day, draft.minutes, hours) } : { day })
          }
          value={draft.day}
        />
      </FormField>
      <FormRow>
        <FormField error={errors.start} label="Start">
          <TimeSelect from={hours.start} onChange={(start) => update({ start })} to={hours.end} value={draft.start} />
        </FormField>
        <FormField label="Length">
          <DurationSelect onChange={(minutes) => update({ minutes })} options={[30, 60, 90, 120]} value={draft.minutes} />
        </FormField>
      </FormRow>
      {clash && (
        <p className="-mt-2 flex items-start gap-2 text-pretty text-[13px] text-warning-foreground leading-5" role="status">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>
            You already have {clash.title} at <span className="nums">{timeRange(clash.start, clash.end)}</span>.
          </span>
        </p>
      )}
      <FormField label="Assigned to">
        <div className="flex min-h-10 items-center gap-2.5 text-[15px]">
          <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="sm" />
          <span className="truncate">You · {member.name}</span>
        </div>
      </FormField>
      <FormField label="Notes for the visit" optional>
        <Textarea
          onChange={(event) => update({ notes: event.target.value })}
          placeholder="Gate code, what to measure, who will be home…"
          rows={3}
          value={draft.notes}
        />
      </FormField>
    </FormSheet>
  );
}

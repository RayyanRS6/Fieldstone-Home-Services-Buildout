import { CalendarPlusIcon, EllipsisIcon, FileTextIcon, MessageSquareTextIcon, UserXIcon, XCircleIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { isOpenStop } from "@/features/field/lib/appointments";
import { dayLabel, firstName, timeRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups, useSyncStatus, useWorkspace, useWorkspaceActions } from "@/store";
import type { Appointment } from "@/types";
import { type AppointmentEdits, AppointmentDetails } from "./appointment-details";
import { laterStatusSteps, nextStatusStep, type StatusStep } from "./appointment-status";
import { CompleteVisitSheet } from "./complete-visit-sheet";
import type { NewAppointmentSeed } from "./new-appointment-draft";
import { clashesWith } from "./selectors";

type Changes = Partial<Pick<Appointment, "start" | "end" | "assigneeIds" | "notes">>;

/** Only what really differs from the stored appointment. */
function changesFrom(appointment: Appointment, edits: AppointmentEdits): Changes {
  const changes: Changes = {};
  if (edits.start && edits.start.getTime() !== Date.parse(appointment.start)) changes.start = edits.start.toISOString();
  if (edits.end && edits.end.getTime() !== Date.parse(appointment.end)) changes.end = edits.end.toISOString();
  if (edits.assigneeIds && edits.assigneeIds.join() !== appointment.assigneeIds.join()) changes.assigneeIds = edits.assigneeIds;
  if (edits.notes !== undefined && edits.notes !== appointment.notes) changes.notes = edits.notes;
  return changes;
}

export interface AppointmentSheetProps {
  appointmentId: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "Book again" on a cancelled visit or no-show: opens the new-appointment sheet with this seed. */
  onBookAgain: (seed: NewAppointmentSeed) => void;
}

/** An appointment in full, as a side sheet (bottom drawer on phones): edit when and who, move it along, close it out. */
export function AppointmentSheet({ appointmentId, open, onOpenChange, onBookAgain }: AppointmentSheetProps): ReactElement | null {
  const lookups = useLookups();
  const appointment = lookups.appointment(appointmentId);
  if (!appointment) return null;
  // Keyed, so unsaved edits never follow the sheet to another appointment.
  return (
    <AppointmentSheetContent
      appointment={appointment}
      key={appointment.id}
      onBookAgain={onBookAgain}
      onOpenChange={onOpenChange}
      open={open}
    />
  );
}

function AppointmentSheetContent({
  appointment,
  open,
  onOpenChange,
  onBookAgain,
}: {
  appointment: Appointment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBookAgain: (seed: NewAppointmentSeed) => void;
}): ReactElement {
  const ws = useWorkspace();
  const lookups = useLookups();
  const actions = useWorkspaceActions();
  const sync = useSyncStatus();
  const navigate = useNavigate();
  const [edits, setEdits] = useState<AppointmentEdits>({});
  const [confirming, setConfirming] = useState<"cancelled" | "no_show" | null>(null);
  const [completing, setCompleting] = useState(false);

  const customer = lookups.customer(appointment.customerId);
  const customerName = customer?.name ?? "Customer";
  const lead = lookups.lead(appointment.leadId);
  const changes = changesFrom(appointment, edits);
  const dirty = Object.keys(changes).length > 0;
  const assigneeIds = edits.assigneeIds ?? appointment.assigneeIds;
  const start = edits.start ?? new Date(appointment.start);
  const end = edits.end ?? new Date(appointment.end);
  const startStamp = start.getTime();
  const endStamp = end.getTime();
  const unassigned = assigneeIds.length === 0;

  const clashes = useMemo(
    () => clashesWith(ws.appointments, assigneeIds, new Date(startStamp), new Date(endStamp), appointment.id),
    [ws.appointments, assigneeIds, startStamp, endStamp, appointment.id],
  );

  // The appointment's own last push, else the connection's last good sync (it was there before this session).
  const syncedAt = useMemo(() => {
    const own = ws.syncEvents.find(
      (event) => event.status === "success" && event.detail.includes(appointment.ghlAppointmentId),
    )?.at;
    return own ?? (sync.state === "pending" ? undefined : sync.lastSyncAt);
  }, [ws.syncEvents, appointment.ghlAppointmentId, sync.state, sync.lastSyncAt]);

  const runStep = (step: StatusStep): void => {
    if (step.kind === "complete_visit") setCompleting(true);
    else actions.setAppointmentStatus(appointment.id, step.status);
  };

  const bookAgain = (): void =>
    onBookAgain({
      type: appointment.type,
      customerId: appointment.customerId,
      leadId: appointment.leadId,
      jobId: appointment.jobId,
      moduleId: appointment.moduleId,
      assigneeIds: appointment.assigneeIds,
      title: appointment.title,
    });

  const next = nextStatusStep(appointment);
  const later = laterStatusSteps(appointment);
  const live = isOpenStop(appointment);

  let primary: ReactElement | undefined;
  if (next) {
    const Icon = next.icon;
    primary = (
      <Button data-testid="schedule-sheet-primary" onClick={() => runStep(next)}>
        <Icon aria-hidden="true" />
        {next.label}
      </Button>
    );
  } else if (appointment.status === "cancelled" || appointment.status === "no_show") {
    primary = (
      <Button data-testid="schedule-sheet-primary" onClick={bookAgain}>
        <CalendarPlusIcon aria-hidden="true" />
        Book again
      </Button>
    );
  } else if (appointment.type === "site_visit" && lead) {
    primary = lead.estimateId ? (
      <Button onClick={() => lead.estimateId && navigate(paths.app.estimate(lead.estimateId))} variant="outline">
        <FileTextIcon aria-hidden="true" />
        Open estimate
      </Button>
    ) : (
      <Button data-testid="schedule-sheet-primary" onClick={() => navigate(paths.app.estimateFor({ leadId: lead.id }))}>
        <FileTextIcon aria-hidden="true" />
        Create estimate
      </Button>
    );
  }

  const footer = dirty ? (
    <>
      <Button className="sm:me-auto" onClick={() => setEdits({})} variant="ghost">
        Discard changes
      </Button>
      <Button
        data-testid="schedule-sheet-save"
        disabled={unassigned}
        onClick={() => {
          actions.updateAppointment(appointment.id, changes);
          setEdits({});
        }}
      >
        Save changes
      </Button>
    </>
  ) : (
    <>
      <Menu>
        <MenuTrigger render={<Button className={cn(primary && "sm:me-auto")} variant="outline" />}>
          <EllipsisIcon aria-hidden="true" />
          More
        </MenuTrigger>
        <MenuPopup align="start" className={cn(MENU_POPUP, "min-w-56")} side="top">
          {later.map((step) => {
            const Icon = step.icon;
            return (
              <MenuItem key={step.label} onClick={() => runStep(step)}>
                <Icon aria-hidden="true" />
                {step.label}
              </MenuItem>
            );
          })}
          {later.length > 0 && <MenuSeparator />}
          {customer && (
            <MenuItem onClick={() => navigate(paths.app.inboxFor(customer.id))}>
              <MessageSquareTextIcon aria-hidden="true" />
              Message {firstName(customer.name)}
            </MenuItem>
          )}
          {live && (
            <>
              <MenuSeparator />
              <MenuItem onClick={() => setConfirming("no_show")}>
                <UserXIcon aria-hidden="true" />
                Mark as no-show
              </MenuItem>
              <MenuItem onClick={() => setConfirming("cancelled")} variant="destructive">
                <XCircleIcon aria-hidden="true" />
                Cancel appointment
              </MenuItem>
            </>
          )}
        </MenuPopup>
      </Menu>
      {primary}
    </>
  );

  return (
    <>
      <ResponsiveSheet
        className="flex flex-col gap-6"
        description={`${customerName} · ${dayLabel(appointment.start)} · ${timeRange(appointment.start, appointment.end)}`}
        footer={footer}
        onOpenChange={(next) => {
          onOpenChange(next);
          if (!next) setEdits({});
        }}
        open={open}
        size="md"
        title={appointment.title}
      >
        <AppointmentDetails
          appointment={appointment}
          clashes={clashes}
          edits={edits}
          onEdit={setEdits}
          syncedAt={syncedAt}
          unassigned={unassigned}
        />
      </ResponsiveSheet>
      {appointment.type === "site_visit" && (
        <CompleteVisitSheet
          appointment={appointment}
          customerName={customerName}
          onOpenChange={setCompleting}
          open={completing}
        />
      )}
      <ConfirmDialog
        cancelLabel="Keep appointment"
        confirmLabel={confirming === "no_show" ? "Mark no-show" : "Cancel appointment"}
        description={
          confirming === "no_show"
            ? `Records that nobody was home for ${appointment.title}. The GoHighLevel calendar event is updated, and you can book ${firstName(customerName)} again from here.`
            : `${appointment.title} comes off the schedule and the GoHighLevel calendar event is cancelled. You can book ${firstName(customerName)} again from here.`
        }
        destructive={confirming === "cancelled"}
        onConfirm={() => {
          if (confirming) actions.setAppointmentStatus(appointment.id, confirming);
        }}
        onOpenChange={(next) => {
          if (!next) setConfirming(null);
        }}
        open={confirming !== null}
        title={confirming === "no_show" ? "Mark as a no-show?" : "Cancel this appointment?"}
      />
    </>
  );
}

import { CheckIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { DateTimeRangeField } from "@/components/shared/date-fields";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import {
  CustomerPicker,
  JobPicker,
  LeadPicker,
  MemberMultiPicker,
  ModulePicker,
  ServiceCategoryPicker,
} from "@/components/shared/pickers";
import { Input } from "@/components/ui/input";
import { RadioGroupPrimitive, RadioPrimitive } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { NewCustomerSheet } from "@/features/estimates/builder/new-customer-sheet";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { firstName } from "@/lib/format";
import { type Lookups, useEnabledModules, useLookups, useWorkspace, useWorkspaceActions } from "@/store";
import type { Appointment, AppointmentType, ModuleId } from "@/types";
import { ClashNote } from "./clash-note";
import {
  APPOINTMENT_TYPES,
  defaultMinutes,
  draftFromSeed,
  type NewAppointmentDraft,
  type NewAppointmentSeed,
  slotFor,
  suggestAssignees,
  suggestTitle,
} from "./new-appointment-draft";
import { clashesWith } from "./selectors";

/** The roles that go out on calls. */
const FIELD_ROLES = ["technician", "sales", "owner"] as const;

interface Errors {
  customer?: string;
  module?: string;
  title?: string;
  assignees?: string;
}

/** Type as four tiles: the icon carries as much as the word. */
function TypeTiles({ value, onChange }: { value: AppointmentType; onChange: (type: AppointmentType) => void }): ReactElement {
  return (
    <RadioGroupPrimitive<AppointmentType>
      aria-label="Type"
      className="grid w-full grid-cols-2 gap-2 @xl:grid-cols-4"
      onValueChange={(next) => onChange(next)}
      value={value}
    >
      {APPOINTMENT_TYPES.map((type) => {
        const Icon = APPOINTMENT_KIND_ICON[type];
        return (
          <RadioPrimitive.Root
            className="relative flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-xl border bg-background px-3 py-2 text-start font-medium text-sm outline-none transition-[background-color,border-color,box-shadow,scale] duration-200 ease-(--ease-out-quint) hover:bg-accent/60 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/24 active:scale-[0.98] data-checked:border-primary/40 data-checked:bg-accent/60 dark:bg-input/32"
            data-testid={`schedule-type-${type}`}
            key={type}
            value={type}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{APPOINTMENT_TYPE[type].label}</span>
            <RadioPrimitive.Indicator className="ms-auto flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <CheckIcon aria-hidden="true" className="size-2.5" strokeWidth={3.5} />
            </RadioPrimitive.Indicator>
          </RadioPrimitive.Root>
        );
      })}
    </RadioGroupPrimitive>
  );
}

interface ReviseContext {
  lookups: Lookups;
  appointments: readonly Appointment[];
  hours: { start: number; end: number };
}

/** Applies a change, then keeps the suggestions honest: the title, and the time while nobody has picked one. */
function revise(previous: NewAppointmentDraft, patch: Partial<NewAppointmentDraft>, context: ReviseContext): NewAppointmentDraft {
  const next = { ...previous, ...patch };
  if (!next.titleEdited) {
    next.title = suggestTitle({
      type: next.type,
      moduleId: next.moduleId,
      lead: context.lookups.lead(next.leadId),
      job: context.lookups.job(next.jobId),
      category: next.category,
    });
  }
  const retime = patch.type !== undefined || patch.moduleId !== undefined || patch.assigneeIds !== undefined;
  if (!next.timeEdited && retime) {
    Object.assign(next, slotFor(context.appointments, next.assigneeIds, defaultMinutes(next.type, next.moduleId), context.hours));
  }
  return next;
}

export interface NewAppointmentSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seed: NewAppointmentSeed;
  /** After booking: the schedule jumps to the day and rings the new block. */
  onCreated: (appointment: Appointment) => void;
}

/**
 * Book a site visit, job day, maintenance visit or follow-up. Linked records
 * fill in the customer, trade and crew; the time defaults to the chosen
 * people's next free slot, and an overlap is flagged without blocking.
 */
export function NewAppointmentSheet({ open, onOpenChange, seed, onCreated }: NewAppointmentSheetProps): ReactElement {
  const ws = useWorkspace();
  const lookups = useLookups();
  const modules = useEnabledModules();
  const actions = useWorkspaceActions();
  const hours = ws.settings.businessHours;
  const onlyModule = modules.length === 1 ? modules[0].id : undefined;
  const context: ReviseContext = { lookups, appointments: ws.appointments, hours };
  // The draft is built once per opening (the parent keys this sheet per opening).
  const [draft, setDraft] = useState<NewAppointmentDraft>(() =>
    draftFromSeed({ seed, lookups, onlyModule, appointments: ws.appointments, hours }),
  );
  const [errors, setErrors] = useState<Errors>({});
  // A customer typed into the search who isn't on file yet — a brand-new company has none at all.
  const [newCustomer, setNewCustomer] = useState({ open: false, name: "" });

  const update = (patch: Partial<NewAppointmentDraft>): void => setDraft((previous) => revise(previous, patch, context));
  const clear = (key: keyof Errors): void => setErrors((previous) => (previous[key] ? { ...previous, [key]: undefined } : previous));

  const lead = lookups.lead(draft.leadId);
  const job = lookups.job(draft.jobId);
  const linkKind = draft.jobId ? "job" : draft.leadId ? "lead" : draft.type === "job" || draft.type === "maintenance" ? "job" : "lead";
  const startStamp = draft.start.getTime();
  const endStamp = draft.end.getTime();
  const clashes = useMemo(
    () => clashesWith(ws.appointments, draft.assigneeIds, new Date(startStamp), new Date(endStamp)),
    [ws.appointments, draft.assigneeIds, startStamp, endStamp],
  );
  const names = draft.assigneeIds.flatMap((id) => {
    const member = lookups.member(id);
    return member ? [firstName(member.name)] : [];
  });

  const pickLead = (leadId: string | undefined): void => {
    const picked = lookups.lead(leadId);
    if (!picked) {
      update({ leadId: undefined });
      return;
    }
    update({
      leadId: picked.id,
      jobId: undefined,
      customerId: picked.customerId,
      moduleId: picked.moduleId,
      category: undefined,
      ...(draft.assigneeIds.length === 0 ? { assigneeIds: suggestAssignees(picked, undefined, (id) => lookups.member(id)) } : {}),
    });
    clear("customer");
  };

  const pickJob = (jobId: string | undefined): void => {
    const picked = lookups.job(jobId);
    if (!picked) {
      update({ jobId: undefined });
      return;
    }
    update({
      jobId: picked.id,
      leadId: undefined,
      customerId: picked.customerId,
      moduleId: picked.moduleId,
      category: undefined,
      ...(draft.assigneeIds.length === 0 ? { assigneeIds: suggestAssignees(undefined, picked, (id) => lookups.member(id)) } : {}),
    });
    clear("customer");
  };

  const submit = (): false | undefined => {
    const found: Errors = {};
    const title = draft.title.trim();
    if (!draft.customerId) found.customer = "Choose who the appointment is for";
    if (!draft.moduleId) found.module = "Choose the trade";
    if (!title) found.title = "Give it a short title the crew will recognise";
    if (draft.assigneeIds.length === 0) found.assignees = "Assign at least one person";
    setErrors(found);
    if (!draft.customerId || !draft.moduleId || Object.keys(found).length > 0) return false;
    const appointment = actions.addAppointment({
      type: draft.type,
      title,
      customerId: draft.customerId,
      moduleId: draft.moduleId,
      assigneeIds: draft.assigneeIds,
      start: draft.start.toISOString(),
      end: draft.end.toISOString(),
      leadId: draft.leadId,
      jobId: draft.jobId,
      notes: draft.notes.trim() || undefined,
      address: job?.address,
    });
    onCreated(appointment);
    return undefined;
  };

  return (
    <>
      <FormSheet
        description="It lands on the board and in the technician app, and syncs to the GoHighLevel calendar."
        onOpenChange={onOpenChange}
        onSubmit={submit}
        open={open}
        size="md"
        submitLabel="Book appointment"
        title={draft.type === "site_visit" ? "New site visit" : `New ${APPOINTMENT_TYPE[draft.type].label.toLowerCase()}`}
      >
        <div className="@container">
          <FormField label="Type">
            <TypeTiles onChange={(type) => update({ type })} value={draft.type} />
          </FormField>
        </div>

        <FormField error={errors.customer} label="Customer" required>
          <CustomerPicker
            onChange={(customerId) => {
              const keepLead = lead && lead.customerId === customerId;
              const keepJob = job && job.customerId === customerId;
              update({
                customerId,
                ...(keepLead ? {} : { leadId: undefined }),
                ...(keepJob ? {} : { jobId: undefined }),
              });
              clear("customer");
            }}
            onCreate={(name) => setNewCustomer({ open: true, name })}
            value={draft.customerId}
          />
        </FormField>

        {linkKind === "lead" ? (
          <FormField hint={lead ? undefined : "Booking a site visit moves a new lead to Visit scheduled."} label="Lead" optional>
            <LeadPicker customerId={draft.customerId} onChange={pickLead} openOnly value={draft.leadId} />
          </FormField>
        ) : (
          <FormField label="Job" optional>
            <JobPicker activeOnly onChange={pickJob} value={draft.jobId} />
          </FormField>
        )}

        {modules.length > 1 && (
          <FormField error={errors.module} label="Trade" required>
            <ModulePicker
              onChange={(moduleId: ModuleId) => {
                if (moduleId === draft.moduleId) return;
                update({ moduleId, category: undefined });
                clear("module");
              }}
              value={draft.moduleId}
            />
          </FormField>
        )}
        {modules.length === 1 && (
          // Renders nothing; keeps the single trade selected.
          <ModulePicker onChange={(moduleId: ModuleId) => moduleId !== draft.moduleId && update({ moduleId })} value={draft.moduleId} />
        )}

        {!lead && !job && draft.moduleId && (
          <FormField hint="Used to word the title." label="Service" optional>
            <ServiceCategoryPicker
              moduleId={draft.moduleId}
              onChange={(category) => category !== draft.category && update({ category })}
              value={draft.category}
            />
          </FormField>
        )}

        <FormField
          error={errors.title}
          hint={draft.titleEdited ? undefined : "Suggested from the type and service — edit it freely."}
          label="Title"
          required
        >
          <Input
            data-testid="schedule-new-title"
            onChange={(event) => {
              update({ title: event.target.value, titleEdited: event.target.value.trim() !== "" });
              clear("title");
            }}
            placeholder="e.g. Comfort consultation — Replace AC"
            value={draft.title}
          />
        </FormField>

        <FormField
          error={errors.assignees}
          hint={draft.moduleId ? "People skilled in this trade are listed first." : undefined}
          label="Assigned"
          required
        >
          <MemberMultiPicker
            onChange={(assigneeIds) => {
              update({ assigneeIds });
              clear("assignees");
            }}
            roles={[...FIELD_ROLES]}
            skill={draft.moduleId}
            value={draft.assigneeIds}
          />
        </FormField>

        <div className="flex flex-col gap-3">
          <FormField
            hint={
              draft.timeEdited || names.length === 0
                ? undefined
                : `The next free slot for ${names.join(" & ")}.`
            }
            label="When"
          >
            <DateTimeRangeField
              end={draft.end}
              onChange={(range) => update({ start: range.start, end: range.end, timeEdited: true })}
              start={draft.start}
            />
          </FormField>
          <ClashNote clashes={clashes} memberIds={draft.assigneeIds} />
        </div>

        <FormField label="Notes for the crew" optional>
          <Textarea
            onChange={(event) => update({ notes: event.target.value })}
            placeholder="Gate code, pets, where to park…"
            rows={3}
            value={draft.notes}
          />
        </FormField>
      </FormSheet>
      {/* A sibling, not a child: React events bubble through portals, so its submit must not reach the booking form. */}
      <NewCustomerSheet
        initialName={newCustomer.name}
        // A new name starts a fresh form.
        key={newCustomer.name}
        onCreated={(customerId) => {
          update({ customerId, leadId: undefined, jobId: undefined });
          clear("customer");
        }}
        onOpenChange={(next) => setNewCustomer((current) => ({ ...current, open: next }))}
        open={newCustomer.open}
      />
    </>
  );
}

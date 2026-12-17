/**
 * The shared "New lead" form: dashboard, pipeline, customer pages and the
 * command menu all open this one sheet. It creates the customer first when
 * they are new, then the lead — each action records its own GoHighLevel sync.
 */
import { UndoIcon } from "lucide-react";
import { type ChangeEvent, type ReactElement, useState } from "react";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { AddressFields, MoneyInput, PhoneInput } from "@/components/shared/inputs";
import {
  CustomerPicker,
  JobTypePicker,
  LeadSourcePicker,
  MemberPicker,
  ModulePicker,
  PriorityPicker,
  ServiceCategoryPicker,
} from "@/components/shared/pickers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STAGE_BY_ID } from "@/data/pipeline";
import { useCatalog, useCurrentCompany, useCurrentUser, useWorkspaceActions } from "@/store";
import type { Address, Company, JobType, Lead, LeadSource, LeadStageId, ModuleId, Priority } from "@/types";

export interface NewLeadSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Column the lead lands in. Default "new". */
  defaultStage?: LeadStageId;
  /** Pre-selects the customer (customer page, inbox thread). */
  defaultCustomerId?: string;
  /** Runs after the lead is created, with the new record. */
  onCreated?: (lead: Lead) => void;
}

interface NewCustomerDraft {
  name: string;
  phone: string;
  email: string;
  address: Address;
}

interface Draft {
  customerId?: string;
  /** Present while the customer is being added inline. */
  newCustomer?: NewCustomerDraft;
  moduleId?: ModuleId;
  /** Service category NAME, as leads store it. */
  category?: string;
  /** Job type NAME (optional — it prefills the description and the value). */
  jobType?: string;
  title: string;
  value?: number;
  source: LeadSource;
  priority: Priority;
  ownerId?: string;
  /** What the job type last filled in, so a later pick replaces it but never what the user typed. */
  filled: { title?: string; value?: number };
}

type ErrorKey = "customer" | "name" | "contact" | "email" | "moduleId" | "category" | "title";
type Errors = Partial<Record<ErrorKey, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function blankDraft(defaultCustomerId: string | undefined, ownerId: string): Draft {
  return { customerId: defaultCustomerId, title: "", source: "phone", priority: "medium", ownerId, filled: {} };
}

function blankCustomer(name: string, company: Pick<Company, "city" | "state">): NewCustomerDraft {
  // Most customers live where the company works; the office only has to type the street.
  return { name, phone: "", email: "", address: { line1: "", city: company.city, state: company.state, zip: "" } };
}

function validate(draft: Draft): Errors {
  const errors: Errors = {};
  const customer = draft.newCustomer;
  if (customer) {
    if (!customer.name.trim()) errors.name = "Enter the customer’s name.";
    if (!customer.phone.trim() && !customer.email.trim()) {
      errors.contact = "Add a phone number or an email so the team can reach them.";
    }
    if (customer.email.trim() && !EMAIL.test(customer.email.trim())) errors.email = "Enter a valid email address.";
  } else if (!draft.customerId) {
    errors.customer = "Choose a customer, or type a name to add someone new.";
  }
  if (!draft.moduleId) errors.moduleId = "Choose a trade.";
  if (!draft.category) errors.category = "Choose the service they need.";
  if (!draft.title.trim()) errors.title = "Describe the job in a few words.";
  return errors;
}

/** A job type's typical price, rounded to a quotable figure. */
function typicalValue(jobType: JobType): number {
  return Math.round((jobType.priceFrom + jobType.priceTo) / 2 / 50) * 50;
}

export function NewLeadSheet({
  open,
  onOpenChange,
  defaultStage,
  defaultCustomerId,
  onCreated,
}: NewLeadSheetProps): ReactElement {
  const company = useCurrentCompany();
  const user = useCurrentUser();
  const catalog = useCatalog();
  const actions = useWorkspaceActions();

  const [draft, setDraft] = useState<Draft>(() => blankDraft(defaultCustomerId, user.id));
  const [submitted, setSubmitted] = useState(false);

  // Every opening starts from a clean form (state adjusted during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(blankDraft(defaultCustomerId, user.id));
      setSubmitted(false);
    }
  }

  // Messages appear after the first submit, then follow every edit.
  const errors: Errors = submitted ? validate(draft) : {};
  const update = (patch: Partial<Draft>): void => setDraft((current) => ({ ...current, ...patch }));

  const jobTypesFor = (moduleId: ModuleId | undefined, category: string | undefined): JobType[] =>
    (moduleId ? catalog.byModule[moduleId]?.categories : undefined)?.find((c) => c.name === category)?.jobTypes ?? [];

  const pickJobType = (name: string): void => {
    const jobType = jobTypesFor(draft.moduleId, draft.category).find((candidate) => candidate.name === name);
    setDraft((current) => {
      const title = !current.title.trim() || current.title === current.filled.title ? name : current.title;
      const value =
        jobType && (current.value === undefined || current.value === current.filled.value)
          ? typicalValue(jobType)
          : current.value;
      const filled = { title: name, value: jobType ? typicalValue(jobType) : undefined };
      return { ...current, jobType: name, title, value, filled };
    });
  };

  /** False keeps the sheet open on the first invalid field; true closes it. */
  const submit = (): boolean => {
    setSubmitted(true);
    const found = validate(draft);
    const { moduleId, category } = draft;
    if (Object.keys(found).length > 0 || !moduleId || !category) return false;

    const customerId = draft.newCustomer
      ? actions.addCustomer({
          name: draft.newCustomer.name.trim(),
          phone: draft.newCustomer.phone.trim(),
          email: draft.newCustomer.email.trim(),
          address: draft.newCustomer.address,
          source: draft.source,
        }).id
      : draft.customerId;
    if (!customerId) return false;

    const lead = actions.addLead({
      customerId,
      title: draft.title.trim(),
      moduleId,
      serviceCategory: category,
      value: draft.value ?? 0,
      source: draft.source,
      stage: defaultStage,
      priority: draft.priority,
      ownerId: draft.ownerId,
    });
    onCreated?.(lead);
    return true;
  };

  const stageName = STAGE_BY_ID[defaultStage ?? "new"].name;
  const syncs = company.ghl.status !== "pending";
  // The description's example comes from the company's own trade: the chosen service, else anything it sells.
  const example =
    jobTypesFor(draft.moduleId, draft.category)[0]?.name ??
    (draft.moduleId ? catalog.byModule[draft.moduleId]?.categories[0]?.jobTypes[0]?.name : undefined) ??
    catalog.categories[0]?.jobTypes[0]?.name;

  return (
    <FormSheet
      description={
        syncs
          ? `It lands in the ${stageName} column and syncs to GoHighLevel.`
          : `It lands in the ${stageName} column of your pipeline.`
      }
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Create lead"
      title="New lead"
    >
      <div className="contents" data-testid="new-lead-form">
        {draft.newCustomer ? (
          <NewCustomerFields
            errors={errors}
            onCancel={() => update({ newCustomer: undefined })}
            onChange={(newCustomer) => update({ newCustomer })}
            value={draft.newCustomer}
          />
        ) : (
          <FormField error={errors.customer} label="Customer" required>
            <CustomerPicker
              id="new-lead-customer"
              onChange={(customerId) => update({ customerId })}
              onCreate={(name) => update({ customerId: undefined, newCustomer: blankCustomer(name, company) })}
              placeholder="Search customers or type a new name"
              value={draft.customerId}
            />
          </FormField>
        )}

        <FormSection title="Job">
          {catalog.modules.length > 1 && (
            <FormField error={errors.moduleId} label="Trade" required>
              <ModulePicker
                className="w-full"
                onChange={(moduleId) => update({ moduleId, category: undefined, jobType: undefined })}
                value={draft.moduleId}
              />
            </FormField>
          )}
          {catalog.modules.length === 1 && (
            // One trade: nothing to choose, but the picker still selects it.
            <ModulePicker onChange={(moduleId) => update({ moduleId })} value={draft.moduleId} />
          )}
          <FormRow>
            <FormField error={errors.category} label="Service" required>
              <ServiceCategoryPicker
                id="new-lead-service"
                moduleId={draft.moduleId}
                onChange={(category) => update({ category, jobType: undefined })}
                value={draft.category}
              />
            </FormField>
            <FormField label="Job type" optional>
              <JobTypePicker
                categoryName={draft.category}
                id="new-lead-job-type"
                moduleId={draft.moduleId}
                onChange={pickJobType}
                value={draft.jobType}
              />
            </FormField>
          </FormRow>
          <FormField error={errors.title} label="Short description" required>
            <Input
              id="new-lead-title"
              maxLength={80}
              onChange={(event: ChangeEvent<HTMLInputElement>) => update({ title: event.target.value })}
              placeholder={example ? `e.g. ${example}` : "What does the customer need?"}
              value={draft.title}
            />
          </FormField>
          <FormField hint="Your best guess — the estimate refines it." label="Estimated value" optional>
            <MoneyInput cents={false} id="new-lead-value" onChange={(value) => update({ value })} value={draft.value} />
          </FormField>
        </FormSection>

        <FormSection title="Details">
          <FormRow>
            <FormField label="Source">
              <LeadSourcePicker id="new-lead-source" onChange={(source) => update({ source })} value={draft.source} />
            </FormField>
            <FormField label="Priority">
              <PriorityPicker id="new-lead-priority" onChange={(priority) => update({ priority })} value={draft.priority} />
            </FormField>
          </FormRow>
          <FormField label="Owner">
            <MemberPicker
              id="new-lead-owner"
              onChange={(ownerId) => update({ ownerId })}
              roles={["owner", "admin", "sales"]}
              value={draft.ownerId}
            />
          </FormField>
        </FormSection>
      </div>
    </FormSheet>
  );
}

function NewCustomerFields({
  value,
  onChange,
  onCancel,
  errors,
}: {
  value: NewCustomerDraft;
  onChange: (value: NewCustomerDraft) => void;
  onCancel: () => void;
  errors: Errors;
}): ReactElement {
  const set = (patch: Partial<NewCustomerDraft>): void => onChange({ ...value, ...patch });
  return (
    <>
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/72 px-3 py-2 text-muted-foreground text-sm">
        <span className="min-w-0">Adding a new customer</span>
        <Button className="-me-1.5 shrink-0" onClick={onCancel} size="xs" variant="ghost">
          <UndoIcon aria-hidden="true" />
          Pick existing
        </Button>
      </div>
      <FormField error={errors.name} label="Full name" required>
        <Input
          autoComplete="off"
          id="new-lead-customer-name"
          onChange={(event: ChangeEvent<HTMLInputElement>) => set({ name: event.target.value })}
          value={value.name}
        />
      </FormField>
      <FormRow>
        <FormField error={errors.contact} label="Phone">
          <PhoneInput id="new-lead-customer-phone" onChange={(phone) => set({ phone })} value={value.phone} />
        </FormField>
        <FormField error={errors.email} label="Email">
          <Input
            autoComplete="off"
            id="new-lead-customer-email"
            inputMode="email"
            onChange={(event: ChangeEvent<HTMLInputElement>) => set({ email: event.target.value })}
            placeholder="name@example.com"
            type="email"
            value={value.email}
          />
        </FormField>
      </FormRow>
      <AddressFields onChange={(address) => set({ address })} value={value.address} />
    </>
  );
}

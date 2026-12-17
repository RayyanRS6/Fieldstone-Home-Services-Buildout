import { Building2Icon, HouseIcon } from "lucide-react";
import type { ChangeEvent, ReactElement } from "react";
import { FormField, FormRow, FormSection, useFormField } from "@/components/shared/form-field";
import { AddressFields, PhoneInput, TagInput } from "@/components/shared/inputs";
import { LeadSourcePicker } from "@/components/shared/pickers";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import type { FormErrors, SheetForm } from "@/features/field/today/use-sheet-form";
import type { NewCustomerInput } from "@/store/actions";
import type { Address, Customer, GhlStatus, LeadSource, ModuleId } from "@/types";

/** What the add and edit sheets hold while someone types. */
export interface CustomerDraft {
  type: Customer["type"];
  name: string;
  phone: string;
  email: string;
  address: Address;
  source: LeadSource;
  tags: string[];
  property: string;
}

export function emptyDraft(state: string): CustomerDraft {
  return {
    type: "residential",
    name: "",
    phone: "",
    email: "",
    address: { line1: "", city: "", state, zip: "" },
    // Most customers typed in by the office called first.
    source: "phone",
    tags: [],
    property: "",
  };
}

export function draftFromCustomer(customer: Customer): CustomerDraft {
  return {
    type: customer.type,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    address: customer.address,
    source: customer.source,
    tags: customer.tags,
    property: customer.property,
  };
}

/* ── Validation ────────────────────────────────────────────────────────── */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ZIP = /^\d{5}(-\d{4})?$/;

/** True once any part of the street address has been typed (the state is pre-filled, so it does not count). */
export function hasAddress(address: Address): boolean {
  return [address.line1, address.city, address.zip].some((part) => part.trim() !== "");
}

export function validateDraft(draft: CustomerDraft): FormErrors<CustomerDraft> {
  const errors: FormErrors<CustomerDraft> = {};
  if (!draft.name.trim()) {
    errors.name = draft.type === "commercial" ? "Enter the business name" : "Enter the customer’s name";
  }
  const phoneDigits = draft.phone.replace(/\D/g, "");
  if (phoneDigits && phoneDigits.length !== 10) errors.phone = "Enter a 10-digit phone number";
  else if (!phoneDigits && !draft.email.trim()) errors.phone = "Add a phone number or an email so the office can reach them";
  if (draft.email.trim() && !EMAIL.test(draft.email.trim())) errors.email = "Enter an email like dana@example.com";
  const { address } = draft;
  if (hasAddress(address)) {
    if (!address.line1.trim() || !address.city.trim() || !address.state || !address.zip.trim()) {
      errors.address = "Finish the address: street, city, state and ZIP code";
    } else if (!ZIP.test(address.zip.trim())) {
      errors.address = "Enter a 5-digit ZIP code";
    }
  }
  return errors;
}

function cleanAddress(address: Address): Address {
  const line2 = address.line2?.trim();
  return {
    line1: address.line1.trim(),
    ...(line2 ? { line2 } : {}),
    city: address.city.trim(),
    state: address.state,
    zip: address.zip.trim(),
  };
}

export function toNewCustomer(draft: CustomerDraft): NewCustomerInput {
  return {
    name: draft.name.trim().replace(/\s+/g, " "),
    email: draft.email.trim().toLowerCase(),
    phone: draft.phone,
    address: cleanAddress(draft.address),
    source: draft.source,
    type: draft.type,
    tags: draft.tags,
    property: draft.property.trim(),
  };
}

type EditableFields = Pick<Customer, "name" | "email" | "phone" | "address" | "tags" | "type" | "property">;

function sameAddress(a: Address, b: Address): boolean {
  return (
    a.line1 === b.line1 &&
    (a.line2 ?? "") === (b.line2 ?? "") &&
    a.city === b.city &&
    a.state === b.state &&
    a.zip === b.zip
  );
}

/** Only what changed, so an untouched save does not push a contact update to GoHighLevel. */
export function customerChanges(customer: Customer, draft: CustomerDraft): Partial<EditableFields> {
  const next = toNewCustomer(draft);
  const changes: Partial<EditableFields> = {};
  if (next.name !== customer.name) changes.name = next.name;
  if (next.email !== customer.email) changes.email = next.email;
  if (next.phone !== customer.phone) changes.phone = next.phone;
  if (!sameAddress(next.address, customer.address)) changes.address = next.address;
  if (next.tags?.join("\u0000") !== customer.tags.join("\u0000")) changes.tags = next.tags;
  if (next.type !== customer.type) changes.type = next.type;
  if (next.property !== customer.property) changes.property = next.property;
  return changes;
}

/* ── Copy ──────────────────────────────────────────────────────────────── */

/** Where a saved contact goes, in the sheet's description. A suspension pauses sync whatever the connection's health. */
export function syncNote(ghl: GhlStatus, suspended = false): string {
  if (ghl === "pending") return "Saved here, and sent to GoHighLevel once it’s connected.";
  if (suspended) return "Saved here; changes queue until the workspace is reactivated.";
  if (ghl === "disconnected") return "Saved here and queued for GoHighLevel until the connection is back.";
  return "Saved here and kept in two-way sync with the contact in GoHighLevel.";
}

const PROPERTY_EXAMPLE: Partial<Record<ModuleId, string>> = {
  hvac: "2,400 sq ft · built 1998 · gas furnace in the attic",
  plumbing: "3 baths · 50-gal gas water heater in the garage",
  renovation: "Primary bath 9 × 12 ft · built 1985",
  roofing: "24 squares · asphalt shingle · 12-year-old roof",
  electrical: "200-amp panel · built 1978 · detached garage",
};

/** The house's tags first (most used), then a few every office uses. */
const COMMON_TAGS = ["VIP", "Financing", "Prefers text", "Prefers email", "Gate code on file"] as const;

export function tagSuggestions(tagsInUse: readonly string[]): string[] {
  return [...new Set([...tagsInUse, ...COMMON_TAGS])];
}

/* ── Fields ────────────────────────────────────────────────────────────── */

const TYPES = [
  { value: "residential", label: "Residential", icon: HouseIcon },
  { value: "commercial", label: "Commercial", icon: Building2Icon },
] as const;

function TypeToggle({
  value,
  onChange,
}: {
  value: Customer["type"];
  onChange: (value: Customer["type"]) => void;
}): ReactElement {
  const field = useFormField();
  return (
    <SegmentedControl aria-labelledby={field?.labelId} className="w-full sm:w-fit" role="group">
      {TYPES.map(({ value: type, label, icon: Icon }) => (
        <SegmentedControlItem
          aria-pressed={value === type}
          className="flex-1 sm:flex-none"
          data-pressed={value === type ? "" : undefined}
          key={type}
          onClick={() => onChange(type)}
        >
          <Icon aria-hidden="true" />
          {label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

export interface CustomerFieldsProps {
  form: SheetForm<CustomerDraft>;
  /** The source is how they first found the company — set once, when the customer is added. */
  withSource: boolean;
  tagOptions: readonly string[];
  /** The company's first trade, for a property-notes example in its own words. */
  moduleId: ModuleId | undefined;
}

export function CustomerFields({ form, withSource, tagOptions, moduleId }: CustomerFieldsProps): ReactElement {
  const { draft, update, errors } = form;
  const business = draft.type === "commercial";
  const example = business
    ? "Commercial · 8,000 sq ft · two rooftop units · after-hours access"
    : ((moduleId && PROPERTY_EXAMPLE[moduleId]) ?? "Square footage, year built, equipment, access");

  return (
    <>
      <FormSection title="Contact">
        <FormField label="Customer type">
          <TypeToggle onChange={(type) => update({ type })} value={draft.type} />
        </FormField>
        <FormField error={errors.name} label={business ? "Business name" : "Full name"}>
          <Input
            autoComplete={business ? "organization" : "name"}
            onChange={(event: ChangeEvent<HTMLInputElement>) => update({ name: event.target.value })}
            placeholder={business ? "Cedar Park Dental Group" : "Dana Whitfield"}
            value={draft.name}
          />
        </FormField>
        <FormRow>
          <FormField error={errors.phone} label="Phone">
            <PhoneInput onChange={(phone) => update({ phone })} value={draft.phone} />
          </FormField>
          <FormField error={errors.email} label="Email">
            <Input
              autoComplete="email"
              inputMode="email"
              onChange={(event: ChangeEvent<HTMLInputElement>) => update({ email: event.target.value })}
              placeholder="dana@example.com"
              type="email"
              value={draft.email}
            />
          </FormField>
        </FormRow>
      </FormSection>
      <FormSection description="Where the crew will work." title="Service address">
        <AddressFields onChange={(address) => update({ address })} value={draft.address} />
        {errors.address && (
          <p className="-mt-2 text-destructive-foreground text-xs" role="alert">
            {errors.address}
          </p>
        )}
      </FormSection>
      <FormSection title="Details">
        {withSource && (
          <FormField hint="How they first found you. Reports credit their work to it." label="Source">
            <LeadSourcePicker onChange={(source) => update({ source })} value={draft.source} />
          </FormField>
        )}
        <FormField label="Tags" optional>
          <TagInput onChange={(tags) => update({ tags })} suggestions={tagOptions} value={draft.tags} />
        </FormField>
        <FormField hint="Shared with the crew before every visit." label="Property notes" optional>
          <Textarea
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) => update({ property: event.target.value })}
            placeholder={example}
            rows={3}
            value={draft.property}
          />
        </FormField>
      </FormSection>
    </>
  );
}

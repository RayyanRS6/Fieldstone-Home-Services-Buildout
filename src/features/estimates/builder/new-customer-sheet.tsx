import { type ReactElement, useState } from "react";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { AddressFields, PhoneInput } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import { useCurrentCompany, useWorkspaceActions } from "@/store";
import type { Address } from "@/types";

interface CustomerDraft {
  name: string;
  phone: string;
  email: string;
  address: Address;
}

type CustomerErrors = Partial<Record<"name" | "phone" | "email" | "address", string>>;

function validate(draft: CustomerDraft): CustomerErrors {
  const errors: CustomerErrors = {};
  if (draft.name.trim().length < 2) errors.name = "Enter the customer’s name.";
  if (draft.phone.replace(/\D/g, "").length < 10) errors.phone = "Enter a 10-digit number, like (512) 555-0142.";
  if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
    errors.email = "Enter an email like dana@example.com.";
  }
  const { line1, city, state, zip } = draft.address;
  if (!line1.trim() || !city.trim() || !state || !/^\d{5}$/.test(zip.trim())) {
    errors.address = "Street, city, state and a 5-digit ZIP — the job site prints on the estimate.";
  }
  return errors;
}

export interface NewCustomerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What was typed in the customer search. */
  initialName: string;
  onCreated: (customerId: string) => void;
}

/**
 * Add a customer without leaving the estimate — what a brand-new company
 * needs before its first quote. The store adds the GoHighLevel contact.
 */
export function NewCustomerSheet({ open, onOpenChange, initialName, onCreated }: NewCustomerSheetProps): ReactElement {
  const company = useCurrentCompany();
  const actions = useWorkspaceActions();
  // Most customers are local: start the address in the company's own city.
  const [draft, setDraft] = useState<CustomerDraft>({
    name: initialName,
    phone: "",
    email: "",
    address: { line1: "", city: company.city, state: company.state, zip: "" },
  });
  const [errors, setErrors] = useState<CustomerErrors>({});
  const set = (changes: Partial<CustomerDraft>): void => setDraft((current) => ({ ...current, ...changes }));

  return (
    <FormSheet
      description="Saved to your customers and added to GoHighLevel as a contact."
      onOpenChange={onOpenChange}
      onSubmit={() => {
        const found = validate(draft);
        setErrors(found);
        if (Object.keys(found).length > 0) return false;
        const customer = actions.addCustomer({
          name: draft.name.trim(),
          phone: draft.phone,
          email: draft.email.trim(),
          address: { ...draft.address, line1: draft.address.line1.trim(), city: draft.address.city.trim(), zip: draft.address.zip.trim() },
          source: "phone",
        });
        onCreated(customer.id);
        return true;
      }}
      open={open}
      submitLabel="Add customer"
      title="New customer"
    >
      <FormField error={errors.name} label="Name" required>
        <Input autoComplete="off" onValueChange={(name) => set({ name })} value={draft.name} />
      </FormField>
      <FormRow>
        <FormField error={errors.phone} label="Mobile" required>
          <PhoneInput onChange={(phone) => set({ phone })} value={draft.phone} />
        </FormField>
        <FormField error={errors.email} label="Email" optional>
          <Input autoComplete="off" onValueChange={(email) => set({ email })} type="email" value={draft.email} />
        </FormField>
      </FormRow>
      <FormSection description="Where the work happens — printed on the estimate." title="Service address">
        <AddressFields onChange={(address) => set({ address })} value={draft.address} />
        {errors.address && (
          <p className="-mt-2 text-pretty text-destructive-foreground text-sm" role="alert">
            {errors.address}
          </p>
        )}
      </FormSection>
    </FormSheet>
  );
}

import { type ReactElement, useMemo } from "react";
import { FormSheet } from "@/components/shared/form-sheet";
import { useSheetForm } from "@/features/field/today/use-sheet-form";
import { useCurrentCompany, useEnabledModules, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { Customer, ModuleId } from "@/types";
import {
  CustomerFields,
  customerChanges,
  draftFromCustomer,
  emptyDraft,
  syncNote,
  tagSuggestions,
  toNewCustomer,
  validateDraft,
} from "./customer-form";
import { customerFacets } from "./selectors";

/** Tag suggestions in the house's own words, plus the module the property-notes example speaks for. */
function useFieldOptions(): { tagOptions: string[]; moduleId: ModuleId | undefined } {
  const customers = useWorkspaceSlice("customers");
  const modules = useEnabledModules();
  const tagOptions = useMemo(() => tagSuggestions(customerFacets(customers).tags), [customers]);
  return { tagOptions, moduleId: modules[0]?.id };
}

export interface AddCustomerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (customer: Customer) => void;
}

/** "Add customer": a new contact, created in GoHighLevel by the store action. */
export function AddCustomerSheet({ open, onOpenChange, onCreated }: AddCustomerSheetProps): ReactElement {
  const company = useCurrentCompany();
  const actions = useWorkspaceActions();
  const options = useFieldOptions();
  const form = useSheetForm(open, () => emptyDraft(company.state));

  return (
    <FormSheet
      description={syncNote(company.ghl.status, company.status === "suspended")}
      onOpenChange={onOpenChange}
      onSubmit={() => {
        const errors = validateDraft(form.draft);
        form.setErrors(errors);
        if (Object.keys(errors).length > 0) return false;
        const customer = actions.addCustomer(toNewCustomer(form.draft));
        onCreated?.(customer);
      }}
      open={open}
      submitLabel="Add customer"
      title="Add customer"
    >
      <CustomerFields form={form} withSource {...options} />
    </FormSheet>
  );
}

export interface EditCustomerSheetProps {
  customer: Customer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** "Edit details": saves only what changed, which the store pushes to the GoHighLevel contact. */
export function EditCustomerSheet({ customer, open, onOpenChange }: EditCustomerSheetProps): ReactElement {
  const company = useCurrentCompany();
  const actions = useWorkspaceActions();
  const options = useFieldOptions();
  const form = useSheetForm(open, () => draftFromCustomer(customer));

  return (
    <FormSheet
      description={syncNote(company.ghl.status, company.status === "suspended")}
      onOpenChange={onOpenChange}
      onSubmit={() => {
        const errors = validateDraft(form.draft);
        form.setErrors(errors);
        if (Object.keys(errors).length > 0) return false;
        const changes = customerChanges(customer, form.draft);
        if (Object.keys(changes).length > 0) actions.updateCustomer(customer.id, changes);
      }}
      open={open}
      submitLabel="Save changes"
      title="Edit customer"
    >
      <CustomerFields form={form} withSource={false} {...options} />
    </FormSheet>
  );
}

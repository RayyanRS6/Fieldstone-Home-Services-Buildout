import { type ReactElement, useState } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { CustomerPicker, LeadPicker } from "@/components/shared/pickers";
import { SectionCard } from "@/components/shared/section-card";
import { Input } from "@/components/ui/input";
import { useCatalog, useLookups } from "@/store";
import type { EstimateDraft } from "./draft";
import { jobExample } from "./examples";
import { NewCustomerSheet } from "./new-customer-sheet";
import { StepTitle } from "./step-title";

export interface CustomerSectionProps {
  draft: EstimateDraft;
  update: (changes: Partial<EstimateDraft>) => void;
  error?: string;
}

/** A saved draft can change customer or lead too: saving moves the lead's estimate link with it. */
export function CustomerSection({ draft, update, error }: CustomerSectionProps): ReactElement {
  const lookups = useLookups();
  const catalog = useCatalog();
  const lead = lookups.lead(draft.leadId);
  const example = jobExample(catalog, draft.moduleId);
  // Someone new, typed into the customer search: added in a sheet, then chosen.
  const [newCustomer, setNewCustomer] = useState<{ name: string; open: boolean }>({ name: "", open: false });

  const chooseCustomer = (customerId: string | undefined): void => {
    // A lead belongs to one customer: drop it when the estimate goes to someone else.
    const keepLead = lead !== undefined && lead.customerId === customerId;
    update({ customerId, leadId: keepLead ? draft.leadId : undefined });
  };

  const chooseLead = (leadId: string | undefined): void => {
    const picked = lookups.lead(leadId);
    if (!picked) {
      update({ leadId: undefined });
      return;
    }
    update({
      leadId: picked.id,
      customerId: picked.customerId,
      // Fill in what is still empty; never overwrite what was typed or chosen.
      title: draft.title.trim() ? draft.title : picked.title,
      moduleId: draft.moduleId ?? (catalog.byModule[picked.moduleId] ? picked.moduleId : undefined),
    });
  };

  return (
    <SectionCard
      contentClassName="flex flex-col gap-5"
      description="Who it’s for, and the headline they’ll see on the proposal."
      title={
        <StepTitle done={Boolean(draft.customerId)} step={1}>
          Customer & job
        </StepTitle>
      }
    >
      <FormRow>
        <FormField error={error} label="Customer" required>
          <CustomerPicker
            onChange={chooseCustomer}
            onCreate={(name) => setNewCustomer({ name, open: true })}
            value={draft.customerId}
          />
        </FormField>
        <FormField
          hint={
            draft.leadId ? "Sending moves this lead to Estimate sent." : "Optional — link the opportunity this quote answers."
          }
          label="Linked lead"
        >
          <LeadPicker
            customerId={draft.customerId}
            disabled={!draft.customerId}
            onChange={chooseLead}
            openOnly
            placeholder={draft.customerId ? "Select a lead" : "Choose a customer first"}
            value={draft.leadId}
          />
        </FormField>
      </FormRow>
      <FormField
        hint={
          example.title
            ? `The proposal’s headline, e.g. “${example.title}”.`
            : "The proposal’s headline — the work, in a few words."
        }
        label="Title"
      >
        <Input
          autoComplete="off"
          onValueChange={(title) => update({ title })}
          placeholder="What’s the job?"
          value={draft.title}
        />
      </FormField>
      <NewCustomerSheet
        initialName={newCustomer.name}
        // A new name starts a fresh form.
        key={newCustomer.name}
        onCreated={(customerId) => chooseCustomer(customerId)}
        onOpenChange={(open) => setNewCustomer((current) => ({ ...current, open }))}
        open={newCustomer.open}
      />
    </SectionCard>
  );
}

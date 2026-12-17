import type { ReactElement } from "react";
import { FieldScreen } from "@/components/shell/field-screen";
import type { Customer, Lead } from "@/types";
import { LeadActivity } from "./lead-activity";
import { LeadCustomerCard } from "./lead-customer-card";
import { isOpenLead } from "./lead-model";
import { LeadNotes } from "./lead-notes";
import { LeadOpportunity } from "./lead-opportunity";
import { LeadVisits } from "./lead-visits";
import { NextAction } from "./next-action";
import { StagePicker } from "./stage-picker";

/**
 * One lead in the technician app: the customer and how to reach them, what
 * they want, the stage (moved in one tap), the next step, notes, visits and
 * what has happened so far.
 */
export function LeadScreen({ lead, customer }: { lead: Lead; customer: Customer }): ReactElement {
  return (
    <FieldScreen back subtitle={lead.title} title={customer.name}>
      <LeadCustomerCard customer={customer} />
      <LeadOpportunity lead={lead} />
      <StagePicker customerName={customer.name} lead={lead} />
      {isOpenLead(lead) && <NextAction lead={lead} />}
      <LeadNotes key={lead.id} lead={lead} />
      <LeadVisits customer={customer} lead={lead} />
      <LeadActivity customer={customer} lead={lead} />
    </FieldScreen>
  );
}

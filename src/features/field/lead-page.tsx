import { UsersIcon } from "lucide-react";
import type { ReactElement } from "react";
import { useParams } from "react-router";
import { paths } from "@/app/paths";
import { useLookups } from "@/store";
import { RecordNotFound } from "./jobs/record-not-found";
import { LeadScreen } from "./leads/lead-screen";

/** /field/leads/:leadId — one lead, worked from the phone. */
export default function FieldLeadPage(): ReactElement {
  const { leadId } = useParams();
  const lookups = useLookups();
  const lead = lookups.lead(leadId);
  const customer = lookups.customer(lead?.customerId);

  if (!lead || !customer) {
    return (
      <RecordNotFound
        actionLabel="All leads"
        description="It may have been removed or merged, or it belongs to another company's workspace."
        heading="This lead isn't available"
        icon={UsersIcon}
        title="Lead"
        to={paths.field.leads}
      />
    );
  }
  return <LeadScreen customer={customer} key={lead.id} lead={lead} />;
}

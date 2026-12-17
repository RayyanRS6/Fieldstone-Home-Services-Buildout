import { LayersIcon } from "lucide-react";
import type { ReactElement } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { useCatalog, useCurrentCompany } from "@/store";
import { TabBody, TabHeader } from "../shared/tab-header";
import { ModuleServicesCard } from "./module-services-card";
import { OtherIndustries } from "./other-industries";

export default function ServicesTab(): ReactElement {
  const company = useCurrentCompany();
  const catalog = useCatalog();

  return (
    <TabBody>
      <TabHeader
        description="The trades and service lines your platform admin set up for you. Switch a service line off to hide it from lead forms, pickers, filters and your public estimator."
        title="Industries & services"
      />
      {catalog.modules.length === 0 ? (
        <SectionCard>
          <EmptyState
            compact
            description={`Once your platform admin activates a trade for ${company.name}, its service lines appear here.`}
            icon={LayersIcon}
            title="No industries yet"
          />
        </SectionCard>
      ) : (
        catalog.modules.map((entry) => <ModuleServicesCard entry={entry} key={entry.module.id} />)
      )}
      <OtherIndustries active={company.modules} />
    </TabBody>
  );
}

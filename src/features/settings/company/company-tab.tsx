import type { ReactElement } from "react";
import { useCurrentCompany } from "@/store";
import { TabBody, TabHeader } from "../shared/tab-header";
import { BrandCard } from "./brand-card";
import { DetailsCard } from "./details-card";
import { EstimatesCard } from "./estimates-card";
import { HoursCard } from "./hours-card";
import { PlanCard } from "./plan-card";

export default function CompanyTab(): ReactElement {
  const company = useCurrentCompany();
  return (
    <TabBody>
      <TabHeader
        description="How your company appears to customers, when you work and how estimates and jobs are numbered."
        title="Company profile"
      />
      <BrandCard company={company} />
      <DetailsCard company={company} />
      <div className="grid min-w-0 gap-6 2xl:grid-cols-2 2xl:gap-4">
        <HoursCard />
        <EstimatesCard />
      </div>
      <PlanCard company={company} />
    </TabBody>
  );
}

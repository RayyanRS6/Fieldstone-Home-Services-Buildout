import type { ReactElement } from "react";
import { Page, PageHeader } from "@/components/shared/page";
import { ApiSection } from "./platform/settings/api-section";
import { DangerZone } from "./platform/settings/danger-zone";
import { BrandingSection, OnboardingSection, SecuritySection } from "./platform/settings/general-sections";
import { StaffSection } from "./platform/settings/staff-section";

export default function AdminSettingsPage(): ReactElement {
  return (
    <Page width="narrow">
      <PageHeader
        description="How the platform presents itself, where new companies start, and who can run it. Each section saves on its own."
        title="Platform settings"
      />
      <BrandingSection />
      <OnboardingSection />
      <SecuritySection />
      <StaffSection />
      <ApiSection />
      <DangerZone />
    </Page>
  );
}

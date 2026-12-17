import { MotionConfig } from "motion/react";
import { type ReactElement, Suspense } from "react";
import { Navigate, useParams } from "react-router";
import { paths } from "@/app/paths";
import { Page, PageHeader } from "@/components/shared/page";
import { useCrumb } from "@/components/shell/crumbs";
import { RouteFallback } from "@/components/shell/route-states";
import { useCurrentCompany } from "@/store";
import { SettingsNav, SettingsTabRow } from "./settings-nav";
import { TAB_CONTENT } from "./tab-content";
import { DEFAULT_SETTINGS_TAB, isSettingsTab, settingsTabMeta } from "./tabs";

/**
 * Company settings: /app/settings (the company profile) and /app/settings/:tab.
 * Each tab is its own lazily loaded screen and every change saves as it is
 * made, so there is no global Save button.
 */
export default function SettingsPage(): ReactElement {
  const { tab: param } = useParams();
  const company = useCurrentCompany();
  const valid = isSettingsTab(param);
  const tab = valid ? param : DEFAULT_SETTINGS_TAB;
  const meta = settingsTabMeta(tab);

  // "Summit Home Services › Settings › Price book" while a tab is open by URL.
  useCrumb(valid ? meta.label : undefined);

  // An unknown tab name (an old link, a typo) lands on the profile instead of a dead end.
  if (param !== undefined && !valid) return <Navigate replace to={paths.app.settings} />;

  const Content = TAB_CONTENT[tab];

  return (
    <MotionConfig reducedMotion="user">
      <Page>
        <PageHeader
          description={<>Everything {company.name} sets up for itself. Changes save as you make them.</>}
          title="Settings"
        >
          {/* The vertical nav needs the room of a wide screen: next to the app sidebar at 1024 px it would leave tabs ~400 px. */}
          <SettingsTabRow active={tab} className="xl:hidden" />
        </PageHeader>
        <div className="flex min-w-0 items-start gap-10">
          <SettingsNav active={tab} className="hidden xl:flex" />
          <div className="min-w-0 flex-1">
            <Suspense fallback={<RouteFallback />}>
              {/* Keyed so a newly opened tab rises in like the rest of the page. */}
              <div className="min-w-0 animate-[enter_0.35s_var(--ease-out-quint)_backwards] motion-reduce:animate-none" key={tab}>
                <Content />
              </div>
            </Suspense>
          </div>
        </div>
      </Page>
    </MotionConfig>
  );
}

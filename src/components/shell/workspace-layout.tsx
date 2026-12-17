import type { ReactElement } from "react";
import { paths } from "@/app/paths";
import { plural } from "@/lib/format";
import { useCurrentCompany } from "@/store";
import { WorkspaceSidebar } from "./app-sidebar";
import { type NavItem, WORKSPACE_NAV, WORKSPACE_SETTINGS, WORKSPACE_TABS } from "./nav";
import { useInboxCount } from "./nav-counts";
import { NotificationsPopover } from "./notifications-popover";
import { OfficeFrame } from "./office-frame";
import { SyncIndicator } from "./sync-indicator";
import { ThemeToggle } from "./theme-toggle";
import { useWorkspaceNotice, WorkspaceBanner } from "./workspace-banner";

const SECTIONS: NavItem[] = [...WORKSPACE_NAV.flatMap((group) => group.items), WORKSPACE_SETTINGS];

/**
 * Shell of the company workspace (/app/*). It reads only what the frame itself shows (the phone "More" dot):
 * the sidebar reads its own counts, so a moved lead or a booked visit re-renders one menu row, not the frame.
 */
export default function WorkspaceLayout(): ReactElement {
  const company = useCurrentCompany();
  const notice = useWorkspaceNotice();
  const unread = useInboxCount();
  return (
    <OfficeFrame
      banner={notice && <WorkspaceBanner notice={notice} />}
      // The inbox lives only in the sheet on phones.
      moreAlert={unread > 0 ? plural(unread, "unread conversation") : undefined}
      root={{ label: company.name, to: paths.app.root }}
      sections={SECTIONS}
      sidebar={<WorkspaceSidebar />}
      tabs={WORKSPACE_TABS}
      tools={
        <>
          <SyncIndicator />
          <NotificationsPopover />
          <ThemeToggle className="max-md:hidden" />
        </>
      }
    />
  );
}

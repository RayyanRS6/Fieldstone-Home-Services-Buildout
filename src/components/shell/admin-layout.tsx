import type { ReactElement } from "react";
import { paths } from "@/app/paths";
import { plural } from "@/lib/format";
import { AdminSidebar } from "./admin-sidebar";
import { ADMIN_NAV, ADMIN_TABS } from "./nav";
import { useAdminNavCounts } from "./nav-counts";
import { OfficeFrame } from "./office-frame";
import { OpenWorkspaceMenu } from "./open-workspace-menu";
import { ThemeToggle } from "./theme-toggle";

const SECTIONS = ADMIN_NAV.flatMap((group) => group.items);

/** Shell of the platform admin console (/admin/*). */
export default function AdminLayout(): ReactElement {
  const counts = useAdminNavCounts();
  const attention = counts.ghlAttention ?? 0;
  return (
    <OfficeFrame
      // GoHighLevel connections live only in the sheet on phones.
      moreAlert={attention > 0 ? `${plural(attention, "GoHighLevel connection")} to review` : undefined}
      root={{ label: "Platform", to: paths.admin.root }}
      sections={SECTIONS}
      sidebar={<AdminSidebar counts={counts} />}
      tabs={ADMIN_TABS}
      tools={
        <>
          <OpenWorkspaceMenu />
          <ThemeToggle className="max-md:hidden" />
        </>
      }
    />
  );
}

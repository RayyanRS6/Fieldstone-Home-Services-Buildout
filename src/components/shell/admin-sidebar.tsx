import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { BrandMark } from "@/components/shared/brand-mark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { BRAND } from "@/config/brand";
import { PLATFORM_ACTOR } from "@/store";
import { ADMIN_NAV } from "./nav";
import type { NavCounts } from "./nav-counts";
import { NAV_CONTENT, NAV_ITEM_LG, NavGroups, SIDEBAR_FOOTER, SIDEBAR_HEADER } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

/** The platform staff member signed in to the admin console (fictional, like everyone in the demo) — the audit log's actor. */
const PLATFORM_USER = {
  name: PLATFORM_ACTOR,
  role: "Platform admin",
  email: `${PLATFORM_ACTOR.toLowerCase().replace(/\s+/g, ".")}@${BRAND.supportEmail.split("@")[1]}`,
  hue: 262,
};

/** Sidebar of the platform admin console (/admin). */
export function AdminSidebar({ counts }: { counts: NavCounts }): ReactElement {
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className={SIDEBAR_HEADER}>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton className={NAV_ITEM_LG} render={<Link to={paths.admin.root} />} size="lg" tooltip={BRAND.name}>
              <BrandMark className="size-8" />
              <span className="grid min-w-0 flex-1 text-start leading-tight">
                <span className="truncate font-semibold text-sidebar-accent-foreground tracking-tight">{BRAND.name}</span>
                <span className="truncate text-muted-foreground text-xs">Platform admin</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className={NAV_CONTENT}>
        <NavGroups counts={counts} groups={ADMIN_NAV} />
      </SidebarContent>
      <SidebarFooter className={SIDEBAR_FOOTER}>
        <UserMenu
          email={PLATFORM_USER.email}
          hue={PLATFORM_USER.hue}
          name={PLATFORM_USER.name}
          role={PLATFORM_USER.role}
          settingsTo={paths.admin.settings}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

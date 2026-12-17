import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleIcon } from "@/components/shared/module-badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { ROLE } from "@/data/labels";
import { cn } from "@/lib/utils";
import { describeScope, useCatalog, useCurrentUser } from "@/store";
import { WORKSPACE_NAV, WORKSPACE_SETTINGS } from "./nav";
import { useWorkspaceNavCounts } from "./nav-counts";
import {
  GROUP_LABEL,
  NAV_CONTENT,
  NAV_GROUP,
  NAV_ITEM,
  NAV_ITEM_TALL,
  NavGroups,
  NavMenuItem,
  SIDEBAR_FOOTER,
  SIDEBAR_HEADER,
} from "./sidebar-nav";
import { UserMenu } from "./user-menu";
import { WorkspaceSwitcher } from "./workspace-switcher";

/**
 * The industries this company runs, as the platform admin activated (and
 * possibly narrowed) them. Hidden while the sidebar is collapsed to icons.
 */
function IndustriesGroup(): ReactElement | null {
  const { modules } = useCatalog();
  const { isMobile, setOpenMobile } = useSidebar();
  if (modules.length === 0) return null;
  return (
    <SidebarGroup className={cn("mt-auto group-data-[collapsible=icon]:hidden", NAV_GROUP)}>
      <SidebarGroupLabel className={GROUP_LABEL}>Industries</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          {modules.map((entry) => (
            <SidebarMenuItem key={entry.module.id}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuButton
                      className={entry.scoped ? NAV_ITEM_TALL : NAV_ITEM}
                      render={
                        <Link
                          onClick={() => {
                            if (isMobile) setOpenMobile(false);
                          }}
                          to={paths.app.settingsTab("services")}
                        />
                      }
                    />
                  }
                >
                  {/* 20px tile pulled 4px left, so its label lines up with the nav labels above. */}
                  <ModuleIcon className="-ms-1 size-5 rounded-md [&_svg]:size-3" moduleId={entry.module.id} size="sm" />
                  <span className="grid min-w-0 leading-tight">
                    <span className="truncate">{entry.module.name}</span>
                    {entry.scoped && (
                      <span className="truncate text-muted-foreground text-xs">{describeScope(entry)}</span>
                    )}
                  </span>
                </TooltipTrigger>
                <TooltipPopup side="right" sideOffset={8}>
                  Activated by your platform admin
                </TooltipPopup>
              </Tooltip>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function WorkspaceUser(): ReactElement {
  const user = useCurrentUser();
  return (
    <UserMenu
      email={user.email}
      hue={user.hue}
      initials={user.initials}
      name={user.name}
      role={ROLE[user.role].label}
      settingsTo={paths.app.settings}
    />
  );
}

/**
 * The workspace's destinations with their live counts. The counts are read here, not by the layout: a moved
 * lead changes "New leads" and re-renders this menu's one row, not the frame around every page.
 */
function WorkspaceNavGroups(): ReactElement {
  const counts = useWorkspaceNavCounts();
  return <NavGroups counts={counts} groups={WORKSPACE_NAV} />;
}

/** Sidebar of the company workspace (/app). */
export function WorkspaceSidebar(): ReactElement {
  return (
    <Sidebar className="md:border-e" collapsible="icon" variant="inset">
      <SidebarHeader className={SIDEBAR_HEADER}>
        <WorkspaceSwitcher />
      </SidebarHeader>
      <SidebarContent className={NAV_CONTENT}>
        <WorkspaceNavGroups />
        <IndustriesGroup />
      </SidebarContent>
      <SidebarFooter className={cn("gap-1 border-t", SIDEBAR_FOOTER)}>
        <SidebarMenu>
          <NavMenuItem item={WORKSPACE_SETTINGS} />
        </SidebarMenu>
        <WorkspaceUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

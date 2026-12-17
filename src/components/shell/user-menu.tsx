import { ChevronsUpDownIcon, LogOutIcon, SettingsIcon, SunMoonIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { PersonAvatar } from "@/components/shared/person";
import {
  Menu,
  MenuLinkItem,
  MenuPopup,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "@/components/ui/menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { ExperienceMenuGroup } from "./experience-menu";
import { MENU_POPUP } from "./menu-motion";
import { NAV_ITEM_LG } from "./sidebar-nav";
import { ThemeRadioItems } from "./theme-toggle";

export interface UserMenuProps {
  name: string;
  email: string;
  /** Shown under the name: "Owner", "Platform admin". */
  role: string;
  initials?: string;
  /** Avatar tint, 0–360. */
  hue?: number;
  /** Where the "Settings" item goes. */
  settingsTo: string;
}

/** The signed-in person at the foot of an office sidebar: settings, theme, experiences, sign out. */
export function UserMenu({ name, email, role, initials, hue, settingsTo }: UserMenuProps): ReactElement {
  const { isMobile, state } = useSidebar();
  const iconOnly = state === "collapsed" && !isMobile;
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Menu>
          <MenuTrigger
            render={
              <SidebarMenuButton
                className={cn("data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground", NAV_ITEM_LG)}
                size="lg"
                tooltip={name}
              />
            }
          >
            <PersonAvatar hue={hue} initials={initials} name={name} />
            <span className="grid min-w-0 flex-1 text-start leading-tight">
              <span className="truncate font-medium text-sidebar-accent-foreground">{name}</span>
              <span className="truncate text-muted-foreground text-xs">{role}</span>
            </span>
            <ChevronsUpDownIcon className="ms-auto text-muted-foreground" />
          </MenuTrigger>
          <MenuPopup
            align={iconOnly ? "end" : "start"}
            // A fixed width while the trigger is just the avatar; otherwise exactly as wide as the trigger.
            className={cn(iconOnly ? "w-60" : "w-(--anchor-width)", MENU_POPUP)}
            side={iconOnly ? "right" : "top"}
            sideOffset={iconOnly ? 8 : 6}
          >
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <PersonAvatar hue={hue} initials={initials} name={name} />
              <div className="grid min-w-0 leading-tight">
                <span className="truncate font-medium text-sm">{name}</span>
                <span className="truncate text-muted-foreground text-xs">{email}</span>
              </div>
            </div>
            <MenuSeparator />
            <MenuLinkItem render={<Link to={settingsTo} />}>
              <SettingsIcon />
              Settings
            </MenuLinkItem>
            <MenuSub>
              <MenuSubTrigger>
                <SunMoonIcon className="opacity-80" />
                Theme
              </MenuSubTrigger>
              <MenuSubPopup className={cn("w-36", MENU_POPUP)}>
                <ThemeRadioItems />
              </MenuSubPopup>
            </MenuSub>
            <MenuSeparator />
            <ExperienceMenuGroup />
            <MenuSeparator />
            <MenuLinkItem render={<Link to={paths.home} />}>
              <LogOutIcon />
              Sign out
            </MenuLinkItem>
          </MenuPopup>
        </Menu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

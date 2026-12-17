import { ChevronDownIcon, StoreIcon } from "lucide-react";
import type { ReactElement } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { Button } from "@/components/ui/button";
import { Menu, MenuGroup, MenuGroupLabel, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useSwitchCompany } from "@/store";
import { MENU_POPUP } from "./menu-motion";
import { CompanyMenuItems } from "./workspace-switcher";

/** Admin top bar: jump into any company's workspace. Icon-only on phones. */
export function OpenWorkspaceMenu(): ReactElement {
  const switchCompany = useSwitchCompany();
  const navigate = useNavigate();
  const { isMobile } = useSidebar();
  return (
    <Menu>
      <Tooltip disabled={!isMobile}>
        <TooltipTrigger
          render={
            <MenuTrigger
              render={
                <Button
                  aria-label={isMobile ? "Open a workspace" : undefined}
                  size={isMobile ? "icon" : "default"}
                  variant={isMobile ? "ghost" : "outline"}
                />
              }
            />
          }
        >
          <StoreIcon />
          {!isMobile && (
            <>
              Open workspace
              <ChevronDownIcon className="-me-1 opacity-60" />
            </>
          )}
        </TooltipTrigger>
        <TooltipPopup side="bottom">Open a workspace</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={cn("w-88 max-w-[calc(100vw-1rem)]", MENU_POPUP)}>
        <MenuGroup>
          <MenuGroupLabel>Open a company workspace</MenuGroupLabel>
          <CompanyMenuItems
            onSelect={(company) => {
              switchCompany(company.id);
              void navigate(paths.app.root);
            }}
          />
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}

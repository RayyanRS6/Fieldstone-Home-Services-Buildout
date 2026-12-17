/**
 * The company switcher at the top of the workspace sidebar — the way a demo
 * moves between tenants — and the company list it shares with the admin
 * console's "Open workspace" menu.
 */
import { Building2Icon, CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { ModuleDot } from "@/components/shared/module-badge";
import { CompanyStatusBadge } from "@/components/shared/status-badge";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuLinkItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { PLAN_BY_ID } from "@/data/plans";
import { plural } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useCompanies, useCurrentCompany, useSwitchCompany } from "@/store";
import type { Company } from "@/types";
import { MENU_POPUP } from "./menu-motion";
import { NAV_ITEM_LG } from "./sidebar-nav";

/** "Scale plan · 3 industries" */
export function companyCaption(company: Pick<Company, "plan" | "modules">): string {
  return `${PLAN_BY_ID[company.plan].name} plan · ${plural(company.modules.length, "industry", "industries")}`;
}

/**
 * Where to land after switching company: the same page, or the section's root
 * when the URL points at a record of the old company (settings tabs are pages,
 * not records, so they stay).
 */
function landingPath(pathname: string): string {
  const [surface, section, record] = pathname.split("/").filter(Boolean);
  if (!section || !record || section === "settings") return pathname;
  return `/${surface}/${section}`;
}

/** Every company as a menu item: avatar, name, city, module dots, and its status when not active. */
export function CompanyMenuItems({
  currentId,
  onSelect,
}: {
  /** Checked. */
  currentId?: string;
  onSelect: (company: Company) => void;
}): ReactElement[] {
  const companies = useCompanies();
  return companies.map((company) => (
    <MenuItem className="gap-2.5 py-1.5 sm:py-1.5" key={company.id} onClick={() => onSelect(company)}>
      <CompanyAvatar company={company} size="sm" />
      <span className="grid min-w-0 flex-1 leading-tight">
        <span className="truncate">{company.name}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
          <span className="truncate">
            {company.city}, {company.state}
          </span>
          <span className="flex shrink-0 items-center gap-0.5">
            {company.modules.map((moduleId) => (
              <ModuleDot className="size-1.5" key={moduleId} moduleId={moduleId} />
            ))}
          </span>
        </span>
      </span>
      {company.status !== "active" && <CompanyStatusBadge className="shrink-0" size="sm" status={company.status} />}
      {currentId !== undefined && (
        <CheckIcon className={cn("shrink-0", company.id !== currentId && "invisible")} />
      )}
      {company.id === currentId && <span className="sr-only">(current)</span>}
    </MenuItem>
  ));
}

export function WorkspaceSwitcher(): ReactElement {
  const company = useCurrentCompany();
  const switchCompany = useSwitchCompany();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { isMobile, state, setOpenMobile } = useSidebar();
  const iconOnly = state === "collapsed" && !isMobile;

  async function choose(next: Company): Promise<void> {
    if (next.id === company.id) return;
    setOpenMobile(false);
    // Leave a record page before its company disappears, so it never renders against the wrong tenant.
    const target = landingPath(pathname);
    if (target !== pathname || search) await navigate(target, { replace: true });
    switchCompany(next.id);
    window.scrollTo({ top: 0 });
    notify.info(`Now viewing ${next.name}`);
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Menu>
          <MenuTrigger
            render={
              <SidebarMenuButton
                className={cn("data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground", NAV_ITEM_LG)}
                size="lg"
                tooltip={company.name}
              />
            }
          >
            <CompanyAvatar company={company} />
            <span className="grid min-w-0 flex-1 text-start leading-tight">
              <span className="truncate font-semibold text-[13px] text-sidebar-accent-foreground tracking-tight">{company.name}</span>
              <span className="truncate text-muted-foreground text-xs">{companyCaption(company)}</span>
            </span>
            <ChevronsUpDownIcon className="ms-auto text-muted-foreground" />
          </MenuTrigger>
          <MenuPopup
            align="start"
            className={cn("w-88 max-w-[calc(100vw-1rem)]", MENU_POPUP)}
            side={iconOnly ? "right" : "bottom"}
            sideOffset={iconOnly ? 8 : 6}
          >
            <MenuGroup>
              <MenuGroupLabel>Companies</MenuGroupLabel>
              <CompanyMenuItems currentId={company.id} onSelect={(next) => void choose(next)} />
            </MenuGroup>
            <MenuSeparator />
            <MenuLinkItem render={<Link to={paths.admin.companies} />}>
              <Building2Icon />
              Manage companies
            </MenuLinkItem>
          </MenuPopup>
        </Menu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

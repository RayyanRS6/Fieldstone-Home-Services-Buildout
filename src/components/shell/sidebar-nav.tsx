import { memo, type ReactElement } from "react";
import { Link, useLocation } from "react-router";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isNavActive, type NavBadge, type NavGroup, type NavItem } from "./nav";
import type { NavCounts } from "./nav-counts";

/**
 * How each count reads. Most are plain tallies; unread messages and unhealthy
 * connections ask for a person, so they get a soft pill (and a dot on the icon
 * while the sidebar is collapsed).
 */
const BADGE_STYLE: Record<NavBadge, { className?: string; attention: boolean }> = {
  inbox: { className: "rounded-full bg-brand-soft px-1.5 font-medium text-brand-text", attention: true },
  newLeads: { className: "rounded-full bg-brand-soft px-1.5 text-brand-text", attention: false },
  todayRemaining: { attention: false },
  companies: { attention: false },
  ghlAttention: {
    className: "rounded-full bg-warning/12 px-1.5 text-warning-foreground dark:bg-warning/20",
    attention: true,
  },
};

/*
 * Vertical rhythm. Phones (the sheet) and touch screens (a tablet's rail or
 * sidebar) get 44px touch rows — the office frame widens the icon rail to fit
 * them. Short laptop screens — a 1366×768 browser is ~650px tall — get a
 * tighter rhythm when there is a mouse, so every destination stays in view
 * without scrolling the sidebar.
 */

/**
 * A one-line destination row. Hover is a lighter wash than the current page,
 * so pointing at a row never looks like having opened it.
 */
export const NAV_ITEM = cn(
  "h-9 gap-3 md:[@media(max-height:940px)]:pointer-fine:h-8 data-[active=true]:bg-card data-[active=true]:shadow-xs data-[active=true]:ring-1 data-[active=true]:ring-border data-[active=true]:[&>svg]:text-brand-text [&>svg]:text-muted-foreground hover:bg-sidebar-accent/60 max-md:h-11 pointer-coarse:h-11 md:[@media(max-height:800px)]:pointer-fine:h-7",
  // The 44px rail button centres its icon and drops the label, which would otherwise peek in beside it.
  "pointer-coarse:group-data-[collapsible=icon]:size-11! pointer-coarse:group-data-[collapsible=icon]:justify-center pointer-coarse:group-data-[collapsible=icon]:[&>span]:hidden",
);

/** A two-line row (title + a quiet second line). */
export const NAV_ITEM_TALL =
  "h-auto min-h-8 py-1.5 hover:bg-sidebar-accent/60 max-md:min-h-11 pointer-coarse:min-h-11 md:[@media(max-height:800px)]:pointer-fine:min-h-7 md:[@media(max-height:800px)]:pointer-fine:py-1";

/** The large header / footer button (company switcher, user menu): a 44px square around its avatar in a touch screen's rail. */
export const NAV_ITEM_LG =
  "pointer-coarse:group-data-[collapsible=icon]:size-11! pointer-coarse:group-data-[collapsible=icon]:p-1.5!";

/** A group of rows. */
export const NAV_GROUP = "py-1 md:[@media(max-height:800px)]:py-0.5";

/**
 * The scrolling middle of a sidebar. coss clips it while collapsed to icons;
 * it scrolls instead, so a short window (a phone in landscape) still reaches
 * every icon.
 */
export const NAV_CONTENT = "group-data-[collapsible=icon]:overflow-visible md:[@media(max-height:800px)]:gap-1";

/**
 * Group labels sit a step quieter than the items they head. Collapsed to icons,
 * coss fades them out and slides them up over the item above — so they must
 * not catch the pointer meant for that item, and their hidden text must not
 * widen the rail's scroll area. In the tight rhythm the slide matches the
 * shorter label, so collapsed groups keep a little air between them.
 */
export const GROUP_LABEL =
  "pointer-events-none h-7 text-muted-foreground/80 group-data-[collapsible=icon]:overflow-hidden md:[@media(max-height:800px)]:h-6 md:[@media(max-height:800px)]:group-data-[collapsible=icon]:-mt-6";

/** Counts sit centred on the row, whatever its height (coss pins them for 32px rows). */
const BADGE_CENTERED = "top-1/2! -translate-y-1/2";

/**
 * Sidebar header: on md+ its button is centred on the top bar's centre line
 * (expanded 48px button, collapsed 32px); on phones the sheet clears the notch.
 */
export const SIDEBAR_HEADER =
  "max-md:pt-[calc(0.5rem+env(safe-area-inset-top,0px))] md:pt-1 md:group-data-[collapsible=icon]:pt-3";

/** Sidebar footer: on phones the sheet clears the home indicator. */
export const SIDEBAR_FOOTER = "max-md:pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]";

/**
 * One destination: icon, title, live count, tooltip while collapsed. Closes the phone sheet on the way out.
 * Memoised: a changed count re-renders its own row, not the whole menu (every row holds a tooltip).
 */
export const NavMenuItem = memo(function NavMenuItem({ item, count }: { item: NavItem; count?: number }): ReactElement {
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();
  const active = isNavActive(item, pathname);
  const Icon = item.icon;
  const shown = count !== undefined && count > 0 ? count : undefined;
  const style = item.badge ? BADGE_STYLE[item.badge] : undefined;
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={NAV_ITEM}
        isActive={active}
        render={
          <Link
            aria-current={active ? "page" : undefined}
            onClick={() => {
              if (isMobile) setOpenMobile(false);
            }}
            to={item.to}
          />
        }
        tooltip={{
          children:
            shown === undefined ? (
              item.title
            ) : (
              <span className="flex items-center gap-1.5">
                {item.title}
                <span className="text-muted-foreground nums">{number(shown)}</span>
              </span>
            ),
        }}
      >
        <Icon />
        <span>{item.title}</span>
      </SidebarMenuButton>
      {shown !== undefined && (
        <SidebarMenuBadge className={cn("nums", BADGE_CENTERED, style?.className)}>{number(shown)}</SidebarMenuBadge>
      )}
      {shown !== undefined && style?.attention && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 right-1 hidden size-1.5 rounded-full bg-brand ring-2 ring-sidebar group-data-[collapsible=icon]:block"
        />
      )}
    </SidebarMenuItem>
  );
});

/** The groups of a surface's navigation map, with live counts. */
export function NavGroups({ groups, counts }: { groups: NavGroup[]; counts: NavCounts }): ReactElement[] {
  return groups.map((group) => (
    <SidebarGroup className={NAV_GROUP} key={group.label ?? group.items[0]?.to}>
      {group.label && <SidebarGroupLabel className={GROUP_LABEL}>{group.label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          {group.items.map((item) => (
            <NavMenuItem count={item.badge ? counts[item.badge] : undefined} item={item} key={item.to} />
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}

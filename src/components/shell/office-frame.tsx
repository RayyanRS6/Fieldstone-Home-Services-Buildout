/**
 * The frame shared by the two office surfaces — the company workspace and the
 * platform admin console — so they cannot drift apart: an inset sidebar on the
 * canvas, a rounded content panel with a sticky top bar, and a tab bar on phones.
 *
 * Scroll model: the document scrolls. The layout sets --shell-top / --shell-bottom
 * so `h-shell` / `min-h-shell` give a full-height page exactly the visible area
 * under the top bar (and above the phone tab bar).
 */
import { type CSSProperties, type ReactElement, type ReactNode, Suspense, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { CommandMenu } from "./command-menu";
import { type Crumb, useCrumbTrail } from "./crumbs";
import { MobileTabBar } from "./mobile-tab-bar";
import type { NavItem } from "./nav";
import { PanelBottomEdge } from "./panel-edges";
import { RouteFallback } from "./route-states";
import { Topbar } from "./topbar";

export interface OfficeFrameProps {
  /** The surface's <Sidebar>. */
  sidebar: ReactNode;
  /** First breadcrumb: the company in the workspace, "Platform" in admin. */
  root: Crumb;
  /** Every destination of the surface, to name the section crumb. */
  sections: NavItem[];
  /** Right side of the top bar, after search. */
  tools: ReactNode;
  /** The four destinations of the phone tab bar ("More" is added). */
  tabs: NavItem[];
  /** Something only the sidebar sheet shows wants attention on phones ("6 unread conversations"). */
  moreAlert?: string;
  /** A slim strip under the top bar (2.5rem tall), when the surface has something to say. */
  banner?: ReactNode;
}

/**
 * Top: the 3.5rem bar (+ the notch on phones; + the 0.5rem inset margin from md) and the banner.
 * Sticky top: where page content sticks — under the bar only, since the banner scrolls away with the page
 * (`sticky top-[calc(var(--shell-sticky-top)+1rem)]`).
 * Bottom: the tab bar — 3.5rem + its 1px hairline + the home indicator — on phones; the inset margin from md.
 */
const SHELL_GEOMETRY =
  "[--shell-top:calc(3.5rem+env(safe-area-inset-top,0px)+var(--shell-banner))] md:[--shell-top:calc(4rem+var(--shell-banner))] [--shell-sticky-top:calc(var(--shell-top)-var(--shell-banner))] [--shell-bottom:calc(3.5rem+1px+env(safe-area-inset-bottom,0px))] md:[--shell-bottom:0.5rem]";

/** A touch screen's icon rail is a little wider, to fit 44px buttons (see NAV_ITEM). */
const TOUCH_RAIL = "pointer-coarse:[&_[data-slot=sidebar]]:[--sidebar-width-icon:3.75rem]";

/**
 * Printing a page (an estimate) prints the page only: no sidebar, top bar, banner or tab bar (each hides
 * itself with `print:hidden`), and the content panel lies flat on the paper. `!` beats the inset variant's
 * higher-specificity margin, radius and shadow.
 */
const PRINT_FRAME = "print:block print:min-h-0 print:bg-transparent! print:[&>[data-slot=sidebar]]:hidden";
const PRINT_PANEL = "print:m-0! print:rounded-none! print:pb-0! print:shadow-none!";

/**
 * Expanded or icons on load: the state the coss provider last wrote to its
 * cookie, else expanded on laptops and up and icons on tablets, where the
 * content needs the room.
 */
function initialSidebarOpen(): boolean {
  const saved = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("sidebar_state="))
    ?.split("=")[1];
  return saved ? saved === "true" : window.matchMedia("(min-width: 1024px)").matches;
}

const CONTENT_ID = "office-content";

/** First stop for keyboard users: straight past the sidebar to the page. */
function SkipToContent(): ReactElement {
  return (
    <a
      className="fixed top-3 left-3 z-50 -translate-y-[calc(100%+2rem)] rounded-lg bg-popover px-3 py-2 font-medium text-popover-foreground text-sm outline-none transition-transform duration-200 ease-(--ease-out-quint) focus-visible:translate-y-0 focus-visible:shadow-lg/5 focus-visible:ring-2 focus-visible:ring-ring print:hidden"
      href={`#${CONTENT_ID}`}
      onClick={(event) => {
        // Move focus without touching the URL (a hash change would be a router navigation).
        event.preventDefault();
        document.getElementById(CONTENT_ID)?.focus();
      }}
    >
      Skip to content
    </a>
  );
}

/**
 * Page content. Keyed by the section (/app/pipeline), so moving between
 * sections plays a light entrance while /app/pipeline → /app/pipeline/:id does not.
 * `backwards` fill leaves no transform behind, so `position: fixed` inside pages still works.
 */
function SectionContent(): ReactElement {
  const { pathname } = useLocation();
  const section = pathname.split("/").slice(0, 3).join("/");
  return (
    <div
      className="flex min-w-0 flex-1 flex-col outline-none motion-safe:animate-[enter_240ms_var(--ease-out-quint)_backwards]"
      data-slot="office-content"
      id={CONTENT_ID}
      key={section}
      tabIndex={-1}
    >
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    </div>
  );
}

export function OfficeFrame({ sidebar, root, sections, tools, tabs, moreAlert, banner }: OfficeFrameProps): ReactElement {
  const trail = useCrumbTrail(root, sections);
  const [initiallyOpen] = useState(initialSidebarOpen);
  return (
    <SidebarProvider
      className={cn(SHELL_GEOMETRY, TOUCH_RAIL, PRINT_FRAME)}
      defaultOpen={initiallyOpen}
      style={{ "--sidebar-width": "16rem", "--shell-banner": banner ? "2.5rem" : "0px" } as CSSProperties}
    >
      <SkipToContent />
      {sidebar}
      {/* The margin eases with the sidebar's width when it collapses, so the panel never jumps. */}
      <SidebarInset
        className={cn(
          "min-w-0 bg-canvas md:shadow-none! max-md:pb-(--shell-bottom) md:transition-[margin] md:duration-200 md:ease-linear",
          PRINT_PANEL,
        )}
        data-scroll-root=""
      >
        <Topbar tools={tools} trail={trail} />
        {banner}
        <SectionContent />
        <PanelBottomEdge />
      </SidebarInset>
      <MobileTabBar items={tabs} moreAlert={moreAlert} />
      <CommandMenu />
    </SidebarProvider>
  );
}

import { SearchIcon } from "lucide-react";
import { type ReactElement, type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { CommandMenuTrigger } from "./command-menu";
import { useCommandMenu } from "./command-menu-store";
import { type Crumb, Crumbs, CrumbTitle } from "./crumbs";
import { PanelTopEdge } from "./panel-edges";

/**
 * Whether the document has scrolled, kept by the scroll listener. Reading
 * `window.scrollY` forces a synchronous layout, so it happens in the listener
 * (and once on subscribe) — never while React renders.
 */
let scrolled = false;
const scrollListeners = new Set<() => void>();

function readScroll(): void {
  const next = window.scrollY > 0;
  if (next === scrolled) return;
  scrolled = next;
  for (const listener of scrollListeners) listener();
}

function subscribeToScroll(onChange: () => void): () => void {
  if (scrollListeners.size === 0) {
    window.addEventListener("scroll", readScroll, { passive: true });
    readScroll();
  }
  scrollListeners.add(onChange);
  return () => {
    scrollListeners.delete(onChange);
    if (scrollListeners.size === 0) window.removeEventListener("scroll", readScroll);
  };
}

/**
 * Marks the bar `data-scrolled` while the document is scrolled — on the element itself, so the hairline
 * coming and going re-renders nothing (a render of the whole bar, in the frame that scrolled — a drop that
 * scrolls its card into view, the first scroll of every page).
 */
function useScrolledMark(): RefObject<HTMLElement | null> {
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const mark = (): void => {
      bar.current?.toggleAttribute("data-scrolled", scrolled);
    };
    const unsubscribe = subscribeToScroll(mark);
    mark();
    return unsubscribe;
  }, []);
  return bar;
}

/**
 * Phones show toasts at the top, right over this bar. While one is up the bar's
 * contents step back, so nothing peeks out around the toast (the toast viewport
 * marks `body[data-toasts]` with its position).
 */
const QUIET_UNDER_TOAST = "*:transition-opacity *:duration-200 max-md:in-[[data-toasts^=top]]:*:opacity-0";

const IS_APPLE = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);

/** A shortcut as this keyboard spells it: "⌘B" on Apple devices, "Ctrl B" elsewhere. */
function shortcut(key: string): string {
  return IS_APPLE ? `⌘${key}` : `Ctrl ${key}`;
}

function TipWithShortcut({ label, keys }: { label: string; keys: string }): ReactElement {
  return (
    <span className="flex items-center gap-2">
      {label}
      <Kbd className="h-4.5 min-w-4.5 text-[0.6875rem]">{keys}</Kbd>
    </span>
  );
}

/**
 * Search opens the command menu. The bar's width, not the window's, decides how
 * much room it gets (an open sidebar on a tablet leaves little): a field that
 * grows with the bar, or just an icon when the bar is narrow. Phones get the
 * trigger's own icon button.
 */
function TopbarSearch(): ReactElement {
  const setOpen = useCommandMenu((state) => state.setOpen);
  return (
    <>
      <CommandMenuTrigger className="md:w-40 md:@max-2xl/topbar:hidden lg:w-40 @4xl/topbar:w-60" />
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-keyshortcuts={IS_APPLE ? "Meta+K" : "Control+K"}
              aria-label="Search"
              className="hidden md:@max-2xl/topbar:inline-flex"
              onClick={() => setOpen(true)}
              size="icon"
              variant="ghost"
            />
          }
        >
          <SearchIcon />
        </TooltipTrigger>
        <TooltipPopup side="bottom">
          <TipWithShortcut keys={shortcut("K")} label="Search" />
        </TooltipPopup>
      </Tooltip>
    </>
  );
}

/**
 * The quiet bar on top of every office page: sidebar toggle, breadcrumbs (the
 * page title on phones), search and the surface's tools on the right. Sticky
 * and translucent; its hairline appears once the page scrolls under it.
 */
export function Topbar({ trail, tools }: { trail: Crumb[]; tools: ReactNode }): ReactElement {
  const bar = useScrolledMark();
  return (
    <header
      className={cn(
        "@container/topbar sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top,0px))] shrink-0 items-center gap-2 border-border border-b bg-canvas/90 ps-2.5 pe-3 pt-safe backdrop-blur-md transition-[border-color] duration-200 data-scrolled:border-border md:top-2 md:h-14 md:rounded-t-xl md:ps-3 md:pe-4 md:pt-0 print:hidden",
        QUIET_UNDER_TOAST,
      )}
      ref={bar}
    >
      <PanelTopEdge />
      <Tooltip>
        <TooltipTrigger render={<SidebarTrigger aria-label="Toggle sidebar" />} />
        <TooltipPopup align="start" side="bottom">
          <TipWithShortcut keys={shortcut("B")} label="Toggle sidebar" />
        </TooltipPopup>
      </Tooltip>
      <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border max-md:hidden" />
      <Crumbs className="ms-1 max-md:hidden" trail={trail} />
      <CrumbTitle className="md:hidden" trail={trail} />
      <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <TopbarSearch />
        {tools}
      </div>
    </header>
  );
}

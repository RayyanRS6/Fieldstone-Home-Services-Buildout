import type { LucideIcon } from "lucide-react";
import { EllipsisIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useSidebar } from "@/components/ui/sidebar";
import { isNavActive, type NavItem } from "./nav";

const TAB =
  "group/tab relative flex h-full w-full cursor-pointer select-none flex-col items-center justify-center gap-0.5 rounded-xl font-medium text-[0.6875rem] text-muted-foreground outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[active=true]:text-foreground";

/**
 * Icon on a pill that fills in when the tab is active; the label sits under it.
 * An `alert` puts a dot on the icon and is read out after the label.
 */
function TabFace({ icon: Icon, label, alert }: { icon: LucideIcon; label: string; alert?: string }): ReactNode {
  return (
    <>
      <span className="relative flex h-7 w-12 items-center justify-center rounded-full transition-[background-color,scale] duration-200 ease-(--ease-out-quint) group-active/tab:scale-92 group-data-[active=true]/tab:bg-brand-soft group-data-[active=true]/tab:text-brand-text">
        <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
        {alert && (
          <span aria-hidden="true" className="absolute top-0.5 right-2.5 size-2 rounded-full bg-brand ring-2 ring-background" />
        )}
      </span>
      <span className="leading-none">{label}</span>
      {alert && <span className="sr-only">, {alert}</span>}
    </>
  );
}

export interface MobileTabBarProps {
  /** The four destinations; "More" is added. */
  items: NavItem[];
  /** Something inside the sheet wants attention ("6 unread conversations"): a dot on "More". */
  moreAlert?: string;
}

/**
 * Phone tab bar (< md): four destinations plus "More", which opens the
 * sidebar sheet. "More" reads as active while you are on a page that lives
 * only in the sheet.
 */
export function MobileTabBar({ items, moreAlert }: MobileTabBarProps): ReactElement {
  const { pathname } = useLocation();
  const { openMobile, setOpenMobile } = useSidebar();
  const inTabs = items.some((item) => isNavActive(item, pathname));
  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/85 pb-safe backdrop-blur-lg md:hidden print:hidden"
    >
      <ul className="mx-auto grid h-14 max-w-lg grid-cols-5 px-1">
        {items.map((item) => {
          const active = isNavActive(item, pathname);
          return (
            <li key={item.to}>
              <Link aria-current={active ? "page" : undefined} className={TAB} data-active={active} to={item.to}>
                <TabFace icon={item.icon} label={item.title} />
              </Link>
            </li>
          );
        })}
        <li>
          <button
            aria-expanded={openMobile}
            aria-haspopup="dialog"
            className={TAB}
            data-active={openMobile || !inTabs}
            onClick={() => setOpenMobile(true)}
            type="button"
          >
            <TabFace alert={moreAlert} icon={EllipsisIcon} label="More" />
          </button>
        </li>
      </ul>
    </nav>
  );
}

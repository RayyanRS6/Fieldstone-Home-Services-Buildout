/**
 * The technician app (/field/*), an installable PWA.
 *
 * - Phones (< md, or a touch screen too short for the frame — a phone held
 *   sideways): the app fills the viewport — screen + bottom tab bar, each
 *   screen scrolling inside itself.
 * - md and up: the same app inside a phone frame on a dotted stage; on lg+ the
 *   phone is flanked by the guide and the live office feed.
 */
import { CalendarDaysIcon, HouseIcon, type LucideIcon, UsersRoundIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { type CSSProperties, type ReactElement, type ReactNode, useState } from "react";
import { Link, matchPath, NavigationType, Outlet, useLocation, useNavigationType } from "react-router";
import { paths } from "@/app/paths";
import { PersonAvatar } from "@/components/shared/person";
import { PhoneFrame } from "@/components/shared/phone-frame";
import { useMediaQuery } from "@/hooks/use-media-query";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useFieldMember } from "@/store";
import type { TeamMember } from "@/types";
import { FieldDemoStrip, FieldGuidePanel, FieldLivePanel, useOpenStopsToday } from "./field-demo-panel";
import { FIELD_COLUMN, FieldChromeProvider } from "./field-screen";
import { useFieldFullScreen } from "./field-viewport";
import { InstallBanner } from "./install-banner";
import { isNavActive } from "./nav";

/* ── tab bar ───────────────────────────────────────────────────────────── */

interface FieldTab {
  title: string;
  to: string;
  /** Omitted for Profile, which shows the technician's avatar. */
  icon?: LucideIcon;
  end?: boolean;
}

const TABS: FieldTab[] = [
  { title: "Today", to: paths.field.root, icon: HouseIcon, end: true },
  { title: "Schedule", to: paths.field.schedule, icon: CalendarDaysIcon },
  { title: "Leads", to: paths.field.leads, icon: UsersRoundIcon },
  { title: "Profile", to: paths.field.profile },
];

/** Screens that bring their own back button and action bar: no tab bar under them. */
const DETAIL_ROUTES = [
  paths.field.appointment(":appointmentId"),
  paths.field.job(":jobId"),
  paths.field.lead(":leadId"),
];

const isDetailRoute = (pathname: string): boolean => DETAIL_ROUTES.some((path) => matchPath(path, pathname));

interface TabIconProps {
  tab: FieldTab;
  active: boolean;
  count: number;
  member: TeamMember;
}

/** Decorative: the tab's name (and count) is read from its label. */
function TabIcon({ tab, active, count, member }: TabIconProps): ReactElement {
  if (!tab.icon) {
    return (
      <span aria-hidden="true" className="flex">
        <PersonAvatar
          className={cn(
            "ring-2 ring-offset-1 ring-offset-background transition-[box-shadow] duration-200",
            active ? "ring-brand" : "ring-transparent",
          )}
          hue={member.hue}
          initials={member.initials}
          name={member.name}
          size="sm"
        />
      </span>
    );
  }
  const Icon = tab.icon;
  return (
    <span aria-hidden="true" className="relative">
      <Icon
        className={cn("size-6 transition-colors duration-200", active ? "text-brand" : "text-muted-foreground")}
        strokeWidth={active ? 2.25 : 1.75}
      />
      {count > 0 && (
        <span className="nums absolute -top-1.5 -right-2.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand px-1 font-semibold text-[10px] text-brand-foreground leading-none ring-2 ring-background">
          {count}
        </span>
      )}
    </span>
  );
}

function FieldTabBar(): ReactElement {
  const { pathname } = useLocation();
  const member = useFieldMember();
  const stopsLeft = useOpenStopsToday(member.id).length;

  return (
    <nav aria-label="Technician app" className="relative z-30 shrink-0 border-t bg-background/92 pb-safe backdrop-blur-xl">
      <ul className={cn(FIELD_COLUMN, "grid h-14 grid-cols-4")}>
        {TABS.map((tab) => {
          const active = isNavActive(tab, pathname);
          const count = tab.to === paths.field.root ? stopsLeft : 0;
          return (
            <li className="flex" key={tab.to}>
              <Link
                aria-current={active ? "page" : undefined}
                className="group flex flex-1 select-none flex-col items-center justify-center gap-1 outline-none [-webkit-tap-highlight-color:transparent] focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                to={tab.to}
              >
                <span className="flex h-6 items-center transition-transform duration-150 ease-(--ease-out-quint) group-active:scale-88">
                  <TabIcon active={active} count={count} member={member} tab={tab} />
                </span>
                <span
                  className={cn(
                    "text-[11px] leading-none transition-colors duration-200",
                    active ? "font-semibold text-foreground" : "font-medium text-muted-foreground",
                  )}
                >
                  {tab.title}
                  {count > 0 && <span className="sr-only">, {plural(count, "stop")} left</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ── the app ───────────────────────────────────────────────────────────── */

/**
 * -1 back, 0 sideways (between tabs), 1 forward. Opening a detail screen goes
 * forward and leaving it goes back; between two details, history decides.
 */
function directionOf(from: string, to: string, navigationType: NavigationType): number {
  const level = (pathname: string): number => (isDetailRoute(pathname) ? 1 : 0);
  const delta = level(to) - level(from);
  if (delta !== 0) return delta;
  if (level(to) === 0) return 0;
  return navigationType === NavigationType.Pop ? -1 : 1;
}

/**
 * Screen + tab bar. Fills its container (the phone viewport or the frame's
 * screen); screens slide in when going deeper, back when returning, and fade
 * between tabs.
 */
function FieldApp({ showInstall }: { showInstall: boolean }): ReactElement {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const reduceMotion = useReducedMotion();
  const tabBar = !isDetailRoute(pathname);

  // Direction of the last navigation, derived while rendering (React's "previous value" pattern).
  const [nav, setNav] = useState({ pathname, direction: 0 });
  if (nav.pathname !== pathname) {
    setNav({ pathname, direction: directionOf(nav.pathname, pathname, navigationType) });
  }

  return (
    <FieldChromeProvider tabBar={tabBar}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background text-foreground">
        <main className="relative min-h-0 flex-1">
          <motion.div
            animate={{ opacity: 1, x: 0 }}
            className="absolute inset-0"
            initial={reduceMotion ? false : { opacity: 0, x: nav.direction * 28 }}
            key={pathname}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
        {tabBar && showInstall && (
          <InstallBanner className="mx-auto mb-2 w-[calc(100%-1.5rem)] max-w-[34.5rem] shrink-0" />
        )}
        {tabBar && <FieldTabBar />}
      </div>
    </FieldChromeProvider>
  );
}

/* ── desktop stage ─────────────────────────────────────────────────────── */

/** The phone's column tracks the frame's own scale (410 × 864 device, `--phone-offset` of chrome). */
const PHONE_COLUMN = "min(410px, calc((100dvh - var(--phone-offset, 8rem)) * 410 / 864))";

/** Side panels never push the stage past one screen; the padding keeps focus rings clear of the clip. */
const PANEL_SCROLL = "no-scrollbar -m-1 max-h-[calc(100%+0.5rem)] overflow-y-auto p-1";

function FieldStage({ children }: { children: ReactNode }): ReactElement {
  const wide = useMediaQuery("lg");

  return (
    <div className="relative isolate min-h-svh overflow-x-hidden bg-canvas text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-dots [mask-image:radial-gradient(ellipse_70%_80%_at_50%_45%,black,transparent)]"
      />
      {wide ? (
        // Exactly one screen tall, so the phone always sits whole in the window; the panels scroll inside if they must.
        <div
          className="mx-auto grid h-svh max-w-[90rem] grid-rows-[minmax(0,1fr)] items-center-safe gap-x-8 px-6 py-8 xl:gap-x-16 xl:px-10"
          style={
            {
              "--phone-offset": "6rem",
              gridTemplateColumns: `minmax(0,1fr) ${PHONE_COLUMN} minmax(0,1fr)`,
            } as CSSProperties
          }
        >
          <FieldGuidePanel className={cn(PANEL_SCROLL, "justify-self-end")} />
          <PhoneFrame>{children}</PhoneFrame>
          <FieldLivePanel className={cn(PANEL_SCROLL, "justify-self-start")} />
        </div>
      ) : (
        <div
          className="flex min-h-svh flex-col items-center justify-center-safe gap-5 px-6 py-6"
          style={{ "--phone-offset": "8.5rem" } as CSSProperties}
        >
          <FieldDemoStrip />
          <PhoneFrame>{children}</PhoneFrame>
        </div>
      )}
    </div>
  );
}

export default function FieldLayout(): ReactElement {
  const phone = useFieldFullScreen();
  const touch = useMediaQuery({ pointer: "coarse" });

  if (phone) {
    return (
      // Held sideways, a notched phone puts its notch at the side: the app keeps clear of it.
      <div className="h-dvh overflow-hidden bg-background pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)]">
        <FieldApp showInstall={touch} />
      </div>
    );
  }

  return (
    <FieldStage>
      <FieldApp showInstall={false} />
    </FieldStage>
  );
}

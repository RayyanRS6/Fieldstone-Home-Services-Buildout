import { motion } from "motion/react";
import { type ReactElement, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";
import { paths, type SettingsTab } from "@/app/paths";
import { cn } from "@/lib/utils";
import { centreInStrip } from "./shared/centre-in-strip";
import { preloadTab } from "./tab-content";
import { SETTINGS_GROUPS, SETTINGS_TABS } from "./tabs";

const SLIDE = { duration: 0.22, ease: [0.22, 1, 0.36, 1] } as const;

interface SettingsNavProps {
  active: SettingsTab;
  className?: string;
}

/**
 * Wide screens (xl+): grouped vertical navigation with a one-line hint under each item. It sticks under the
 * top bar only: a status banner (--shell-banner) scrolls away with the page, so it is not part of the offset.
 */
export function SettingsNav({ active, className }: SettingsNavProps): ReactElement {
  return (
    <nav
      aria-label="Settings"
      className={cn(
        "sticky top-[calc(var(--shell-top,0px)-var(--shell-banner,0px)+1.5rem)] w-60 shrink-0 flex-col gap-6 self-start 2xl:w-64",
        className,
      )}
    >
      {SETTINGS_GROUPS.map((group) => (
        <div className="flex flex-col gap-1" key={group.label}>
          <h2 className="px-3 pb-1 font-medium text-muted-foreground text-xs">{group.label}</h2>
          <ul className="flex flex-col gap-0.5">
            {group.tabs.map((tab) => {
              const current = tab.id === active;
              const Icon = tab.icon;
              return (
                <li key={tab.id}>
                  <Link
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "group relative flex items-start gap-3 rounded-lg px-3 py-2 outline-none transition-colors duration-150 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring",
                      !current && "hover:bg-accent/56",
                    )}
                    onFocus={() => preloadTab(tab.id)}
                    onPointerEnter={() => preloadTab(tab.id)}
                    to={paths.app.settingsTab(tab.id)}
                  >
                    {current && (
                      <motion.span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-accent"
                        layoutId="settings-nav-active"
                        transition={SLIDE}
                      />
                    )}
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "relative mt-0.5 size-4 shrink-0 transition-colors",
                        current ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
                      )}
                    />
                    <span className="relative flex min-w-0 flex-col">
                      <span className="font-medium text-sm leading-5">{tab.label}</span>
                      <span className="truncate text-muted-foreground text-xs leading-4">{tab.hint}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Phones, tablets and small laptops (below xl): one row of tabs that scrolls sideways, the open tab kept in view. */
export function SettingsTabRow({ active, className }: SettingsNavProps): ReactElement {
  const listRef = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    let cancelled = false;
    // Centre the open tab, scrolling the row only (never the page).
    const centre = (): void => {
      const list = listRef.current;
      const item = list?.querySelector<HTMLElement>("[aria-current=page]");
      if (list && item) centreInStrip(list, item);
    };
    centre();
    // On a cold load the row is measured before Inter swaps in, and the wider labels would leave the tab short of centre.
    void document.fonts.ready.then(() => {
      if (!cancelled) centre();
    });
    return () => {
      cancelled = true;
    };
  }, [active]);

  return (
    <nav aria-label="Settings" className={cn("-mx-4 border-b sm:-mx-6", className)}>
      <ul className="no-scrollbar mask-fade-x flex overflow-x-auto px-2 sm:px-4" ref={listRef}>
        {SETTINGS_TABS.map((tab) => {
          const current = tab.id === active;
          const Icon = tab.icon;
          return (
            <li className="shrink-0" key={tab.id}>
              <Link
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative flex h-11 items-center gap-2 rounded-md px-2.5 font-medium text-sm outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  current ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
                onFocus={() => preloadTab(tab.id)}
                to={paths.app.settingsTab(tab.id)}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {tab.short}
                {current && (
                  <motion.span
                    aria-hidden="true"
                    className="absolute inset-x-2.5 -bottom-px h-0.5 rounded-full bg-foreground"
                    layoutId="settings-tab-underline"
                    transition={SLIDE}
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

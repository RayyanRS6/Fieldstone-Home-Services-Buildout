/**
 * Breadcrumbs of the office top bar: surface root › section › page.
 *
 * The section comes from the navigation map, the page from the deepest matched
 * route's `handle.title`. A detail page names its own crumb while it is
 * mounted with `useCrumb()` — e.g. "JOB-2040" instead of "Job".
 */
import { Fragment, type ReactElement, useLayoutEffect } from "react";
import { Link, type UIMatch, useLocation, useMatches } from "react-router";
import { create } from "zustand";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { cn } from "@/lib/utils";
import { isNavActive, type NavItem } from "./nav";

export interface Crumb {
  label: string;
  /** Set on every crumb that can be clicked. */
  to?: string;
}

/** The label a mounted page gave its crumb, and the path it was given on. */
const useCrumbStore = create<{ path?: string; label?: string }>()(() => ({}));

/**
 * Names the last breadcrumb while the calling page is mounted.
 *
 * @example
 * const job = lookups.job(jobId);
 * useCrumb(job?.number);           // Summit Home Services › Jobs › JOB-2040
 */
export function useCrumb(label: string | undefined): void {
  const { pathname } = useLocation();
  // Before paint, so the route's generic title never flashes first.
  useLayoutEffect(() => {
    if (!label) return;
    useCrumbStore.setState({ path: pathname, label });
    return () => {
      const current = useCrumbStore.getState();
      if (current.path === pathname && current.label === label) useCrumbStore.setState({ path: undefined, label: undefined });
    };
  }, [label, pathname]);
}

function titleOf(handle: unknown): string | undefined {
  if (typeof handle !== "object" || handle === null || !("title" in handle)) return undefined;
  return typeof handle.title === "string" ? handle.title : undefined;
}

/** The deepest matched route's `handle.title` (see RouteHandle in src/app/router.tsx). */
function routeTitle(matches: UIMatch[]): string | undefined {
  for (let i = matches.length - 1; i >= 0; i--) {
    const title = titleOf(matches[i].handle);
    if (title) return title;
  }
  return undefined;
}

function samePath(to: string, pathname: string): boolean {
  return to.split("?")[0].replace(/\/$/, "") === pathname.replace(/\/$/, "");
}

/** Root › section › page for the current URL. The last crumb is the page you are on. */
export function useCrumbTrail(root: Crumb, sections: NavItem[]): Crumb[] {
  const { pathname } = useLocation();
  const title = routeTitle(useMatches());
  const named = useCrumbStore((s) => (s.path === pathname ? s.label : undefined));

  const section = sections
    .filter((item) => isNavActive(item, pathname))
    .reduce<NavItem | undefined>((best, item) => (!best || item.to.length > best.to.length ? item : best), undefined);

  if (!section) return [root, { label: named ?? title ?? "Page not found" }];
  if (section.end) return [root, { label: named ?? title ?? section.title }];

  const atRoot = samePath(section.to, pathname);
  const detail = named ?? (atRoot || title === section.title ? undefined : title);
  if (detail) return [root, { label: section.title, to: section.to }, { label: detail }];
  // A section page, or a detail view that has no name of its own (a lead sheet over the pipeline).
  return [root, { label: atRoot ? (title ?? section.title) : section.title, to: atRoot ? undefined : section.to }];
}

/*
 * The trail sizes itself to the room it has (it is a container): below 25rem
 * the surface root steps aside (an open sidebar names it anyway), below 14rem
 * the section does too. The page you are on always stays; while ancestors
 * share the room it keeps its whole name up to 60% of it, and they truncate.
 */
const HIDE_ROOT = "@max-[25rem]/crumbs:hidden";
const HIDE_SECTION = "@max-[14rem]/crumbs:hidden";
const PAGE_UNDER_ROOT = "shrink-0 max-w-full @min-[25rem]/crumbs:max-w-[60%]";
const PAGE_UNDER_SECTION = "shrink-0 max-w-full @min-[14rem]/crumbs:max-w-[60%]";

/** When an ancestor crumb (and the separator after it) steps aside. */
function hiddenBelow(index: number): string {
  return index === 0 ? HIDE_ROOT : HIDE_SECTION;
}

/** How a crumb sizes: ancestors give way first (the root fastest), the page keeps its name longest. */
function crumbSizing(index: number, lastIndex: number): string {
  if (index < lastIndex) return cn(index === 0 ? "shrink-[4]" : "shrink", hiddenBelow(index));
  return lastIndex > 1 ? PAGE_UNDER_SECTION : PAGE_UNDER_ROOT;
}

/** Desktop trail: every crumb but the last links back up. */
export function Crumbs({ trail, className }: { trail: Crumb[]; className?: string }): ReactElement {
  const lastIndex = trail.length - 1;
  return (
    <Breadcrumb className={cn("@container/crumbs min-w-0 flex-1", className)}>
      <BreadcrumbList className="flex-nowrap gap-1.5 sm:gap-1.5">
        {trail.map((crumb, index) => {
          const last = index === lastIndex;
          return (
            <Fragment key={`${index}-${crumb.label}`}>
              {index > 0 && (
                <BreadcrumbSeparator className={cn("opacity-56 [&>svg]:size-3.5", hiddenBelow(index - 1))} />
              )}
              <BreadcrumbItem className={cn("min-w-0", crumbSizing(index, lastIndex))}>
                {crumb.to ? (
                  <BreadcrumbLink
                    className={cn("truncate rounded-sm", last && "font-medium text-foreground")}
                    render={<Link to={crumb.to} />}
                  >
                    {crumb.label}
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage className="truncate font-medium">{crumb.label}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/**
 * Phone title: the page you are on, with the crumb above it as a quiet eyebrow —
 * the company on a section page, the section on a record ("Jobs" over "JOB-2040").
 */
export function CrumbTitle({ trail, className }: { trail: Crumb[]; className?: string }): ReactElement {
  const page = trail[trail.length - 1];
  const parent = trail.length > 1 ? trail[trail.length - 2] : undefined;
  return (
    <div className={cn("flex min-w-0 flex-col leading-tight", className)}>
      {parent && <span className="truncate text-muted-foreground text-xs">{parent.label}</span>}
      <span className="truncate font-semibold text-[0.9375rem] tracking-tight">{page.label}</span>
    </div>
  );
}

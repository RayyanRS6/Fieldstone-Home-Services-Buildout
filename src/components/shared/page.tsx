import { ArrowLeftIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

export type PageWidth = "default" | "narrow" | "wide" | "full";

const PAGE_WIDTH: Record<PageWidth, string> = {
  default: "max-w-[90rem]",
  narrow: "max-w-[56rem]",
  wide: "max-w-[110rem]",
  full: "max-w-none",
};

/**
 * Direct children rise in with a light stagger (the `enter` keyframes behind
 * `animate-enter`). Fill mode is `backwards`, not `both`: a section that kept
 * a `translate` after the animation would become the containing block for
 * fixed-position descendants such as drag overlays.
 */
const PAGE_ENTRANCE =
  "*:animate-[enter_0.5s_var(--ease-out-quint)_backwards] *:nth-2:[animation-delay:45ms] *:nth-3:[animation-delay:90ms] *:nth-4:[animation-delay:135ms] *:nth-5:[animation-delay:180ms] *:nth-[n+6]:[animation-delay:225ms] motion-reduce:*:animate-none";

export interface PageProps {
  children: ReactNode;
  className?: string;
  /** default ≈ 1440px · narrow ≈ 900px (forms, settings) · wide ≈ 1760px (boards, calendars) · full = no cap */
  width?: PageWidth;
}

/**
 * The page container inside the app shell: responsive gutters, a centred max
 * width and `gap-6` between sections.
 *
 * @example
 * <Page>
 *   <PageHeader title="Jobs" description="Everything on the board this week." actions={<Button>New job</Button>} />
 *   <StatStrip items={stats} />
 *   <SectionCard title="Open jobs" flush>…</SectionCard>
 * </Page>
 */
export function Page({ children, className, width = "default" }: PageProps): ReactElement {
  return (
    <div
      className={cn(
        "mx-auto flex w-full min-w-0 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-6 lg:px-8",
        PAGE_WIDTH[width],
        PAGE_ENTRANCE,
        className,
      )}
      data-slot="page"
    >
      {children}
    </div>
  );
}

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Small line above the title: a section name, a record number… */
  eyebrow?: ReactNode;
  /** Buttons, right-aligned on desktop and wrapping under the title on phones. One primary action at most. */
  actions?: ReactNode;
  /** Link back to the parent list, shown above the title. Build `to` with `paths`. */
  backTo?: { label: string; to: string };
  /** Rendered under the header row: tabs, filter chips, a toolbar. */
  children?: ReactNode;
  className?: string;
}

/**
 * Title block for a page.
 *
 * @example
 * <PageHeader
 *   backTo={{ label: "Jobs", to: paths.app.jobs }}
 *   eyebrow={job.number}
 *   title={job.title}
 *   description={shortAddress(job.address)}
 *   actions={<><Button variant="outline">Message</Button><Button>Complete job</Button></>}
 * />
 */
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  backTo,
  children,
  className,
}: PageHeaderProps): ReactElement {
  return (
    <header className={cn("flex min-w-0 flex-col gap-4", className)} data-slot="page-header">
      <div className="flex min-w-0 flex-col">
        {backTo && (
          <Link
            className="group relative -ms-0.5 mb-2 inline-flex w-fit items-center gap-1 rounded-sm text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2"
            to={backTo.to}
          >
            <ArrowLeftIcon
              aria-hidden="true"
              className="size-4 transition-transform duration-200 ease-(--ease-out-quint) group-hover:-translate-x-0.5"
            />
            {backTo.label}
          </Link>
        )}
        {eyebrow && <div className="mb-1 font-medium text-muted-foreground text-xs">{eyebrow}</div>}
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <div className="min-w-0 flex-1">
            <h1 className="font-semibold text-xl tracking-tight sm:text-2xl">{title}</h1>
            {description && (
              <p className="mt-1 max-w-[72ch] text-pretty text-muted-foreground text-sm">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end" data-slot="page-header-actions">
              {actions}
            </div>
          )}
        </div>
      </div>
      {children}
    </header>
  );
}

export interface PageSectionProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Right side of the heading row: a link or small button. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * An un-carded section with a small heading row — for grids of cards, toolbars
 * plus tables, or anything that should not sit inside a panel.
 *
 * @example
 * <PageSection title="Today" description="6 visits across 3 crews" action={<Button size="sm" variant="ghost">Open schedule</Button>}>
 *   <div className="grid gap-4 md:grid-cols-3">…</div>
 * </PageSection>
 */
export function PageSection({ title, description, action, children, className }: PageSectionProps): ReactElement {
  const hasHeading = Boolean(title || description || action);
  return (
    <section className={cn("flex min-w-0 flex-col gap-3", className)} data-slot="page-section">
      {hasHeading && (
        <div className="flex min-w-0 items-end justify-between gap-4">
          <div className="min-w-0 flex-1">
            {title && <h2 className="font-semibold text-sm leading-5">{title}</h2>}
            {description && <p className="text-[13px] text-muted-foreground leading-5">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

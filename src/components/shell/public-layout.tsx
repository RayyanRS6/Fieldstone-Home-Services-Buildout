/**
 * Chrome of the customer estimator (/estimate/:companySlug). A homeowner
 * arrives from the company's website or an ad, so this reads as the
 * COMPANY's page: its name, colour and phone number — never ours, apart from
 * a quiet "Powered by" line and the prototype pill.
 *
 * The wrapper sets `--tenant` (and re-points `--brand` at it), so
 * `bg-tenant` / `text-tenant` / `border-tenant` / `ring-tenant` — and any
 * `*-brand` utility inside — carry the company's colour, never our orange.
 */
import {
  ArrowLeftIcon,
  CheckIcon,
  FlaskConicalIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  SearchXIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { type CSSProperties, type ReactElement, useState } from "react";
import { Link, Outlet, useOutletContext, useParams } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";
import { useCompanies, useCompanyBySlug } from "@/store";
import type { Company } from "@/types";

export interface PublicOutletContext {
  company: Company;
}

/**
 * The company whose estimator is open. Only valid under the public layout.
 *
 * @example
 * const company = usePublicCompany();
 * const calculators = useCatalogFor(company.id)?.calculators.filter((c) => c.published) ?? [];
 */
// oxlint-disable-next-line react/only-export-components -- the hook reads this layout's outlet context
export function usePublicCompany(): Company {
  return useOutletContext<PublicOutletContext>().company;
}

const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, "")}`;

/* ── header ────────────────────────────────────────────────────────────── */

function PublicHeader({ company }: { company: Company }): ReactElement {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/80 pt-safe backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          className="-m-1 flex min-w-0 items-center gap-3 rounded-lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-tenant"
          to={paths.estimate(company.slug)}
        >
          <CompanyAvatar company={company} size="lg" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold text-[15px] leading-5 tracking-tight">{company.name}</span>
            <span className="hidden truncate text-muted-foreground text-xs leading-4 sm:block">{company.tagline}</span>
          </span>
        </Link>

        <div className="ms-auto flex shrink-0 items-center gap-5">
          <span className="hidden items-center gap-1.5 text-muted-foreground text-sm md:inline-flex">
            <ShieldCheckIcon aria-hidden="true" className="size-4 text-tenant" />
            Licensed &amp; insured
          </span>
          {/* A company set up in the console may have no phone yet: then there is nothing to call. */}
          {company.phone.trim() && (
            <Button
              aria-label={`Call ${company.name} at ${company.phone}`}
              className="focus-visible:ring-tenant"
              render={<a href={telHref(company.phone)} />}
              variant="outline"
            >
              <PhoneIcon aria-hidden="true" className="text-tenant" />
              <span className="nums hidden sm:inline">{company.phone}</span>
              <span className="sm:hidden">Call</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

/* ── prototype pill ────────────────────────────────────────────────────── */

/**
 * Prototype-only controls (switch company, back to the launcher), collapsed
 * into a small pill. Fixed bottom-left where the page's side margin is wide
 * enough to hold it (84rem and up); narrower, it sits in the footer, so it
 * never covers the company's content or the estimator's own bottom bar.
 */
function PrototypePill({ company, className }: { company: Company; className?: string }): ReactElement {
  const companies = useCompanies();
  const [open, setOpen] = useState(false);
  const close = (): void => setOpen(false);

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        className={cn(
          // A quiet 32px pill with an invisible 44px hit area on touch screens.
          "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-dashed bg-background/90 px-3 font-medium text-muted-foreground text-xs shadow-xs/5 outline-none backdrop-blur transition-colors pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:text-foreground",
          className,
        )}
      >
        <FlaskConicalIcon aria-hidden="true" className="size-3.5" />
        Prototype
      </PopoverTrigger>
      <PopoverPopup align="start" className="w-72" side="top" sideOffset={8}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <p className="font-semibold text-sm">Prototype controls</p>
            <p className="text-muted-foreground text-xs">Not part of the company's page.</p>
          </div>
          <nav aria-label="Switch company" className="-mx-2 flex flex-col">
            <p className="px-2 pb-1 font-medium text-muted-foreground text-xs">Switch company</p>
            {companies.map((c) => (
              <Link
                aria-current={c.id === company.id ? "page" : undefined}
                className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent focus-visible:bg-accent pointer-coarse:min-h-11"
                key={c.id}
                onClick={close}
                to={paths.estimate(c.slug)}
              >
                <CompanyAvatar company={c} size="sm" />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {c.id === company.id && <CheckIcon aria-hidden="true" className="size-4 shrink-0" />}
              </Link>
            ))}
          </nav>
          <Button className="w-full" onClick={close} render={<Link to={paths.home} />} size="sm" variant="outline">
            <ArrowLeftIcon aria-hidden="true" />
            Back to launcher
          </Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

/* ── footer ────────────────────────────────────────────────────────────── */

function PublicFooter({ company }: { company: Company }): ReactElement {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pt-8 pb-[max(--spacing(8),env(safe-area-inset-bottom))] text-sm sm:px-6 md:flex-row md:items-end md:justify-between lg:px-8 lg:pb-16">
        <div className="flex max-w-xl flex-col gap-2.5">
          <p className="font-medium">{company.name}</p>
          {/* On touch screens every entry is a 44px row, so the phone and email links are easy to tap. */}
          <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-muted-foreground pointer-coarse:gap-y-0 [&_svg]:size-3.5 [&_svg]:shrink-0 pointer-coarse:*:min-h-11">
            <li className="inline-flex items-center gap-1.5">
              <MapPinIcon aria-hidden="true" />
              {company.city}, {company.state}
            </li>
            {company.phone.trim() && (
              <li className="flex">
                <a
                  className="inline-flex items-center gap-1.5 underline-offset-4 transition-colors hover:text-foreground hover:underline"
                  href={telHref(company.phone)}
                >
                  <PhoneIcon aria-hidden="true" />
                  <span className="nums">{company.phone}</span>
                </a>
              </li>
            )}
            <li className="flex min-w-0">
              <a
                className="inline-flex max-w-full items-center gap-1.5 underline-offset-4 transition-colors hover:text-foreground hover:underline"
                href={`mailto:${company.email}`}
              >
                <MailIcon aria-hidden="true" />
                <span className="truncate">{company.email}</span>
              </a>
            </li>
          </ul>
          <p className="text-pretty text-muted-foreground text-xs leading-5">
            Prices shown are estimates based on your answers and typical jobs in our area. Your final price is
            confirmed in writing after a free on-site visit.
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 md:shrink-0 md:justify-end">
          <PrototypePill className="min-[84rem]:hidden" company={company} />
          <p className="whitespace-nowrap text-muted-foreground text-xs">
            Powered by <span className="font-medium text-foreground">{BRAND.name}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

/* ── not found ─────────────────────────────────────────────────────────── */

function EstimatorNotFound(): ReactElement {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-6">
      <EmptyState
        action={
          <Button render={<Link to={paths.home} />} variant="outline">
            <ArrowLeftIcon aria-hidden="true" />
            Back to launcher
          </Button>
        }
        description="The link may be out of date, or the company may have moved its page. Pick a company from the launcher to open its estimator."
        icon={SearchXIcon}
        title="We couldn't find that estimator"
      />
    </main>
  );
}

/* ── layout ────────────────────────────────────────────────────────────── */

export default function PublicLayout(): ReactElement {
  const { companySlug } = useParams();
  const company = useCompanyBySlug(companySlug);

  if (!company) return <EstimatorNotFound />;

  return (
    <div
      className="flex min-h-svh flex-col bg-background text-foreground"
      // `--brand` too, so a shared component that reaches for the platform accent shows the company's instead.
      style={{ "--tenant": company.brandColor, "--brand": company.brandColor } as CSSProperties}
    >
      <PublicHeader company={company} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <Outlet context={{ company } satisfies PublicOutletContext} />
      </main>
      <PublicFooter company={company} />
      <PrototypePill
        // From 84rem the margin beside the 72rem content column is wider than the pill.
        className="fixed bottom-[max(--spacing(4),env(safe-area-inset-bottom))] left-4 z-40 hidden min-[84rem]:inline-flex"
        company={company}
      />
    </div>
  );
}

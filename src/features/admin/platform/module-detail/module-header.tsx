import { ArrowLeftIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { ToneBadge } from "@/components/shared/status-badge";
import { number, plural } from "@/lib/format";
import type { Company, IndustryModule } from "@/types";
import { CompanyStack } from "../company-stack";
import { WAITLIST } from "../selectors";

/**
 * The module's identity: a large icon, its names and the facts that matter
 * commercially — status, add-on price and who runs on it. Typography follows
 * PageHeader; the icon is why it is not one.
 */
export function ModuleHeader({
  module: mod,
  users,
  actions,
}: {
  module: IndustryModule;
  users: readonly Company[];
  actions?: ReactNode;
}): ReactElement {
  const live = mod.status === "live";
  return (
    <header className="flex min-w-0 flex-col" data-slot="page-header">
      <Link
        className="group relative -ms-0.5 mb-4 inline-flex w-fit items-center gap-1 rounded-sm text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2"
        to={paths.admin.modules}
      >
        <ArrowLeftIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-200 ease-(--ease-out-quint) group-hover:-translate-x-0.5"
        />
        Industry modules
      </Link>
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="flex min-w-0 items-start gap-4">
          <ModuleIcon className="size-12 rounded-2xl sm:size-14 [&_svg]:size-6 sm:[&_svg]:size-7" moduleId={mod.id} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="font-semibold text-xl tracking-tight sm:text-2xl">{mod.name}</h1>
              {live ? (
                <ToneBadge dot tone="success">
                  Live
                </ToneBadge>
              ) : (
                <ToneBadge tone="neutral">Coming soon</ToneBadge>
              )}
            </div>
            <p className="mt-0.5 text-pretty text-muted-foreground text-sm">{mod.longName}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span>
                <Money className="font-medium" value={mod.monthlyPrice} />
                <span className="text-muted-foreground"> /mo {live ? "add-on" : "planned"}</span>
              </span>
              {live ? (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <CompanyStack companies={users} max={5} />
                  {users.length > 0 ? `Used by ${plural(users.length, "company", "companies")}` : "Not activated for any company yet"}
                </span>
              ) : (
                <span className="nums text-muted-foreground">{number(WAITLIST[mod.id] ?? 0)} companies on the waitlist</span>
              )}
            </div>
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

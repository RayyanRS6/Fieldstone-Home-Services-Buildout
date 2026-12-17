import { LockIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { ModuleBadge } from "@/components/shared/module-badge";
import { SectionCard } from "@/components/shared/section-card";
import { PLAN_BY_ID } from "@/data/plans";
import { describeScope } from "@/lib/catalog";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCatalog } from "@/store";
import type { Company } from "@/types";

function Row({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="grid min-w-0 gap-1.5 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[8rem_1fr] sm:gap-6">
      <dt className="text-muted-foreground text-sm leading-5">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** Read-only: the plan, seats and industries are set by the platform administrator. */
export function PlanCard({ company }: { company: Company }): ReactElement {
  const catalog = useCatalog();
  const plan = PLAN_BY_ID[company.plan];
  const limit = Math.max(company.seatLimit, 0);
  const used = Math.max(company.seatsUsed, 0);
  const share = limit > 0 ? Math.min(1, used / limit) : 0;
  const full = limit > 0 && used >= limit;

  return (
    <SectionCard
      action={
        <span className="inline-flex items-center gap-1.5 text-muted-foreground text-xs">
          <LockIcon aria-hidden="true" className="size-3.5" />
          <span className="max-sm:hidden">Managed by your platform administrator</span>
          <span className="sm:hidden">Read only</span>
        </span>
      }
      description="What your account includes."
      footer="Need more seats or another industry? Your platform administrator can change your plan."
      title="Plan & seats"
    >
      <dl className="flex flex-col divide-y">
        <Row label="Plan">
          <div className="font-medium text-sm leading-5">{plan.name}</div>
          <p className="text-pretty text-muted-foreground text-xs">{plan.description}</p>
        </Row>
        <Row label="Seats">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm leading-5">
              <span className="nums">
                <span className="font-medium">{number(used)}</span>
                <span className="text-muted-foreground"> of {number(limit)} used</span>
              </span>
              {full && <span className="font-medium text-warning-foreground text-xs">At your seat limit</span>}
            </div>
            <div
              aria-label={`${number(used)} of ${number(limit)} seats used`}
              aria-valuemax={limit}
              aria-valuemin={0}
              aria-valuenow={Math.min(used, limit)}
              className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-muted"
              role="meter"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-500 ease-(--ease-out-quint)",
                  full ? "bg-warning" : "bg-foreground/64",
                )}
                style={{ width: `${share * 100}%` }}
              />
            </div>
          </div>
        </Row>
        <Row label="Industries">
          {catalog.modules.length === 0 ? (
            <span className="text-muted-foreground text-sm">No industries activated yet</span>
          ) : (
            <ul className="flex flex-col gap-2">
              {catalog.modules.map((entry) => (
                <li className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1" key={entry.module.id}>
                  <ModuleBadge moduleId={entry.module.id} withIcon />
                  <span className="text-muted-foreground text-xs">{describeScope(entry)}</span>
                </li>
              ))}
            </ul>
          )}
        </Row>
      </dl>
    </SectionCard>
  );
}

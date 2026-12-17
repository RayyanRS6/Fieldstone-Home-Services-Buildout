import { LockIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { PageSection } from "@/components/shared/page";
import { LIVE_MODULES } from "@/data/modules";
import type { ModuleId } from "@/types";

/**
 * Trades the company does not have, as locked tiles that name the trade and nothing it sells: a company
 * only ever reads about its own services (an HVAC-only shop is not told about water heaters), and the
 * platform's roadmap of coming industries stays in the admin console.
 */
export function OtherIndustries({ active }: { active: ModuleId[] }): ReactElement | null {
  const locked = LIVE_MODULES.filter((mod) => !active.includes(mod.id));
  if (locked.length === 0) return null;

  return (
    <PageSection
      description="Ask your platform admin to activate another trade. Its services, price book, templates and estimator arrive ready to use."
      title="More industries"
    >
      <ul className="grid min-w-0 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {locked.map((mod) => (
          <li
            className="flex min-w-0 items-start gap-3 rounded-2xl border border-dashed bg-card/40 p-4"
            data-testid="locked-industry"
            key={mod.id}
          >
            <ModuleIcon className="opacity-72 grayscale-[0.4]" moduleId={mod.id} />
            <div className="min-w-0 flex-1">
              <div className="font-medium text-sm leading-5">{mod.name}</div>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-muted-foreground text-xs">
                <LockIcon aria-hidden="true" className="size-3.5 shrink-0" />
                Ask your platform admin to activate
              </p>
            </div>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

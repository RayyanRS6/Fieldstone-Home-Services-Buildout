import { ShieldCheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge } from "@/components/shared/status-badge";
import { type ModuleCatalog, describeScope } from "@/lib/catalog";
import { number } from "@/lib/format";
import { useWorkspaceActions } from "@/store";
import { SavedIndicator } from "../shared/saved-indicator";
import { useSavedFlash } from "../shared/use-saved-flash";
import { CategoryRow, LockedCategoriesRow } from "./category-row";
import { WorkflowStrip } from "./workflow-strip";

/** One activated industry: its granted service lines with switches, what is locked, and how its jobs run. */
export function ModuleServicesCard({ entry }: { entry: ModuleCatalog }): ReactElement {
  const actions = useWorkspaceActions();
  const { saved, markSaved } = useSavedFlash();
  const { module: mod } = entry;
  const offered = new Set(entry.categories.map((category) => category.id));
  const locked = mod.serviceCategories.length - entry.granted.length;

  const toggle = (categoryId: string): void => {
    actions.toggleServiceCategory(categoryId);
    markSaved();
  };

  return (
    <SectionCard flush>
      <div className="flex min-w-0 items-start gap-3 px-4 pt-4 pb-3.5 sm:px-5 sm:pt-4.5 sm:pb-4">
        <ModuleIcon moduleId={mod.id} size="lg" />
        <div className="min-w-0 flex-1 pe-14">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-semibold text-sm leading-5">{mod.name}</h3>
            {offered.size === 0 && (
              <ToneBadge size="sm" tone="warning">
                Nothing offered
              </ToneBadge>
            )}
          </div>
          {/* A narrowed module is described by what it was narrowed to — its catalog tagline names lines it does not have. */}
          <p className="text-pretty text-[13px] text-muted-foreground leading-5">
            {entry.scoped ? describeScope(entry) : mod.tagline}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
            <ShieldCheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span>Activated by your platform admin</span>
            <span aria-hidden="true">·</span>
            <span className="nums">
              {number(offered.size)} of {number(entry.granted.length)} offered
            </span>
          </p>
        </div>
        <SavedIndicator corner saved={saved} />
      </div>
      <ul aria-label={`${mod.name} service lines`} className="divide-y border-t">
        {entry.granted.map((category) => (
          <CategoryRow
            category={category}
            key={category.id}
            offered={offered.has(category.id)}
            onToggle={() => toggle(category.id)}
          />
        ))}
        {locked > 0 && <LockedCategoriesRow count={locked} moduleName={mod.name} />}
      </ul>
      <WorkflowStrip moduleName={mod.name} stages={entry.workflow} />
    </SectionCard>
  );
}

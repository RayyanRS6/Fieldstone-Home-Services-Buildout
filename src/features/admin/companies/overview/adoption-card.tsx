import { type ReactElement, useMemo } from "react";
import { paths } from "@/app/paths";
import { BarList } from "@/components/charts";
import { ModuleIcon } from "@/components/shared/module-badge";
import { SectionCard } from "@/components/shared/section-card";
import { COMING_SOON_MODULES, MODULE_BY_ID } from "@/data/modules";
import { CardLink } from "@/features/dashboard/card-parts";
import { money, number } from "@/lib/format";
import { useCompanies } from "@/store";
import { moduleAdoption } from "../metrics";

/** Live industries ranked by how many companies run them (the same count as /admin/modules), and what is coming next. */
export function AdoptionCard({ className }: { className?: string }): ReactElement {
  const companies = useCompanies();
  const adoption = useMemo(() => moduleAdoption(companies), [companies]);
  const multi = companies.filter((c) => c.modules.length > 1).length;

  return (
    <SectionCard
      action={<CardLink to={paths.admin.modules}>Modules</CardLink>}
      className={className}
      contentClassName="flex flex-col gap-5"
      description={`Companies per industry · ${number(multi)} of ${number(companies.length)} run more than one`}
      title="Industry adoption"
    >
      <BarList
        format={number}
        items={adoption.map((entry) => {
          const mod = MODULE_BY_ID[entry.moduleId];
          return {
            label: mod.name,
            value: entry.companies,
            color: mod.tone.color,
            hint: entry.addOnMrr > 0 ? `+${money(entry.addOnMrr)}/mo add-ons` : undefined,
            href: paths.admin.module(entry.moduleId),
          };
        })}
      />
      <div className="flex flex-col gap-2 border-t pt-4">
        <p className="text-muted-foreground text-xs">On the roadmap</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {COMING_SOON_MODULES.map((mod) => (
            <li className="flex items-center gap-1.5 text-muted-foreground text-xs" key={mod.id}>
              <ModuleIcon className="opacity-72 grayscale" moduleId={mod.id} size="sm" />
              {mod.name}
            </li>
          ))}
        </ul>
      </div>
    </SectionCard>
  );
}

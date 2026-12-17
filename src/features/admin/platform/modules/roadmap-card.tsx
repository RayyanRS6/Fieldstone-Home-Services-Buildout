import type { ReactElement } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { COMING_SOON_MODULES } from "@/data/modules";
import { plural } from "@/lib/format";
import type { IndustryModule } from "@/types";
import { WAITLIST } from "../selectors";

/**
 * The five future industries, quieter than the live cards: what each will
 * cover, what it is planned to cost and how many companies are waiting.
 */
export function RoadmapCard(): ReactElement {
  return (
    <SectionCard
      description="Planned service menus and add-on prices. They can’t be activated until they launch."
      flush
      title="On the roadmap"
    >
      <ul className="divide-y">
        {COMING_SOON_MODULES.map((mod) => (
          <RoadmapRow key={mod.id} module={mod} />
        ))}
      </ul>
    </SectionCard>
  );
}

/** One planned industry: what it will cover, its planned price and how many companies are waiting for it. */
function RoadmapRow({ module: mod }: { module: IndustryModule }): ReactElement {
  const waiting = WAITLIST[mod.id] ?? 0;

  return (
    <li className="grid gap-x-6 gap-y-3 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_auto] lg:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <ModuleIcon moduleId={mod.id} />
        <div className="min-w-0">
          <h3 className="font-medium text-sm">{mod.name}</h3>
          <p className="mt-0.5 text-pretty text-muted-foreground text-xs">{mod.tagline}</p>
        </div>
      </div>

      <ul aria-label={`${mod.name} service lines`} className="flex min-w-0 flex-wrap gap-1.5 max-lg:ps-11">
        {mod.serviceCategories.map((category) => (
          <li key={category.id}>
            <Badge className="font-normal" variant="secondary">
              {category.name}
            </Badge>
          </li>
        ))}
      </ul>

      {/* Companies join a waitlist from their own page (Industries tab); here the count is what matters. */}
      <div className="text-xs max-lg:ps-11 lg:min-w-32 lg:text-end">
        <div>
          <Money className="font-medium text-foreground" value={mod.monthlyPrice} />
          <span className="text-muted-foreground"> /mo planned</span>
        </div>
        <div className="nums text-muted-foreground">{plural(waiting, "company", "companies")} waiting</div>
      </div>
    </li>
  );
}

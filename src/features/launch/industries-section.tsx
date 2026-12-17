import type { ReactElement } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { COMING_SOON_MODULES, LIVE_MODULES } from "@/data/modules";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LAUNCH_CONTAINER, SectionHeading } from "./section-heading";

/** "Built per industry": the live modules with what each brings, and the trades that are next. */
export function IndustriesSection(): ReactElement {
  return (
    <section aria-labelledby="industries-title" className={cn(LAUNCH_CONTAINER, "py-16 sm:py-24")}>
      <SectionHeading
        description="Each trade is a module with its own services, job workflow, price book, estimate templates and price calculator. The platform admin activates any combination per company — and can narrow a trade to just the services a specialist offers."
        eyebrow="Industry modules"
        id="industries-title"
        index="03"
        title="Built per industry"
      />
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {LIVE_MODULES.map((mod) => (
          <li
            // Two columns leave the fifth trade alone on its row: let it take the whole row there.
            className="flex gap-3.5 rounded-xl border bg-card p-4 shadow-xs/5 sm:max-lg:last:odd:col-span-2 lg:flex-col lg:gap-4"
            key={mod.id}
          >
            <ModuleIcon moduleId={mod.id} size="lg" />
            <div className="min-w-0">
              <h3 className="font-semibold text-sm">{mod.name}</h3>
              <p className="mt-1 text-pretty text-muted-foreground text-xs leading-relaxed">{mod.tagline}</p>
              <p className="mt-2.5 text-[0.6875rem] text-muted-foreground nums">
                {plural(mod.serviceCategories.length, "service line")} · {plural(mod.estimateTemplates.length, "template")}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center sm:gap-4">
        <p className="shrink-0 font-medium text-muted-foreground text-xs">Coming soon</p>
        <ul className="flex flex-wrap gap-2">
          {COMING_SOON_MODULES.map((mod) => (
            <li
              className="inline-flex items-center gap-2 rounded-full border bg-background py-1 ps-1 pe-3 text-muted-foreground text-sm"
              key={mod.id}
              title={mod.tagline}
            >
              <ModuleIcon className="rounded-full opacity-60 grayscale" moduleId={mod.id} size="sm" />
              {mod.name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

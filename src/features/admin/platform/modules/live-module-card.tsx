import { ArrowRightIcon, MapIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { COMING_SOON_MODULES } from "@/data/modules";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Company, IndustryModule } from "@/types";
import { CompanyStack } from "../company-stack";
import { ModuleFacts } from "../module-facts";
import { moduleNumbers } from "../selectors";

const CARD_FOOTER =
  "flex items-center justify-between gap-3 rounded-b-[calc(var(--radius-2xl)-1px)] border-t bg-muted/72 px-5 py-3";

/** One live industry as the product we sell: what it is, what it contains and who runs on it. */
export function LiveModuleCard({
  module: mod,
  companies,
}: {
  module: IndustryModule;
  companies: readonly Company[];
}): ReactElement {
  const numbers = useMemo(() => moduleNumbers(mod), [mod]);
  const users = useMemo(() => companies.filter((company) => company.modules.includes(mod.id)), [companies, mod.id]);

  return (
    <Card className="flex min-w-0 flex-col" data-testid={`module-card-${mod.id}`}>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <ModuleIcon moduleId={mod.id} size="lg" />
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-base leading-6">
              <Link
                className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                to={paths.admin.module(mod.id)}
              >
                {mod.name}
              </Link>
            </h3>
            <p className="text-pretty text-muted-foreground text-xs">{mod.longName}</p>
          </div>
        </div>

        {/* Two lines of room, so the facts below line up across a row; the full story is on the module page. */}
        <p className="min-h-10 text-pretty text-sm">{mod.tagline}</p>

        <ModuleFacts numbers={numbers} />

        <div className="mt-auto flex min-h-6 items-center gap-2.5">
          <CompanyStack companies={users} max={4} />
          <span className="text-muted-foreground text-sm">
            {users.length > 0 ? `Used by ${plural(users.length, "company", "companies")}` : "Not activated for any company yet"}
          </span>
        </div>
      </div>

      <div className={CARD_FOOTER}>
        <span className="text-sm">
          <Money className="font-semibold" value={mod.monthlyPrice} />
          <span className="text-muted-foreground"> /mo add-on</span>
        </span>
        <Button className="-me-1" render={<Link to={paths.admin.module(mod.id)} />} size="sm" variant="outline">
          View module
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
    </Card>
  );
}

/** Fills the last cell of the live grid: the roadmap in one glance, with a jump to it. */
export function RoadmapTeaser({ className }: { className?: string }): ReactElement {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center justify-center gap-4 rounded-2xl border border-dashed px-6 py-8 text-center",
        className,
      )}
    >
      <div className="flex -space-x-1">
        {COMING_SOON_MODULES.map((mod) => (
          <ModuleIcon className="ring-2 ring-background" key={mod.id} moduleId={mod.id} />
        ))}
      </div>
      <div className="max-w-72">
        <h3 className="font-semibold text-sm">
          {plural(COMING_SOON_MODULES.length, "more industry", "more industries")} on the roadmap
        </h3>
        <p className="mt-1 text-pretty text-muted-foreground text-sm">
          {COMING_SOON_MODULES.map((mod) => mod.name).join(", ")}. Each launches with its own services, workflow, price
          book, templates and calculator.
        </p>
      </div>
      <Button render={<a href="#roadmap" />} size="sm" variant="outline">
        <MapIcon aria-hidden="true" />
        See what’s next
      </Button>
    </div>
  );
}

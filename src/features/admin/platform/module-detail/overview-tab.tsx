import {
  CalculatorIcon,
  CheckIcon,
  ChevronRightIcon,
  FileTextIcon,
  LayoutListIcon,
  ListChecksIcon,
  type LucideIcon,
  MapIcon,
  ReceiptTextIcon,
  WorkflowIcon,
} from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { SectionCard } from "@/components/shared/section-card";
import { number, plural } from "@/lib/format";
import type { IndustryModule } from "@/types";
import { ModuleFacts } from "../module-facts";
import { moduleNumbers, WAITLIST } from "../selectors";
import type { ModuleTab } from "./tabs";

interface Delivery {
  icon: LucideIcon;
  title: string;
  detail: string;
  tab: ModuleTab;
}

/** What lands in a company's workspace the moment the module is activated. */
function deliveries(mod: IndustryModule): Delivery[] {
  const n = moduleNumbers(mod);
  const first = mod.workflow[0]?.name;
  const last = mod.workflow.at(-1)?.name;
  return [
    {
      icon: LayoutListIcon,
      title: "Service catalog",
      detail: `${plural(n.categories, "category", "categories")} and ${plural(n.jobTypes, "job type")} for leads, jobs and reports — narrowed per company when needed.`,
      tab: "services",
    },
    {
      icon: ReceiptTextIcon,
      title: "Price book",
      detail: `${plural(n.priceBookItems, "item")} with prices and costs. The company gets its own copy and sets its own prices.`,
      tab: "price-book",
    },
    {
      icon: FileTextIcon,
      title: "Estimate templates",
      detail: `${plural(n.templates, "template")} with scope wording and line items, ready to send after a site visit.`,
      tab: "templates",
    },
    {
      icon: CalculatorIcon,
      title: "Price calculator",
      detail: `${plural(n.calculatorServices, "customer flow")} for the public estimator — unpublished until the company has checked its prices.`,
      tab: "calculator",
    },
    {
      icon: WorkflowIcon,
      title: "Job workflow",
      detail:
        first && last
          ? `${plural(n.workflowStages, "stage")} from ${first.toLowerCase()} to ${last.toLowerCase()}, so every job moves the same way.`
          : `${plural(n.workflowStages, "stage")} every job moves through.`,
      tab: "workflow",
    },
    {
      icon: ListChecksIcon,
      title: "Field checklists",
      detail: `${plural(n.checklistItems, "checklist step")} technicians tick off on site in the field app.`,
      tab: "workflow",
    },
  ];
}

export function OverviewTab({
  module: mod,
  onOpenTab,
}: {
  module: IndustryModule;
  onOpenTab: (tab: ModuleTab) => void;
}): ReactElement {
  const numbers = useMemo(() => moduleNumbers(mod), [mod]);
  const live = mod.status === "live";
  const items = useMemo(() => deliveries(mod), [mod]);

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-3">
      <SectionCard className="lg:col-span-2" contentClassName="flex flex-col gap-5" title={`About ${mod.name}`}>
        <div className="flex flex-col gap-1.5">
          <p className="font-medium text-sm">{mod.tagline}</p>
          <p className="max-w-[72ch] text-pretty text-muted-foreground text-sm">{mod.description}</p>
        </div>
        <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {mod.highlights.map((highlight) => (
            <li className="flex gap-2.5 text-sm" key={highlight}>
              <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
              <span className="text-pretty">{highlight}</span>
            </li>
          ))}
        </ul>
      </SectionCard>

      <SectionCard
        description={live ? "The default catalog every company starts from" : "Planned for launch"}
        title="In numbers"
      >
        <ModuleFacts extended={live} numbers={numbers} />
      </SectionCard>

      {live ? (
        <SectionCard
          className="lg:col-span-3"
          description={`Switching ${mod.name} on for a company copies all of this into its workspace. Everything is the company’s own to adjust from there.`}
          title="What a company gets when this is activated"
        >
          <ul className="-m-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <li key={item.title}>
                <button
                  className="group flex h-full w-full items-start gap-3 rounded-xl p-2 text-start outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onOpenTab(item.tab)}
                  type="button"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <item.icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 font-medium text-sm">
                      {item.title}
                      <ChevronRightIcon
                        aria-hidden="true"
                        className="size-3.5 text-muted-foreground opacity-0 transition-[opacity,translate] duration-200 ease-(--ease-out-quint) group-hover:translate-x-0.5 group-hover:opacity-100"
                      />
                    </span>
                    <span className="mt-0.5 block text-pretty text-muted-foreground text-sm">{item.detail}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : (
        <SectionCard className="lg:col-span-3" title="On the roadmap">
          <div className="flex items-start gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <MapIcon aria-hidden="true" className="size-4" />
            </span>
            <p className="max-w-[72ch] text-pretty text-muted-foreground text-sm">
              {mod.name} can’t be activated yet. Its service menu is set; the job workflow, price book, estimate
              templates and customer calculator are being built with launch partners.{" "}
              <span className="nums">{number(WAITLIST[mod.id] ?? 0)}</span> companies have asked to hear when it opens.
            </p>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

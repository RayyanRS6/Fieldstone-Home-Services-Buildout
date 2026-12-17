import { ChevronLeftIcon, ChevronRightIcon, SquareCheckIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { IndustryModule, WorkflowStage } from "@/types";

function Checklist({ stage, columns = false }: { stage: WorkflowStage; columns?: boolean }): ReactElement {
  return (
    <ul className={cn("grid gap-x-6 gap-y-2", columns && "lg:grid-cols-2")}>
      {stage.checklist.map((item) => (
        <li className="flex gap-2.5 text-sm" key={item}>
          <SquareCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span className="text-pretty">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Desktop: the stages as a horizontal stepper; pick one to read its description and technician checklist. */
function HorizontalStepper({ stages }: { stages: WorkflowStage[] }): ReactElement {
  const [selected, setSelected] = useState(0);
  const stage = stages[Math.min(selected, stages.length - 1)];

  return (
    <div className="flex flex-col gap-6">
      <ol
        aria-label="Workflow stages"
        className="grid"
        style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}
      >
        {stages.map((item, index) => {
          const current = index === selected;
          const passed = index < selected;
          return (
            <li className="relative flex flex-col items-center" key={item.id}>
              {index < stages.length - 1 && (
                // The connector runs from this node to the next; it fills in once the next stage is reached.
                <span aria-hidden="true" className="absolute top-4 start-[calc(50%+1.25rem)] end-[calc(-50%+1.25rem)] h-px bg-border">
                  <span
                    className={cn(
                      "absolute inset-y-0 start-0 bg-foreground transition-[width] duration-250 ease-(--ease-out-quint)",
                      passed ? "w-full" : "w-0",
                    )}
                  />
                </span>
              )}
              <button
                aria-current={current ? "step" : undefined}
                className="group flex w-full flex-col items-center gap-2 rounded-xl px-1 pb-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="workflow-step"
                onClick={() => setSelected(index)}
                type="button"
              >
                <span
                  className={cn(
                    "nums relative flex size-8 items-center justify-center rounded-full border font-medium text-sm transition-[background-color,border-color,color] duration-200 ease-(--ease-out-quint)",
                    current
                      ? "border-foreground bg-foreground text-background"
                      : passed
                        ? "border-foreground bg-card text-foreground"
                        : "bg-card text-muted-foreground group-hover:border-foreground/40 group-hover:text-foreground",
                  )}
                >
                  {index + 1}
                </span>
                <span
                  className={cn(
                    "text-balance font-medium text-sm leading-5 transition-colors",
                    current ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  {item.name}
                </span>
                <span className="nums text-muted-foreground text-xs">{plural(item.checklist.length, "step")}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-4 rounded-xl bg-muted/48 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="nums font-medium text-muted-foreground text-xs">
            Stage {selected + 1} of {stages.length}
          </span>
          <h3 className="font-semibold text-base">{stage.name}</h3>
          <p className="text-pretty text-muted-foreground text-sm">{stage.description}</p>
          <div className="mt-auto flex gap-2 pt-3">
            <Button
              disabled={selected === 0}
              onClick={() => setSelected(selected - 1)}
              size="sm"
              variant="outline"
            >
              <ChevronLeftIcon aria-hidden="true" />
              Previous
            </Button>
            <Button
              disabled={selected >= stages.length - 1}
              onClick={() => setSelected(selected + 1)}
              size="sm"
              variant="outline"
            >
              Next
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className="min-w-0">
          <h4 className="mb-3 font-medium text-muted-foreground text-xs">Technician checklist</h4>
          <Checklist columns stage={stage} />
        </div>
      </div>
    </div>
  );
}

/** Phones: every stage down a rail, each with its description and checklist. */
function VerticalStepper({ stages }: { stages: WorkflowStage[] }): ReactElement {
  return (
    <ol aria-label="Workflow stages" className="flex flex-col">
      {stages.map((stage, index) => (
        <li className="relative flex gap-4 pb-6 last:pb-0" key={stage.id}>
          {index < stages.length - 1 && (
            <span aria-hidden="true" className="absolute start-4 top-9 bottom-1 w-px -translate-x-1/2 bg-border" />
          )}
          <span className="nums flex size-8 shrink-0 items-center justify-center rounded-full border bg-card font-medium text-sm">
            {index + 1}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
            <div>
              <h3 className="font-medium text-sm">{stage.name}</h3>
              <p className="mt-0.5 text-pretty text-muted-foreground text-sm">{stage.description}</p>
            </div>
            <Checklist stage={stage} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The default job workflow every company starts with. */
export function WorkflowTab({ module: mod }: { module: IndustryModule }): ReactElement {
  const stages = mod.workflow;
  const steps = stages.reduce((count, stage) => count + stage.checklist.length, 0);

  return (
    <SectionCard
      description={
        stages.length > 0
          ? `${plural(stages.length, "stage")} · ${plural(steps, "checklist step")}. Each job uses the stages it needs — a repair call skips the ones that don’t apply.`
          : undefined
      }
      title="Default job workflow"
    >
      {stages.length === 0 ? (
        <EmptyState compact description="This module has no workflow yet." title="No stages" />
      ) : (
        <>
          <div className="max-md:hidden">
            <HorizontalStepper stages={stages} />
          </div>
          <div className="md:hidden">
            <VerticalStepper stages={stages} />
          </div>
        </>
      )}
    </SectionCard>
  );
}

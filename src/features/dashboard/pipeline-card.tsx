import { SquareKanbanIcon, PlusIcon } from "lucide-react";
import type { CSSProperties, ReactElement } from "react";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { moneyCompact, number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CardLink } from "./card-parts";
import { ratio } from "./period";
import { usePipelineSummary } from "./use-dashboard-metrics";

export function PipelineCard({ onNewLead, className }: { onNewLead: () => void; className?: string }): ReactElement {
  const { stages, count, value, weighted } = usePipelineSummary();
  const visible = stages.filter((entry) => entry.count > 0);

  return (
    <SectionCard
      action={<CardLink to={paths.app.pipeline}>Open pipeline</CardLink>}
      className={className}
      contentClassName="flex flex-col gap-5"
      description="Open leads"
      footer={
        count > 0 ? (
          <span className="flex items-center justify-between gap-3">
            Weighted by stage odds
            <span className="nums font-medium text-foreground">{moneyCompact(weighted)}</span>
          </span>
        ) : undefined
      }
      title="Pipeline"
    >
      {count > 0 ? (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <span className="nums font-semibold text-2xl tracking-tight">{moneyCompact(value)}</span>
            <span className="nums text-muted-foreground text-sm">{plural(count, "lead")}</span>
          </div>
          {/* Proportional by value: where the money sits, not just where the cards are. */}
          <div aria-hidden="true" className="-mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full">
            {visible.map((entry) => (
              <span
                className={cn(
                  "h-full min-w-1.5 grow-(--share) basis-0 transition-[flex-grow] duration-500 ease-(--ease-out-quint) first:rounded-s-full last:rounded-e-full",
                  entry.stage.dot,
                )}
                key={entry.stage.id}
                style={{ "--share": Math.max(0.02, ratio(entry.value, value)) * 1000 } as CSSProperties}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-3">
            {stages.map((entry) => (
              <li className="flex items-center gap-2.5 text-sm" key={entry.stage.id}>
                <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", entry.stage.dot)} />
                <span className={cn("min-w-0 flex-1 truncate", entry.count === 0 && "text-muted-foreground")}>
                  {entry.stage.name}
                </span>
                <span className="nums w-6 shrink-0 text-end text-muted-foreground text-xs">{number(entry.count)}</span>
                <span className="nums w-16 shrink-0 text-end font-medium">{moneyCompact(entry.value)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          action={
            <Button onClick={onNewLead} size="sm" variant="outline">
              <PlusIcon aria-hidden="true" />
              New lead
            </Button>
          }
          className="my-auto"
          compact
          description="Leads from the price calculator, GoHighLevel and the office land here."
          icon={SquareKanbanIcon}
          title="No open leads"
        />
      )}
    </SectionCard>
  );
}

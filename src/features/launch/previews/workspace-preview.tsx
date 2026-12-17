import { type ReactElement, useMemo } from "react";
import { ModuleDot } from "@/components/shared/module-badge";
import { OPEN_STAGE_IDS, STAGE_BY_ID } from "@/data/pipeline";
import { moneyCompact } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { LeadStageId } from "@/types";
import { PreviewWindow } from "./preview-window";

/** The first three steps of the sales pipeline; the third column only shows when the window is wide enough. */
const COLUMNS: LeadStageId[] = ["new", "visit_scheduled", "estimate_sent"];
const CARDS_PER_COLUMN = 3;

/** A tiny kanban of the open workspace's pipeline. */
export function WorkspacePreview(): ReactElement {
  const leads = useWorkspaceSlice("leads");
  const { customer } = useLookups();

  const columns = useMemo(
    () =>
      COLUMNS.map((stageId) => {
        const inStage = leads.filter((lead) => lead.stage === stageId).sort((a, b) => a.order - b.order);
        return { stage: STAGE_BY_ID[stageId], count: inStage.length, cards: inStage.slice(0, CARDS_PER_COLUMN) };
      }),
    [leads],
  );
  const openValue = useMemo(
    () => leads.reduce((sum, lead) => (OPEN_STAGE_IDS.includes(lead.stage) ? sum + lead.value : sum), 0),
    [leads],
  );

  return (
    <PreviewWindow meta={`${moneyCompact(openValue)} open`} title="Pipeline">
      <div className="grid grid-cols-2 gap-2 p-2.5 @md:grid-cols-3">
        {columns.map(({ stage, count, cards }, index) => (
          <div
            className={cn("flex min-w-0 flex-col gap-1.5 rounded-lg bg-muted/60 p-1.5", index === 2 && "hidden @md:flex")}
            key={stage.id}
          >
            <p className="flex items-center gap-1.5 px-1 pt-0.5 text-[0.6875rem]">
              <span className={cn("size-1.5 shrink-0 rounded-full", stage.dot)} />
              <span className="truncate font-medium">{stage.name}</span>
              <span className="ms-auto text-muted-foreground nums">{count}</span>
            </p>
            {cards.length === 0 && (
              <p className="rounded-md border border-dashed px-2 py-3 text-center text-[0.625rem] text-muted-foreground">
                No leads yet
              </p>
            )}
            {cards.map((lead) => (
              <div className="rounded-md border bg-card px-2 py-1.5 shadow-xs/5" key={lead.id}>
                <p className="flex items-baseline gap-2 text-[0.6875rem]">
                  <span className="min-w-0 flex-1 truncate font-medium">{customer(lead.customerId)?.name ?? lead.title}</span>
                  <span className="shrink-0 text-muted-foreground nums">{moneyCompact(lead.value)}</span>
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[0.625rem] text-muted-foreground">
                  <ModuleDot className="size-1.5" moduleId={lead.moduleId} />
                  <span className="truncate">{lead.title}</span>
                </p>
              </div>
            ))}
          </div>
        ))}
      </div>
    </PreviewWindow>
  );
}

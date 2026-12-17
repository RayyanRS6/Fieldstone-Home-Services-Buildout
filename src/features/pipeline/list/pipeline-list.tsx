import { PlusIcon, SearchXIcon, SquareKanbanIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleBadge } from "@/components/shared/module-badge";
import { PersonAvatar } from "@/components/shared/person";
import { StagePicker } from "@/components/shared/pickers";
import { SectionCard } from "@/components/shared/section-card";
import { StageBadge } from "@/components/shared/status-badge";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { PIPELINE_STAGES } from "@/data/pipeline";
import { money, plural, relativeTime } from "@/lib/format";
import type { Lead, LeadStageId } from "@/types";
import { CalculatorMarker, ClosedLine, HighPriorityMarker, NextActionChip } from "../lead-parts";
import { isOpenStage, nextActionView } from "../lib/selectors";
import type { PipelineData } from "../lib/use-pipeline-data";
import { usePipelineCommands } from "../pipeline-commands";

const STAGE_INDEX = Object.fromEntries(PIPELINE_STAGES.map((stage, index) => [stage.id, index])) as Record<
  LeadStageId,
  number
>;

export interface PipelineListProps {
  data: PipelineData;
  hideClosed: boolean;
  showModule: boolean;
  onAddLead: (stage: LeadStageId) => void;
  onResetFilters: () => void;
  filtered: boolean;
}

/** The same leads as a sortable table; the stage changes inline. Phones get one card per lead. */
export function PipelineList({
  data,
  hideClosed,
  showModule,
  onAddLead,
  onResetFilters,
  filtered,
}: PipelineListProps): ReactElement {
  const commands = usePipelineCommands();
  const now = useNow(60_000);
  const { customerName, member } = data;

  const rows = useMemo(
    () =>
      (hideClosed ? data.visible.filter((lead) => isOpenStage(lead.stage)) : data.visible).toSorted(
        (a, b) => STAGE_INDEX[a.stage] - STAGE_INDEX[b.stage] || a.order - b.order,
      ),
    [data.visible, hideClosed],
  );
  const total = useMemo(() => rows.reduce((sum, lead) => sum + lead.value, 0), [rows]);

  const columns = useMemo<DataTableColumn<Lead>[]>(
    () => [
      {
        // Customer over the lead's title: one flexible column instead of two squeezed ones.
        id: "customer",
        header: "Customer · lead",
        className: "max-w-0",
        cell: (lead) => (
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-medium">{customerName(lead.customerId)}</span>
              {lead.priority === "high" && isOpenStage(lead.stage) && <HighPriorityMarker />}
              {lead.source === "calculator" && <CalculatorMarker />}
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
              <span className="truncate">{lead.title}</span>
              {showModule && <ModuleBadge className="shrink-0" moduleId={lead.moduleId} size="sm" />}
            </span>
          </span>
        ),
        sortValue: (lead) => customerName(lead.customerId),
      },
      {
        id: "stage",
        header: "Stage",
        className: "w-44",
        cell: (lead) => (
          <StagePicker
            // Quiet until hovered: a column of bordered selects would outweigh the data.
            className="-ms-2.5 w-40 min-w-0 border-transparent bg-transparent shadow-none before:hidden hover:bg-accent data-popup-open:bg-accent dark:bg-transparent dark:hover:bg-accent"
            onChange={(stage) => commands.moveLead(lead.id, stage)}
            value={lead.stage}
          />
        ),
        sortValue: (lead) => STAGE_INDEX[lead.stage] * 10_000 + lead.order,
      },
      {
        id: "value",
        header: "Value",
        align: "right",
        className: "w-28",
        cell: (lead) => <span className="nums font-medium">{money(lead.value)}</span>,
        sortValue: (lead) => lead.value,
      },
      {
        id: "owner",
        header: "Owner",
        hideBelow: "lg",
        className: "w-20",
        cell: (lead) => {
          const owner = member(lead.ownerId);
          return owner ? (
            <span className="inline-flex align-middle">
              <span aria-hidden="true" className="inline-flex">
                <PersonAvatar hue={owner.hue} initials={owner.initials} name={owner.name} size="sm" />
              </span>
              <span className="sr-only">{owner.name}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          );
        },
        sortValue: (lead) => member(lead.ownerId)?.name ?? "",
      },
      {
        id: "next",
        header: "Next action",
        hideBelow: "md",
        className: "w-64",
        cell: (lead) => {
          const next = nextActionView(lead, now);
          // A capped box, so a long next step truncates instead of widening the column.
          return <div className="flex max-w-56">{next ? <NextActionChip view={next} /> : <ClosedLine lead={lead} />}</div>;
        },
        sortValue: (lead) =>
          isOpenStage(lead.stage) && lead.nextAction ? Date.parse(lead.nextAction.dueAt) : Number.MAX_SAFE_INTEGER,
      },
      {
        id: "updated",
        header: "Updated",
        align: "right",
        hideBelow: "lg",
        className: "w-24",
        cell: (lead) => (
          <time className="nums text-muted-foreground text-xs" dateTime={lead.updatedAt}>
            {relativeTime(lead.updatedAt)}
          </time>
        ),
        sortValue: (lead) => Date.parse(lead.updatedAt),
      },
    ],
    [customerName, member, showModule, now, commands],
  );

  const mobileCard = (lead: Lead): ReactElement => {
    const next = nextActionView(lead, now);
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="truncate font-medium">{customerName(lead.customerId)}</span>
          <span className="nums shrink-0 font-semibold text-sm">{money(lead.value)}</span>
        </div>
        <p className="line-clamp-2 text-muted-foreground text-sm">{lead.title}</p>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <StageBadge stage={lead.stage} />
          {showModule && <ModuleBadge moduleId={lead.moduleId} size="sm" />}
          {lead.priority === "high" && <HighPriorityMarker />}
          {lead.source === "calculator" && <CalculatorMarker />}
        </div>
        {next ? <NextActionChip view={next} /> : <ClosedLine lead={lead} />}
      </div>
    );
  };

  const empty = filtered ? (
    <EmptyState
      action={
        <Button onClick={onResetFilters} size="sm" variant="outline">
          Clear filters
        </Button>
      }
      compact
      description="Try another name, or clear the filters to see every lead."
      icon={SearchXIcon}
      title="No leads match"
    />
  ) : (
    <EmptyState
      action={
        <Button onClick={() => onAddLead("new")} size="sm" variant="outline">
          <PlusIcon aria-hidden="true" />
          New lead
        </Button>
      }
      compact
      description="Leads from the price calculator, GoHighLevel and the office land here."
      icon={SquareKanbanIcon}
      title={hideClosed ? "No open leads" : "No leads yet"}
    />
  );

  return (
    <SectionCard
      description={`${plural(rows.length, "lead")} · ${money(total)}`}
      flush
      title={hideClosed ? "Open leads" : "All leads"}
    >
      <DataTable
        columns={columns}
        empty={empty}
        getRowId={(lead) => lead.id}
        mobileCard={mobileCard}
        onRowClick={(lead) => commands.openLead(lead.id)}
        pageSize={25}
        rows={rows}
      />
    </SectionCard>
  );
}

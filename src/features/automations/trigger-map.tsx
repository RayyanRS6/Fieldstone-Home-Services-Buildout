import { type ReactElement, useMemo } from "react";
import { SectionCard } from "@/components/shared/section-card";
import { ToneDot } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LEAD_LOST_NODE, LIFECYCLE, type LifecycleNode, type LifecycleNodeId } from "./lifecycle";
import type { AutomationView } from "./use-automations";

export interface TriggerMapProps {
  views: readonly AutomationView[];
  /** The step the list is filtered to. */
  selected: LifecycleNodeId | null;
  onSelect: (node: LifecycleNodeId | null) => void;
  onOpen: (automationId: string) => void;
  /** GoHighLevel can run workflows right now. */
  live: boolean;
  className?: string;
}

/**
 * The explainer: the life of a job as a track of events, with the workflows
 * that listen to each one hanging underneath. A row of nodes once the card is
 * wide enough (≈ 52rem), a vertical timeline below that.
 */
export function TriggerMap({ views, selected, onSelect, onOpen, live, className }: TriggerMapProps): ReactElement {
  const byNode = useMemo(() => {
    const map = new Map<LifecycleNodeId, AutomationView[]>();
    for (const view of views) {
      const list = map.get(view.node);
      if (list) list.push(view);
      else map.set(view.node, [view]);
    }
    return map;
  }, [views]);

  const toggle = (node: LifecycleNodeId): void => onSelect(selected === node ? null : node);

  return (
    <SectionCard
      action={
        selected && (
          <Button className="-me-2" onClick={() => onSelect(null)} size="sm" variant="ghost">
            Show all steps
          </Button>
        )
      }
      className={className}
      description="As work moves along, Fieldstone tells GoHighLevel, and every workflow listening to that step runs on its own. Pick a step to see its workflows."
      title="What triggers each workflow"
    >
      <div className="@container">
        <ol aria-label="Job lifecycle" className="grid grid-cols-1 @[52rem]:grid-cols-9">
          {LIFECYCLE.map((node, index) => (
            <NodeColumn
              dimmed={selected !== null && selected !== node.id}
              isLast={index === LIFECYCLE.length - 1}
              key={node.id}
              live={live}
              node={node}
              onOpen={onOpen}
              onToggle={toggle}
              selected={selected === node.id}
              views={byNode.get(node.id) ?? []}
            />
          ))}
        </ol>
        <div className="mt-1 border-t border-dashed pt-4 @[52rem]:mt-5">
          <LostLane
            dimmed={selected !== null && selected !== LEAD_LOST_NODE.id}
            live={live}
            onOpen={onOpen}
            onToggle={toggle}
            selected={selected === LEAD_LOST_NODE.id}
            views={byNode.get(LEAD_LOST_NODE.id) ?? []}
          />
        </div>
      </div>
    </SectionCard>
  );
}

interface NodeProps {
  node: LifecycleNode;
  views: readonly AutomationView[];
  selected: boolean;
  dimmed: boolean;
  live: boolean;
  onToggle: (node: LifecycleNodeId) => void;
  onOpen: (automationId: string) => void;
}

/** "2 workflows" · "1 on · 1 paused" · "No workflow". */
function nodeMeta(views: readonly AutomationView[]): string {
  if (views.length === 0) return "No workflow";
  const on = views.filter((view) => view.automation.enabled).length;
  if (on === views.length) return plural(on, "workflow");
  if (on === 0) return views.length === 1 ? "Paused" : `${views.length} paused`;
  return `${on} on · ${views.length - on} paused`;
}

const DIM = "transition-opacity duration-200 ease-(--ease-out-quint)";

function NodeColumn({ node, views, selected, dimmed, live, isLast, onToggle, onOpen }: NodeProps & { isLast: boolean }): ReactElement {
  return (
    <li
      className={cn(
        "relative flex min-w-0 flex-col gap-2 pb-5 @[52rem]:gap-3 @[52rem]:pe-2 @[60rem]:pe-3 @[52rem]:pb-0",
        DIM,
        dimmed && "opacity-48",
      )}
    >
      {!isLast && (
        // Connector: down to the next node in the timeline, across to it in the row.
        <span
          aria-hidden="true"
          className="absolute top-9 bottom-1 left-4 w-px -translate-x-1/2 bg-border @[52rem]:top-4 @[52rem]:right-1 @[52rem]:bottom-auto @[52rem]:left-9 @[52rem]:h-px @[52rem]:w-auto @[52rem]:translate-x-0"
        />
      )}
      <NodeButton live={live} node={node} onToggle={onToggle} selected={selected} views={views} />
      {views.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 ps-11 @[52rem]:flex-col @[52rem]:flex-nowrap @[52rem]:ps-0">
          {views.map((view) => (
            <WorkflowChip key={view.automation.id} live={live} onOpen={onOpen} view={view} />
          ))}
        </ul>
      )}
    </li>
  );
}

function LostLane({ views, selected, dimmed, live, onToggle, onOpen }: Omit<NodeProps, "node">): ReactElement {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2 @[52rem]:flex-row @[52rem]:items-center @[52rem]:gap-6", DIM, dimmed && "opacity-48")}>
      <NodeButton
        live={live}
        meta={`Any stage · ${nodeMeta(views).toLowerCase()}`}
        node={LEAD_LOST_NODE}
        onToggle={onToggle}
        offTrack
        selected={selected}
        views={views}
      />
      {views.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 ps-11 @[52rem]:ps-0">
          {views.map((view) => (
            <WorkflowChip key={view.automation.id} live={live} onOpen={onOpen} view={view} />
          ))}
        </ul>
      )}
    </div>
  );
}

function NodeButton({
  node,
  views,
  selected,
  live,
  onToggle,
  meta,
  offTrack = false,
}: Omit<NodeProps, "dimmed" | "onOpen"> & { meta?: string; offTrack?: boolean }): ReactElement {
  const Icon = node.icon;
  const running = live && views.some((view) => view.automation.enabled);
  return (
    <button
      aria-label={`${node.label}: ${nodeMeta(views)}. ${selected ? "Showing only its workflows" : "Show only its workflows"}`}
      aria-pressed={selected}
      className={cn(
        "group -m-1.5 flex min-w-0 items-center gap-3 self-start rounded-xl p-1.5 text-start outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring",
        !offTrack && "@[52rem]:flex-col @[52rem]:items-start @[52rem]:gap-2.5",
      )}
      onClick={() => onToggle(node.id)}
      type="button"
    >
      <span
        className={cn(
          "relative flex size-8 shrink-0 items-center justify-center rounded-full border bg-card transition-[color,border-color,box-shadow] duration-200",
          views.length === 0 || offTrack ? "border-dashed text-muted-foreground" : "text-foreground",
          selected && "border-brand text-brand ring-3 ring-brand/16",
        )}
      >
        <Icon aria-hidden="true" className="size-4" />
        {running && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-card bg-success"
          />
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={cn("text-pretty font-medium text-[13px] leading-4", selected && "text-brand")}>{node.label}</span>
        <span className="mt-0.5 text-muted-foreground text-xs leading-4">{meta ?? nodeMeta(views)}</span>
      </span>
    </button>
  );
}

function WorkflowChip({ view, live, onOpen }: { view: AutomationView; live: boolean; onOpen: (automationId: string) => void }): ReactElement {
  const { automation } = view;
  return (
    <li className="min-w-0">
      <button
        aria-label={`${automation.name}, ${automation.enabled ? "on" : "paused"}. Open details`}
        className={cn(
          "flex w-full min-w-0 items-start gap-1.5 rounded-lg border px-2 py-1 text-start text-xs leading-4 @max-[60rem]:px-1.5 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring",
          "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5",
          automation.enabled ? "bg-card text-foreground" : "border-dashed text-muted-foreground",
        )}
        onClick={() => onOpen(automation.id)}
        title={automation.name}
        type="button"
      >
        {/* Green only for what actually runs: nothing does while GoHighLevel is away. */}
        <ToneDot className="mt-[5px] size-1.5 shrink-0" tone={automation.enabled && live ? "success" : "neutral"} />
        <span className="min-w-0 text-pretty">{automation.name}</span>
      </button>
    </li>
  );
}

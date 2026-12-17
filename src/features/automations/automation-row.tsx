import { type CSSProperties, type ReactElement, type ReactNode, useMemo } from "react";
// From its own file: the kit's index also pulls in the recharts charts.
import { Sparkline } from "@/components/charts/sparkline";
import { ToneBadge } from "@/components/shared/status-badge";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { number, relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { NODE_BY_ID } from "./lifecycle";
import { CATEGORY_ICON, formatSuccess } from "./meta";
import { successShare, trendOf } from "./selectors";
import { StepSequence } from "./step-sequence";
import type { AutomationView } from "./use-automations";

/**
 * The list's grid, shared by the column header and every row once the list is
 * wide enough (56rem): workflow · trigger and steps · runs · success · last run · switch.
 */
export const ROW_GRID =
  "@[56rem]:grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,15rem)_8.5rem_4.5rem_4.75rem_2.25rem] @[56rem]:gap-x-5";

const HOVER = "hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_2.5%)]";

export interface AutomationRowProps {
  view: AutomationView;
  /** GoHighLevel can run workflows right now; without it every row reads quieter. */
  live: boolean;
  index: number;
  onOpen: (automationId: string) => void;
  onToggle: (automationId: string) => void;
}

/**
 * One workflow as a row-card: what it is, what sets it off, its steps, how it
 * has been running and its on/off switch. The name is the button that opens
 * the details; its hit area stretches over the whole card.
 */
export function AutomationRow({ view, live, index, onOpen, onToggle }: AutomationRowProps): ReactElement {
  const { automation, series } = view;
  const CategoryIcon = CATEGORY_ICON[automation.category];
  const TriggerIcon = NODE_BY_ID[view.node].icon;
  const paused = !automation.enabled;
  const success = successShare(automation);
  const ran = success !== undefined;
  const trend = useMemo(() => trendOf(series), [series]);
  // Paused, or nothing can run: the facts stay readable but step back.
  const quiet = paused ? "opacity-56" : !live && "opacity-72";

  return (
    <Card
      className={cn(
        "grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-3 p-4 transition-colors duration-150",
        "@[56rem]:items-center @[56rem]:px-5 @[56rem]:py-3.5",
        ROW_GRID,
        HOVER,
        index < 8 && "animate-enter",
      )}
      render={<li />}
      style={index < 8 ? ({ "--i": index } as CSSProperties) : undefined}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-9 items-center justify-center rounded-xl transition-colors duration-200",
          paused ? "border border-dashed text-muted-foreground" : "bg-muted text-foreground",
        )}
      >
        <CategoryIcon className="size-4" />
      </span>

      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <button
            className={cn(
              "min-w-0 truncate text-start font-medium text-sm leading-5 outline-none",
              // The whole card opens the details; the switch sits above this layer.
              "after:absolute after:inset-0 after:rounded-[calc(var(--radius-2xl)-1px)] focus-visible:after:ring-2 focus-visible:after:ring-ring",
              paused && "text-muted-foreground",
            )}
            onClick={() => onOpen(automation.id)}
            type="button"
          >
            {automation.name}
          </button>
          {paused && (
            <ToneBadge className="shrink-0" size="sm" tone="neutral">
              Paused
            </ToneBadge>
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-pretty text-muted-foreground text-xs leading-4 @[56rem]:line-clamp-1">
          {automation.description}
        </p>
      </div>

      <div className="relative z-10 flex h-9 items-center justify-end @[56rem]:order-last">
        <Switch
          aria-label={`${automation.name} workflow`}
          checked={automation.enabled}
          className="relative pointer-coarse:after:absolute pointer-coarse:after:-inset-3"
          onCheckedChange={() => onToggle(automation.id)}
        />
      </div>

      <div className={cn("col-span-2 col-start-2 flex min-w-0 flex-col gap-2 @[56rem]:col-span-1 @[56rem]:col-start-auto", quiet)}>
        <span
          className="inline-flex max-w-full items-center gap-1.5 self-start rounded-md border bg-background px-2 py-0.5 text-muted-foreground text-xs leading-5"
          title={automation.trigger.label}
        >
          <TriggerIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate">{automation.trigger.label}</span>
        </span>
        <StepSequence steps={automation.steps} />
      </div>

      {/* One line under the flow on narrow cards; three grid cells once the row is wide. */}
      <div className="col-span-2 col-start-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 @[56rem]:contents">
        <RowStat className={quiet} label={ran ? "runs · 30 days" : undefined}>
          {ran ? (
            <span className="flex items-center gap-2">
              <span className="nums font-medium text-foreground text-sm">{number(automation.runs30d)}</span>
              {/* Only in the wide row: on a narrow card it would split the number from its label. */}
              <Sparkline
                className="@max-[56rem]:hidden"
                color={paused ? "var(--faint)" : "var(--chart-2)"}
                data={trend}
                height={18}
                strokeWidth={1.25}
                width={44}
              />
            </span>
          ) : (
            <span className="text-muted-foreground text-sm">{automation.lastRunAt ? "No runs" : "Never run"}</span>
          )}
        </RowStat>
        <RowStat className={cn(quiet, !ran && "@max-[56rem]:hidden")} label="success">
          <span className={cn("nums text-sm", ran ? "font-medium text-foreground" : "text-muted-foreground")}>
            {success === undefined ? "—" : formatSuccess(success)}
          </span>
        </RowStat>
        <RowStat className={cn(quiet, !automation.lastRunAt && "@max-[56rem]:hidden")} label="last run">
          {automation.lastRunAt ? (
            <time className="nums text-foreground text-sm" dateTime={automation.lastRunAt}>
              {relativeTime(automation.lastRunAt)}
            </time>
          ) : (
            <span className="text-muted-foreground text-sm">—</span>
          )}
        </RowStat>
      </div>
    </Card>
  );
}

/** Value and label side by side on a narrow card, stacked in a wide row. */
function RowStat({ label, children, className }: { label?: string; children: ReactNode; className?: string | false }): ReactElement {
  return (
    <div className={cn("flex min-w-0 items-baseline gap-1.5 @[56rem]:flex-col @[56rem]:items-start @[56rem]:gap-0.5", className)}>
      {children}
      {label && <span className="whitespace-nowrap text-muted-foreground text-xs leading-4">{label}</span>}
    </div>
  );
}

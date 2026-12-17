import { CheckIcon, PencilIcon } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { GhlChip, SyncedHint } from "@/components/shared/ghl";
import { MoneyInput } from "@/components/shared/inputs";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { PIPELINE_STAGES, STAGE_BY_ID } from "@/data/pipeline";
import { money, percent, plural, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useWorkspaceActions } from "@/store";
import type { Lead } from "@/types";
import { daysInStage, isOpenStage } from "../lib/selectors";
import { usePipelineCommands } from "../pipeline-commands";

const STEPS = PIPELINE_STAGES.filter((stage) => stage.id !== "lost");

/** The deal size, edited in place: click, type, Enter (or click away) saves, Escape keeps the old value. */
function ValueEditor({ lead }: { lead: Lead }): ReactElement {
  const actions = useWorkspaceActions();
  const [draft, setDraft] = useState<number | undefined | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  const editing = draft !== null;

  useEffect(() => {
    if (editing) editor.current?.querySelector("input")?.focus();
  }, [editing]);

  const save = (): void => {
    if (draft !== null && draft !== undefined && Math.round(draft) !== lead.value) {
      actions.updateLead(lead.id, { value: Math.round(draft) });
    }
    setDraft(null);
  };

  if (!editing) {
    return (
      <button
        aria-label={`Value ${money(lead.value)} — edit`}
        className="group -mx-1.5 inline-flex items-center gap-2 rounded-lg px-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        data-testid="lead-value"
        onClick={() => setDraft(lead.value)}
        type="button"
      >
        <span className="nums font-semibold text-2xl tracking-tight sm:text-3xl">{money(lead.value)}</span>
        <PencilIcon
          aria-hidden="true"
          className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-72"
        />
      </button>
    );
  }

  return (
    <div
      className="flex items-center gap-2"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          save();
        } else if (event.key === "Escape") {
          event.stopPropagation();
          setDraft(null);
        }
      }}
      ref={editor}
    >
      <MoneyInput aria-invalid={draft === undefined} cents={false} className="w-40" onChange={setDraft} value={draft} />
      <Tooltip>
        <TooltipTrigger render={<Button aria-label="Save value" onClick={save} size="icon" variant="outline" />}>
          <CheckIcon />
        </TooltipTrigger>
        <TooltipPopup>Save · Enter</TooltipPopup>
      </Tooltip>
    </div>
  );
}

/** Six steps from New lead to Won; click one to move the lead there. Lost greys the bar out. */
function StageStepper({ lead, now }: { lead: Lead; now: number }): ReactElement {
  const commands = usePipelineCommands();
  const lost = lead.stage === "lost";
  const current = STEPS.findIndex((stage) => stage.id === lead.stage);
  const fill = lost ? "bg-muted-foreground/32" : STAGE_BY_ID[lead.stage].dot;
  const days = daysInStage(lead, now);
  const stage = STAGE_BY_ID[lead.stage];

  const when = days === 0 ? "today" : "yesterday";
  const age =
    days >= 2
      ? `In ${stage.name} for ${plural(days, "day")}`
      : lead.stage === "new"
        ? `Came in ${when}`
        : `Moved to ${stage.name} ${when}`;
  const status = isOpenStage(lead.stage)
    ? `${age} · ${percent(stage.probability)} odds of closing`
    : lost
      ? `Lost ${shortDate(lead.stageEnteredAt)}${lead.lostReason ? ` — ${lead.lostReason}` : ""}`
      : `Won ${shortDate(lead.stageEnteredAt)}`;

  return (
    <div className="flex flex-col gap-2">
      <ol aria-label="Pipeline stage" className="grid grid-cols-6 gap-1" data-testid="stage-stepper">
        {STEPS.map((step, index) => {
          const isCurrent = step.id === lead.stage;
          const reached = !lost && index <= current;
          return (
            <li className="min-w-0" key={step.id}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      aria-current={isCurrent ? "step" : undefined}
                      aria-label={isCurrent ? `${step.name}, current stage` : `Move to ${step.name}`}
                      className="group relative flex w-full min-w-0 cursor-pointer flex-col gap-1.5 rounded-md py-1 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2"
                      onClick={() => {
                        if (!isCurrent) commands.moveLead(lead.id, step.id);
                      }}
                      type="button"
                    />
                  }
                >
                  <span
                    className={cn(
                      "h-1.5 w-full rounded-full transition-colors duration-300 ease-(--ease-out-quint)",
                      reached ? fill : "bg-muted group-hover:bg-foreground/16",
                    )}
                  />
                  <span
                    className={cn(
                      "truncate text-xs max-sm:hidden",
                      isCurrent ? "font-medium text-foreground" : "text-muted-foreground group-hover:text-foreground",
                    )}
                  >
                    {step.name}
                  </span>
                </TooltipTrigger>
                <TooltipPopup>{isCurrent ? "Current stage" : `Move to ${step.name}`}</TooltipPopup>
              </Tooltip>
            </li>
          );
        })}
      </ol>
      <p className="text-pretty text-muted-foreground text-xs">{status}</p>
    </div>
  );
}

export interface LeadSummaryProps {
  lead: Lead;
  now: number;
  /** Last successful GoHighLevel sync of this opportunity, if any. */
  syncedAt: string | undefined;
}

/** Value, stage and the GoHighLevel opportunity — the top of the lead sheet. */
export function LeadSummary({ lead, now, syncedAt }: LeadSummaryProps): ReactElement {
  return (
    <section aria-label="Deal" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <ValueEditor lead={lead} />
        <div className="flex min-w-0 items-center gap-2">
          <GhlChip>Opportunity</GhlChip>
          <span className="truncate font-mono text-muted-foreground text-xs" title={lead.ghlOpportunityId}>
            {lead.ghlOpportunityId}
          </span>
        </div>
      </div>
      <StageStepper lead={lead} now={now} />
      <SyncedHint at={syncedAt} />
    </section>
  );
}

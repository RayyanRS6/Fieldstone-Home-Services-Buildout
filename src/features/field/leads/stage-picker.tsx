import { CheckIcon } from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { type ReactElement, useId, useState } from "react";
import { FieldSection, useFieldActions } from "@/components/shell/field-screen";
import { OPEN_STAGE_IDS, PIPELINE_STAGES } from "@/data/pipeline";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Lead, LeadStageId, PipelineStage } from "@/types";
import { LostReasonSheet } from "./lost-reason-sheet";

const OPEN_STAGES = PIPELINE_STAGES.filter((stage) => OPEN_STAGE_IDS.includes(stage.id));
const CLOSED_STAGES = PIPELINE_STAGES.filter((stage) => !OPEN_STAGE_IDS.includes(stage.id));

/** The house motion: quick, eased, no bounce. */
const GLIDE = { duration: 0.22, ease: [0.22, 1, 0.36, 1] } as const;

function StageRow({
  stage,
  current,
  detail,
  highlightId,
  onChoose,
}: {
  stage: PipelineStage;
  current: boolean;
  detail: string;
  highlightId: string;
  onChoose: (stageId: LeadStageId) => void;
}): ReactElement {
  return (
    <li>
      <button
        aria-pressed={current}
        className={cn(
          "group/stage relative flex min-h-16 w-full cursor-pointer items-center gap-3.5 rounded-xl px-3 py-2.5 text-left outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]",
          !current && "hover:bg-accent/40 active:bg-accent/60",
        )}
        onClick={() => onChoose(stage.id)}
        type="button"
      >
        {current && (
          <motion.span
            aria-hidden="true"
            className="absolute inset-0 rounded-xl bg-accent ring-1 ring-foreground/8 ring-inset dark:ring-foreground/12"
            layoutId={highlightId}
          />
        )}
        <span
          aria-hidden="true"
          className={cn(
            "relative size-3 shrink-0 rounded-full ring-4 transition-[box-shadow] duration-200",
            stage.dot,
            current ? "ring-background/80 dark:ring-background/40" : "ring-transparent",
          )}
        />
        <span className="relative flex min-w-0 flex-1 flex-col">
          <span className={cn("font-medium text-[15px] leading-5", current ? "text-foreground" : "text-foreground/90")}>
            {stage.name}
          </span>
          <span className="text-pretty text-[13px] text-muted-foreground leading-5">{detail}</span>
        </span>
        <span aria-hidden="true" className="relative flex size-6 shrink-0 items-center justify-center">
          {current && <CheckIcon className="size-5 animate-pop" strokeWidth={2.5} />}
        </span>
      </button>
    </li>
  );
}

/**
 * "Update the lead's stage": the pipeline as big selectable rows, the current
 * one checked. A tap moves the lead (the sync toast confirms); Lost asks why
 * first.
 */
export function StagePicker({ lead, customerName }: { lead: Lead; customerName: string }): ReactElement {
  const actions = useFieldActions();
  const highlightId = `${useId()}-stage`;
  const [lostOpen, setLostOpen] = useState(false);

  const choose = (stageId: LeadStageId): void => {
    if (stageId === lead.stage) return;
    if (stageId === "lost") {
      setLostOpen(true);
      return;
    }
    actions.moveLead(lead.id, stageId);
    // Back from Lost: the old reason no longer applies.
    if (lead.lostReason) actions.updateLead(lead.id, { lostReason: undefined }, { silent: true });
  };

  const markLost = (reason: string): void => {
    actions.moveLead(lead.id, "lost");
    // A lost lead has no next step.
    actions.updateLead(lead.id, { lostReason: reason, nextAction: undefined }, { silent: true });
  };

  const row = (stage: PipelineStage): ReactElement => (
    <StageRow
      current={stage.id === lead.stage}
      detail={stage.id === "lost" && lead.stage === "lost" && lead.lostReason ? lead.lostReason : stage.description}
      highlightId={highlightId}
      key={stage.id}
      onChoose={choose}
      stage={stage}
    />
  );

  return (
    <FieldSection
      action={<span className="nums">Moved {relativeTime(lead.stageEnteredAt).replace(/^Yesterday$/, "yesterday")}</span>}
      title="Stage"
    >
      <MotionConfig reducedMotion="user" transition={GLIDE}>
        <div className="rounded-2xl border bg-card p-1.5 text-card-foreground shadow-xs/5" role="group" aria-label="Pipeline stage">
          <ul className="flex flex-col gap-0.5">{OPEN_STAGES.map(row)}</ul>
          <div className="flex items-center gap-3 px-3 pt-3 pb-1.5">
            <span className="font-medium text-muted-foreground text-xs">Closed</span>
            <span aria-hidden="true" className="h-px flex-1 bg-border" />
          </div>
          <ul className="flex flex-col gap-0.5">{CLOSED_STAGES.map(row)}</ul>
        </div>
      </MotionConfig>
      <LostReasonSheet
        customerName={customerName}
        onConfirm={markLost}
        onOpenChange={setLostOpen}
        open={lostOpen}
      />
    </FieldSection>
  );
}

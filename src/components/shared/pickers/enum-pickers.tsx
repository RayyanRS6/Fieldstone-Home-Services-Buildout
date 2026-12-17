import { Fragment, type ReactElement } from "react";
import { ToneDot } from "@/components/shared/status-badge";
import { Select, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LEAD_SOURCE, PRIORITY } from "@/data/labels";
import { OPEN_STAGE_IDS, PIPELINE_STAGES, STAGE_BY_ID } from "@/data/pipeline";
import { cn } from "@/lib/utils";
import type { LeadSource, LeadStageId, Priority } from "@/types";
import { PickerSelectPopup } from "./parts";

/** Props every enum picker shares. */
interface EnumPickerProps<Value> {
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/* ── pipeline stage ────────────────────────────────────────────────────── */

/** Where won and lost begin: the list gets a divider there. */
const FIRST_CLOSED_STAGE = PIPELINE_STAGES.findIndex((stage) => !OPEN_STAGE_IDS.includes(stage.id));

function StageLabel({ stage }: { stage: LeadStageId }): ReactElement {
  const meta = STAGE_BY_ID[stage];
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", meta.dot)} />
      <span className="truncate">{meta.name}</span>
    </span>
  );
}

export type StagePickerProps = EnumPickerProps<LeadStageId>;

/**
 * Choose a pipeline stage, each with its dot. Open stages come first; won and
 * lost follow a divider.
 *
 * @example
 * <StagePicker id="stage" value={stage} onChange={setStage} />
 */
export function StagePicker({ value, onChange, disabled, className, id }: StagePickerProps): ReactElement {
  return (
    <Select<LeadStageId>
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      value={value}
    >
      <SelectTrigger className={className} id={id}>
        <SelectValue>{(current: LeadStageId) => <StageLabel stage={current} />}</SelectValue>
      </SelectTrigger>
      <PickerSelectPopup>
        {PIPELINE_STAGES.map((stage, index) => (
          <Fragment key={stage.id}>
            {index > 0 && index === FIRST_CLOSED_STAGE && <SelectSeparator />}
            <SelectItem value={stage.id}>
              <StageLabel stage={stage.id} />
            </SelectItem>
          </Fragment>
        ))}
      </PickerSelectPopup>
    </Select>
  );
}

/* ── priority ──────────────────────────────────────────────────────────── */

const PRIORITIES = Object.keys(PRIORITY) as Priority[];

function PriorityLabel({ priority }: { priority: Priority }): ReactElement {
  const meta = PRIORITY[priority];
  return (
    <span className="flex min-w-0 items-center gap-2">
      <ToneDot tone={meta.tone} />
      <span className="truncate">{meta.label}</span>
    </span>
  );
}

export type PriorityPickerProps = EnumPickerProps<Priority>;

/**
 * Choose a priority — low, medium or high, each with its tone dot.
 *
 * @example
 * <PriorityPicker id="priority" value={priority} onChange={setPriority} className="sm:w-40" />
 */
export function PriorityPicker({ value, onChange, disabled, className, id }: PriorityPickerProps): ReactElement {
  return (
    <Select<Priority>
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      value={value}
    >
      <SelectTrigger className={className} id={id}>
        <SelectValue>{(current: Priority) => <PriorityLabel priority={current} />}</SelectValue>
      </SelectTrigger>
      <PickerSelectPopup>
        {PRIORITIES.map((priority) => (
          <SelectItem key={priority} value={priority}>
            <PriorityLabel priority={priority} />
          </SelectItem>
        ))}
      </PickerSelectPopup>
    </Select>
  );
}

/* ── lead source ───────────────────────────────────────────────────────── */

const LEAD_SOURCES = Object.keys(LEAD_SOURCE) as LeadSource[];

export type LeadSourcePickerProps = EnumPickerProps<LeadSource>;

/**
 * Choose where a lead came from.
 *
 * @example
 * <LeadSourcePicker id="source" value={source} onChange={setSource} />
 */
export function LeadSourcePicker({ value, onChange, disabled, className, id }: LeadSourcePickerProps): ReactElement {
  return (
    <Select<LeadSource>
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      value={value}
    >
      <SelectTrigger className={className} id={id}>
        <SelectValue>{(current: LeadSource) => LEAD_SOURCE[current]}</SelectValue>
      </SelectTrigger>
      <PickerSelectPopup>
        {LEAD_SOURCES.map((source) => (
          <SelectItem key={source} value={source}>
            {LEAD_SOURCE[source]}
          </SelectItem>
        ))}
      </PickerSelectPopup>
    </Select>
  );
}

import type { ReactElement } from "react";
import { FieldScreen, FieldSection, useFieldActions } from "@/components/shell/field-screen";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { isOpenStop } from "@/features/field/lib/appointments";
import type { Appointment, Customer } from "@/types";
import { VisitAbout } from "./visit-about";
import { VisitActions } from "./visit-actions";
import { ChecklistCard, ChecklistProgressBar } from "./visit-checklist";
import { VisitClosed } from "./visit-closed";
import { checklistProgress } from "./visit-model";
import { VisitHero } from "./visit-hero";
import { VisitSummary } from "./visit-summary";

/**
 * A visit at a glance: the hero (when, who, where, one-tap hand-offs), what
 * the office knows, the checklist, and — once it is done — what was recorded.
 * The footer moves the visit along its lifecycle.
 */
export function VisitDetails({
  stop,
  customer,
  now,
  onComplete,
  resuming,
}: {
  stop: Appointment;
  customer: Customer | undefined;
  now: number;
  onComplete: () => void;
  resuming: boolean;
}): ReactElement {
  const actions = useFieldActions();
  const open = isOpenStop(stop);
  const closed = stop.status === "cancelled" || stop.status === "no_show";
  const progress = checklistProgress(stop.checklist);

  return (
    <FieldScreen
      back
      footer={open ? <VisitActions onComplete={onComplete} resuming={resuming} stop={stop} /> : undefined}
      title={APPOINTMENT_TYPE[stop.type].label}
    >
      <VisitHero customer={customer} now={now} stop={stop} />
      {closed && <VisitClosed stop={stop} />}
      {stop.status === "completed" && <VisitSummary outcome={stop.outcome} stop={stop} />}
      <VisitAbout customer={customer} stop={stop} />
      <FieldSection
        action={
          !open && progress.total > 0 ? (
            <span className="nums">
              {progress.done} of {progress.total} done
            </span>
          ) : undefined
        }
        title="Checklist"
      >
        {open && progress.total > 0 && <ChecklistProgressBar items={stop.checklist} />}
        <ChecklistCard
          items={stop.checklist}
          onToggle={open ? (itemId) => actions.toggleChecklistItem(stop.id, itemId) : undefined}
        />
      </FieldSection>
    </FieldScreen>
  );
}

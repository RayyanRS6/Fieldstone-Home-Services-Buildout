import { CheckCheckIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactElement } from "react";
import { useFieldActions } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import type { Appointment } from "@/types";
import { ChecklistCard, ChecklistProgressBar } from "../visit-checklist";

/**
 * Step 1 — confirm the checklist. Ticks save as they are made (the office
 * sees them live); unticked items are flagged and kept on the visit as "Not done".
 */
export function ChecklistStep({ stop }: { stop: Appointment }): ReactElement {
  const actions = useFieldActions();
  const open = stop.checklist.filter((item) => !item.done);

  return (
    <div className="flex flex-col gap-4">
      {stop.checklist.length > 0 && <ChecklistProgressBar items={stop.checklist} />}
      {open.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl bg-warning/8 p-3.5 dark:bg-warning/16">
          <p className="flex gap-2 text-pretty text-[15px] text-warning-foreground leading-6">
            <TriangleAlertIcon aria-hidden="true" className="mt-1 size-4 shrink-0" />
            {plural(open.length, "item")} not ticked. Tick {open.length === 1 ? "it" : "them"}, or carry on and the
            office will see {open.length === 1 ? "it" : "them"} as not done.
          </p>
          <Button
            className="h-11 self-start bg-background px-4 text-[15px] sm:h-11 sm:text-[15px]"
            onClick={() => {
              for (const item of open) actions.toggleChecklistItem(stop.id, item.id);
            }}
            variant="outline"
          >
            <CheckCheckIcon aria-hidden="true" />
            Mark all done
          </Button>
        </div>
      )}
      <ChecklistCard flagUnticked items={stop.checklist} onToggle={(itemId) => actions.toggleChecklistItem(stop.id, itemId)} />
    </div>
  );
}

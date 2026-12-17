import { ChevronRightIcon } from "lucide-react";
import type { ReactElement } from "react";
import { plural } from "@/lib/format";
import type { WorkflowStage } from "@/types";

interface WorkflowStripProps {
  moduleName: string;
  stages: WorkflowStage[];
}

/** Read-only: the stages every job of the trade moves through, with the size of each stage's checklist. */
export function WorkflowStrip({ moduleName, stages }: WorkflowStripProps): ReactElement | null {
  if (stages.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 border-t bg-muted/40 px-4 py-4 sm:px-5 dark:bg-muted/24">
      <div>
        <h4 className="font-medium text-sm leading-5">How jobs run</h4>
        <p className="text-pretty text-muted-foreground text-xs">
          Every {moduleName} job moves through these stages. Their checklists become the crew’s tasks in the field app.
        </p>
      </div>
      <ol aria-label={`${moduleName} job stages`} className="flex flex-wrap items-center gap-y-2">
        {stages.map((stage, index) => (
          <li className="inline-flex min-w-0 items-center" key={stage.id}>
            {index > 0 && (
              <ChevronRightIcon aria-hidden="true" className="mx-1 size-3.5 shrink-0 text-muted-foreground/64" />
            )}
            <span className="inline-flex min-w-0 items-center gap-2 rounded-lg border bg-background px-2 py-1 text-xs leading-4 shadow-xs/5 dark:bg-input/32">
              <span className="nums flex size-4 shrink-0 items-center justify-center rounded-full bg-muted font-medium text-[10px] text-muted-foreground">
                {index + 1}
              </span>
              <span className="font-medium">{stage.name}</span>
              {stage.checklist.length > 0 && (
                <span className="nums whitespace-nowrap text-muted-foreground">
                  {plural(stage.checklist.length, "check")}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

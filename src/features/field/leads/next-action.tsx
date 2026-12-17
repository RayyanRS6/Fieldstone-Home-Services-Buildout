import { AlarmClockIcon, CheckIcon, PencilIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { ToneBadge } from "@/components/shared/status-badge";
import { FieldSection, useFieldActions } from "@/components/shell/field-screen";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { longDate } from "@/lib/format";
import type { Lead } from "@/types";
import { dueInfo } from "./lead-model";
import { NextActionSheet } from "./next-action-sheet";

const BUTTON = "h-11 flex-1 text-[15px] sm:h-11 sm:text-[15px]";

/** The lead's next step and when it is due — marked done or changed in two taps. */
export function NextAction({ lead }: { lead: Lead }): ReactElement {
  const actions = useFieldActions();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const next = lead.nextAction;
  const due = next ? dueInfo(next.dueAt, new Date(now)) : undefined;

  return (
    <FieldSection title="Next action">
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
            <AlarmClockIcon aria-hidden="true" className="size-5" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="text-pretty font-medium text-[15px] leading-5">{next ? next.label : "No next step set"}</p>
            <p className="nums text-[13px] text-muted-foreground leading-5">
              {next ? `Due ${longDate(next.dueAt)}` : "Set one so the lead doesn't go cold."}
            </p>
          </div>
          {due && (
            <ToneBadge className="nums shrink-0" tone={due.tone}>
              {due.label}
            </ToneBadge>
          )}
        </div>
        <div className="flex gap-2">
          {next && (
            <Button
              className={BUTTON}
              onClick={() => actions.updateLead(lead.id, { nextAction: undefined })}
              variant="outline"
            >
              <CheckIcon aria-hidden="true" />
              Mark done
            </Button>
          )}
          <Button className={BUTTON} onClick={() => setOpen(true)} variant="outline">
            <PencilIcon aria-hidden="true" />
            {next ? "Change" : "Set next action"}
          </Button>
        </div>
      </div>
      <NextActionSheet
        lead={lead}
        onOpenChange={setOpen}
        onSave={(nextAction) => actions.updateLead(lead.id, { nextAction })}
        open={open}
      />
    </FieldSection>
  );
}

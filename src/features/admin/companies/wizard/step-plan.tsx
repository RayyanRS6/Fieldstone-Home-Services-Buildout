import type { ReactElement } from "react";
import { Switch } from "@/components/ui/switch";
import { PlanCards } from "../plan-cards";
import { TRIAL_DAYS } from "./draft";
import type { StepProps } from "./step-company";

/** Step 2 — the four plans as cards, and whether the account starts on a trial. */
export function StepPlan({ draft, update }: Omit<StepProps, "errors">): ReactElement {
  return (
    <div className="flex flex-col gap-5">
      <PlanCards onChange={(plan) => update({ plan })} value={draft.plan} />
      <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border bg-card p-4">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-sm">Start with a {TRIAL_DAYS}-day free trial</span>
          <span className="text-muted-foreground text-xs leading-4">
            {draft.trial
              ? "Nothing is billed until the trial ends. The account shows as Trial."
              : "Billing starts once onboarding is done. The account shows as Onboarding."}
          </span>
        </span>
        <Switch checked={draft.trial} className="mt-0.5" onCheckedChange={(trial) => update({ trial })} />
      </label>
    </div>
  );
}

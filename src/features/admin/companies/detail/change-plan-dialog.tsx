import { type ReactElement, useState } from "react";
import { Delta } from "@/components/shared/delta";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { companyMrr, PLAN_BY_ID } from "@/data/plans";
import { change, money, plural } from "@/lib/format";
import { notify } from "@/lib/notify";
import { usePlatformStore } from "@/store";
import type { Company, PlanId } from "@/types";
import { PlanCards } from "../plan-cards";

/** Pick another plan; the dialog shows what the move does to the bill and the seats before it happens. */
export function ChangePlanDialog({
  company,
  open,
  onOpenChange,
}: {
  company: Company;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const [plan, setPlan] = useState<PlanId>(company.plan);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPlan(company.plan);
  }

  const before = companyMrr(company.plan, company.modules);
  const after = companyMrr(plan, company.modules);
  const target = PLAN_BY_ID[plan];
  const overSeats = company.seatsUsed > target.seatsIncluded;
  const same = plan === company.plan;

  const confirm = (): void => {
    usePlatformStore.getState().updateCompany(company.id, { plan });
    notify.success(
      `${company.name} moved to ${target.name}`,
      `${money(after)}/mo from today · ${plural(target.seatsIncluded, "seat")} · ${plural(target.modulesIncluded, "industry", "industries")} included`,
    );
    onOpenChange(false);
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-semibold text-lg">Change plan</DialogTitle>
          <DialogDescription>
            {company.name} is on {PLAN_BY_ID[company.plan].name} with{" "}
            {plural(company.modules.length, "industry", "industries")} and {plural(company.seatsUsed, "user")}.
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="@container">
          <PlanCards current={company.plan} onChange={setPlan} value={plan} />
        </DialogPanel>
        <DialogFooter className="items-center sm:justify-between">
          <div className="flex min-w-0 flex-col text-sm max-sm:order-last max-sm:pt-1">
            {same ? (
              <span className="text-muted-foreground">Pick a plan to see the new monthly total.</span>
            ) : (
              <>
                <span className="nums flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground line-through">{money(before)}</span>
                  <span className="font-semibold">{money(after)}/mo</span>
                  <Delta value={change(after, before)} />
                </span>
                <span className={overSeats ? "text-warning-foreground text-xs" : "text-muted-foreground text-xs"}>
                  {overSeats
                    ? `${plural(company.seatsUsed, "user")} but ${target.name} has ${target.seatsIncluded} seats — they keep access; new invites wait for a free seat.`
                    : `${plural(target.seatsIncluded, "seat")} · ${plural(target.modulesIncluded, "industry", "industries")} included`}
                </span>
              </>
            )}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button onClick={() => onOpenChange(false)} variant="outline">
              Cancel
            </Button>
            <Button disabled={same} onClick={confirm}>
              {same ? "Choose a plan" : `Switch to ${target.name}`}
            </Button>
          </div>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

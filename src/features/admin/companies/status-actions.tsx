import { type ReactElement, useCallback } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { companyMrr, PLAN_BY_ID } from "@/data/plans";
import { money } from "@/lib/format";
import { notify } from "@/lib/notify";
import { usePlatformStore, useSwitchCompany } from "@/store";
import type { Company } from "@/types";

/** Open a company's workspace as its owner (switches the session company, then goes to /app). */
export function useOpenWorkspace(): (companyId: string) => void {
  const switchCompany = useSwitchCompany();
  const navigate = useNavigate();
  return useCallback(
    (companyId: string) => {
      switchCompany(companyId);
      void navigate(paths.app.root);
    },
    [navigate, switchCompany],
  );
}

/**
 * Suspend an account for billing or bring a suspended one back — the confirm
 * step for both. A suspension pauses GoHighLevel sync and automations, takes
 * the public estimator offline and stops billing; the team keeps working in
 * the app and its changes queue until the account is reactivated.
 */
export function SuspendDialog({
  company,
  open,
  onOpenChange,
}: {
  company: Company;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const suspended = company.status === "suspended";
  const price = companyMrr(company.plan, company.modules);
  // A connection that was cut (or never made) does not come back with the account: it is reconnected on its own.
  const syncResumes = company.ghl.status === "connected" || company.ghl.status === "degraded";
  const billing = `Billing restarts at ${money(price)}/mo on the ${PLAN_BY_ID[company.plan].name} plan`;

  const confirm = (): void => {
    const { updateCompany } = usePlatformStore.getState();
    if (suspended) {
      updateCompany(company.id, { status: "active" });
      notify.success(
        `${company.name} reactivated`,
        syncResumes
          ? `Billing resumes at ${money(price)}/mo, and sync, automations and the estimator are back on.`
          : `Billing resumes at ${money(price)}/mo and the estimator is back on.`,
      );
    } else {
      updateCompany(company.id, { status: "suspended" });
      notify.success(
        `${company.name} suspended`,
        "Sync, automations and the estimator are paused and billing has stopped. The team's changes queue until you reactivate.",
      );
    }
  };

  return suspended ? (
    <ConfirmDialog
      confirmLabel="Reactivate company"
      description={
        syncResumes
          ? `${billing}, and GoHighLevel sync, automations and the online estimator pick up again.`
          : company.ghl.status === "disconnected"
            ? `${billing} and the online estimator comes back. Reconnect GoHighLevel from its GoHighLevel tab to resume sync and send the queued changes.`
            : `${billing} and the online estimator comes back.`
      }
      onConfirm={confirm}
      onOpenChange={onOpenChange}
      open={open}
      title={`Reactivate ${company.name}?`}
    />
  ) : (
    <ConfirmDialog
      confirmLabel="Suspend company"
      description="GoHighLevel sync and automations pause, the online estimator goes offline and billing stops. The team keeps working in the app, and its changes queue until you reactivate — nothing is deleted."
      destructive
      onConfirm={confirm}
      onOpenChange={onOpenChange}
      open={open}
      title={`Suspend ${company.name}?`}
    />
  );
}

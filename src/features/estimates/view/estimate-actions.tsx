import {
  CheckIcon,
  CopyIcon,
  EllipsisIcon,
  EyeIcon,
  HammerIcon,
  PencilIcon,
  PrinterIcon,
  SendIcon,
  XIcon,
} from "lucide-react";
import { type ReactElement, useState } from "react";
import { Link, useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useWorkspaceActions } from "@/store";
import type { Customer, Estimate, Job } from "@/types";
import { copyLines } from "../lib/lines";

export interface EstimateActionsProps {
  estimate: Estimate;
  customer: Customer | undefined;
  job: Job | undefined;
}

/**
 * What can happen next depends on where the estimate is: a draft gets sent,
 * a sent one gets decided, an accepted one becomes a job. Everything else
 * waits in the overflow menu.
 */
export function EstimateActions({ estimate, customer, job }: EstimateActionsProps): ReactElement {
  const actions = useWorkspaceActions();
  const navigate = useNavigate();
  const [confirmingDecline, setConfirmingDecline] = useState(false);
  const { status } = estimate;
  const awaiting = status === "sent" || status === "viewed";
  const settled = status === "declined" || status === "expired";
  const sendable = estimate.lineItems.some((line) => !line.optional);

  const duplicate = (): void => {
    const copy = actions.addEstimate({
      title: estimate.title,
      customerId: estimate.customerId,
      moduleId: estimate.moduleId,
      lineItems: copyLines(estimate.lineItems),
      discount: estimate.discount,
      taxRate: estimate.taxRate,
      scope: estimate.scope,
      terms: estimate.terms,
    });
    notify.success(`Duplicated as ${copy.number}`, "A new draft with the same lines, scope and terms.");
    navigate(paths.app.estimate(copy.id));
  };

  const convert = (): void => {
    const created = actions.convertEstimateToJob(estimate.id);
    if (created) navigate(paths.app.job(created.id));
  };

  const menu = (
    <Menu>
      <Tooltip>
        <TooltipTrigger
          render={<MenuTrigger render={<Button aria-label="More actions" size="icon" variant="outline" />} />}
        >
          <EllipsisIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipPopup>More actions</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={cn("w-52", MENU_POPUP)}>
        {status === "sent" && (
          <MenuItem onClick={() => actions.setEstimateStatus(estimate.id, "viewed")}>
            <EyeIcon aria-hidden="true" />
            Mark as viewed
          </MenuItem>
        )}
        {awaiting && (
          <MenuItem onClick={() => actions.resendEstimate(estimate.id)}>
            <SendIcon aria-hidden="true" />
            Resend to customer
          </MenuItem>
        )}
        {awaiting && <MenuSeparator />}
        {!settled && (
          <MenuItem onClick={duplicate}>
            <CopyIcon aria-hidden="true" />
            Duplicate as draft
          </MenuItem>
        )}
        {/* The page prints as the proposal alone. Printing waits for the menu to close: window.print() blocks,
            and a still-open menu would print over the proposal. */}
        <MenuItem onClick={() => window.setTimeout(() => window.print(), 250)}>
          <PrinterIcon aria-hidden="true" />
          Print or save as PDF
        </MenuItem>
      </MenuPopup>
    </Menu>
  );

  return (
    <>
      {status === "draft" && (
        <>
          <Button render={<Link to={paths.app.estimateFor({ editId: estimate.id })} />} variant="outline">
            <PencilIcon aria-hidden="true" />
            Edit
          </Button>
          {menu}
          <Button disabled={!sendable} onClick={() => actions.setEstimateStatus(estimate.id, "sent")}>
            <SendIcon aria-hidden="true" />
            Send to customer
          </Button>
        </>
      )}
      {awaiting && (
        <>
          {/* Phones drop the glyphs so the three controls share one row. */}
          <Button className="max-sm:[&_svg]:hidden" onClick={() => setConfirmingDecline(true)} variant="outline">
            <XIcon aria-hidden="true" />
            Mark declined
          </Button>
          {menu}
          <Button className="max-sm:[&_svg]:hidden" onClick={() => actions.setEstimateStatus(estimate.id, "accepted")}>
            <CheckIcon aria-hidden="true" />
            Mark accepted
          </Button>
        </>
      )}
      {status === "accepted" && (
        <>
          {menu}
          {job ? (
            <Button render={<Link to={paths.app.job(job.id)} />}>
              <HammerIcon aria-hidden="true" />
              Open job {job.number}
            </Button>
          ) : (
            <Button onClick={convert}>
              <HammerIcon aria-hidden="true" />
              Convert to job
            </Button>
          )}
        </>
      )}
      {settled && (
        <>
          {menu}
          <Button onClick={duplicate}>
            <CopyIcon aria-hidden="true" />
            Duplicate as draft
          </Button>
        </>
      )}
      <ConfirmDialog
        confirmLabel="Mark declined"
        description={`${customer?.name ?? "The customer"} said no. ${
          estimate.leadId ? "The lead moves to Lost in the pipeline and in GoHighLevel. " : ""
        }You can duplicate the estimate later to quote again.`}
        destructive
        onConfirm={() => actions.setEstimateStatus(estimate.id, "declined")}
        onOpenChange={setConfirmingDecline}
        open={confirmingDecline}
        title={`Mark ${estimate.number} as declined?`}
      />
    </>
  );
}

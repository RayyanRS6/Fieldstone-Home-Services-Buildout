import {
  ArrowRightLeftIcon,
  CalendarPlusIcon,
  EllipsisIcon,
  FilePlus2Icon,
  FileTextIcon,
  MessageSquareIcon,
  PanelRightOpenIcon,
  XCircleIcon,
} from "lucide-react";
import { memo, type ReactElement, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import {
  Menu,
  MenuItem,
  MenuLinkItem,
  MenuPopup,
  MenuSeparator,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { PIPELINE_STAGES } from "@/data/pipeline";
import { cn } from "@/lib/utils";
import type { Lead } from "@/types";
import { usePipelineCommands } from "../pipeline-commands";

export interface LeadCardMenuProps {
  lead: Lead;
  customerName: string;
  /** The slot the button sits in; it stays fully shown while the menu is open. */
  className?: string;
}

/**
 * The card's quiet "…" menu: the same moves as drag and drop for anyone who
 * cannot or would rather not drag (keyboard, phones), plus the next steps.
 */
export const LeadCardMenu = memo(function LeadCardMenu({ lead, customerName, className }: LeadCardMenuProps): ReactElement {
  const commands = usePipelineCommands();
  const [open, setOpen] = useState(false);

  return (
    // The open state lives here, so the slot needs no `:has()` rule (each one makes every DOM change dearer).
    <div className={cn(className, open && "opacity-100")}>
      <Menu onOpenChange={setOpen} open={open}>
        <Tooltip>
          <TooltipTrigger
            render={
              <MenuTrigger
                render={
                  <Button
                    aria-label={`Actions for ${customerName}`}
                    className="text-muted-foreground hover:text-foreground data-popup-open:text-foreground"
                    data-testid="lead-card-menu"
                    size="icon-xs"
                    variant="ghost"
                  />
                }
              />
            }
          >
            <EllipsisIcon />
          </TooltipTrigger>
          <TooltipPopup>Lead actions</TooltipPopup>
        </Tooltip>
        <MenuPopup align="end" className={cn("w-52", MENU_POPUP)}>
          <MenuItem onClick={() => commands.openLead(lead.id)}>
            <PanelRightOpenIcon />
            Open lead
          </MenuItem>
          <MenuLinkItem render={<Link to={paths.app.inboxFor(lead.customerId)} />}>
            <MessageSquareIcon />
            Message customer
          </MenuLinkItem>
          <MenuLinkItem render={<Link to={paths.app.appointmentNew({ type: "site_visit", leadId: lead.id })} />}>
            <CalendarPlusIcon />
            Schedule visit
          </MenuLinkItem>
          {lead.estimateId ? (
            <MenuLinkItem render={<Link to={paths.app.estimate(lead.estimateId)} />}>
              <FileTextIcon />
              Open estimate
            </MenuLinkItem>
          ) : (
            <MenuLinkItem render={<Link to={paths.app.estimateFor({ leadId: lead.id })} />}>
              <FilePlus2Icon />
              Create estimate
            </MenuLinkItem>
          )}
          <MenuSeparator />
          <MenuSub>
            <MenuSubTrigger>
              <ArrowRightLeftIcon className="opacity-80" />
              Move to…
            </MenuSubTrigger>
            <MenuSubPopup className={cn("w-44", MENU_POPUP)}>
              {PIPELINE_STAGES.map((stage) => (
                <MenuItem
                  disabled={stage.id === lead.stage}
                  key={stage.id}
                  onClick={() => commands.moveLead(lead.id, stage.id)}
                >
                  <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", stage.dot)} />
                  <span className="flex-1">{stage.name}</span>
                  {stage.id === lead.stage && <span className="text-muted-foreground text-xs">Current</span>}
                </MenuItem>
              ))}
            </MenuSubPopup>
          </MenuSub>
          {lead.stage !== "lost" && (
            <MenuItem onClick={() => commands.markLost({ leadId: lead.id })} variant="destructive">
              <XCircleIcon />
              Mark lost
            </MenuItem>
          )}
        </MenuPopup>
      </Menu>
    </div>
  );
});

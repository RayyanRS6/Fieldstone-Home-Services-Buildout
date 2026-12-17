import { type ReactElement, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FieldMenuPopup, useFieldActions } from "@/components/shell/field-screen";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { firstName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useFieldMember, useLookups } from "@/store";
import type { Appointment } from "@/types";

interface Reason {
  id: string;
  label: string;
  status: "cancelled" | "no_show";
  title: string;
  confirmLabel: string;
  /** What happens next — `{name}` is the customer's first name. */
  description: string;
}

const REASONS: readonly Reason[] = [
  {
    id: "not_home",
    label: "Customer isn't home",
    status: "no_show",
    title: "Mark as a no-show?",
    confirmLabel: "Mark no-show",
    description: "The visit is closed as a no-show and the office is told, so they can reach {name} and rebook.",
  },
  {
    id: "rebook",
    label: "Customer wants another day",
    status: "cancelled",
    title: "Cancel this visit?",
    confirmLabel: "Cancel visit",
    description: "The visit comes off your schedule and the office calls {name} to find a new time.",
  },
  {
    id: "cancelled",
    label: "Customer cancelled",
    status: "cancelled",
    title: "Cancel this visit?",
    confirmLabel: "Cancel visit",
    description: "The visit comes off your schedule and the office follows up with {name}.",
  },
  {
    id: "cant_get_there",
    label: "I can't get there",
    status: "cancelled",
    title: "Hand this visit back?",
    confirmLabel: "Hand it back",
    description: "Dispatch is told right away so they can send someone else or rebook {name}.",
  },
];

/**
 * "Can't make it" — pick what happened, confirm, and the visit is closed as
 * cancelled or a no-show with the reason as its closing reason. Syncs to GoHighLevel.
 */
export function CantMakeIt({ stop, className }: { stop: Appointment; className?: string }): ReactElement {
  const actions = useFieldActions();
  const member = useFieldMember();
  const lookups = useLookups();
  const customer = lookups.customer(stop.customerId);
  const [reason, setReason] = useState<Reason | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);

  const apply = (): void => {
    if (!reason) return;
    // One change, one sync: the status and why, which the office reads on the appointment.
    actions.setAppointmentStatus(stop.id, reason.status, { closingReason: reason.label });
    if (member.status === "en_route" || member.status === "on_job") actions.updateMember(member.id, { status: "available" });
  };

  return (
    <>
      <Menu>
        <MenuTrigger
          // The trigger's own data-slot replaces the button's, so the action bar's 48px sizing has to be set here.
          className={cn("h-12 text-base sm:h-12 sm:text-base", className)}
          render={<Button variant="outline" />}
        >
          Can't make it
        </MenuTrigger>
        <FieldMenuPopup align="start" className={cn(MENU_POPUP, "w-64")} side="top" sideOffset={8}>
          <MenuGroup>
            <MenuGroupLabel>What happened?</MenuGroupLabel>
            {REASONS.map((option) => (
              <MenuItem
                className="text-[15px]"
                key={option.id}
                onClick={() => {
                  setReason(option);
                  setConfirming(true);
                }}
              >
                {option.label}
              </MenuItem>
            ))}
          </MenuGroup>
        </FieldMenuPopup>
      </Menu>
      <ConfirmDialog
        cancelLabel="Keep visit"
        confirmLabel={reason?.confirmLabel}
        description={reason?.description.replace("{name}", customer ? firstName(customer.name) : "the customer")}
        destructive
        onConfirm={apply}
        onOpenChange={setConfirming}
        open={confirming}
        title={reason?.title ?? "Close this visit?"}
      />
    </>
  );
}

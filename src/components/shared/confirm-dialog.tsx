import type { ReactElement, ReactNode } from "react";
import { usePhoneFramePortal } from "@/components/shared/phone-frame";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The question, in sentence case: "Cancel this job?" */
  title: ReactNode;
  /** What happens next, including anything that syncs to GoHighLevel. */
  description?: ReactNode;
  /** Name the action ("Cancel job"), not "OK". Default "Confirm". */
  confirmLabel?: string;
  /** Default "Cancel". Use "Keep job" style labels when the action itself is a cancellation. */
  cancelLabel?: string;
  /** Red confirm button for deletes and other irreversible actions. */
  destructive?: boolean;
  /** Runs when the user confirms; the dialog closes itself. */
  onConfirm: () => void;
}

/**
 * Asks before an action that is hard to undo. Controlled: keep `open` in state.
 *
 * @example
 * const [confirming, setConfirming] = useState(false);
 * <Button variant="destructive-outline" onClick={() => setConfirming(true)}>Cancel job</Button>
 * <ConfirmDialog
 *   open={confirming}
 *   onOpenChange={setConfirming}
 *   title="Cancel this job?"
 *   description="The crew is notified and the opportunity moves to Lost in GoHighLevel."
 *   confirmLabel="Cancel job"
 *   cancelLabel="Keep job"
 *   destructive
 *   onConfirm={() => actions.cancelJob(job.id)}
 * />
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
}: ConfirmDialogProps): ReactElement {
  // Inside a PhoneFrame the dialog covers the phone's screen, not the browser window (undefined elsewhere = document.body).
  const phoneScreen = usePhoneFramePortal();
  return (
    <AlertDialog onOpenChange={(next) => onOpenChange(next)} open={open}>
      {/* On phones it sticks to the bottom edge; the rounded top matches the ResponsiveSheet drawer. */}
      <AlertDialogPopup className="max-sm:rounded-t-2xl sm:max-w-md" portalProps={{ container: phoneScreen }}>
        <AlertDialogHeader className="gap-1.5">
          <AlertDialogTitle className="font-semibold text-lg leading-6">{title}</AlertDialogTitle>
          {description && <AlertDialogDescription className="text-pretty">{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        {/* Bottom-stuck on phones, so the strip also clears the home indicator. */}
        <AlertDialogFooter className="max-sm:pb-[calc(env(safe-area-inset-bottom,0px)+--spacing(4))]">
          <AlertDialogClose render={<Button variant="ghost" />}>{cancelLabel}</AlertDialogClose>
          <AlertDialogClose
            // Called without the click event, so a handler with optional parameters is safe to pass as is.
            onClick={() => onConfirm()}
            render={<Button variant={destructive ? "destructive" : "default"} />}
          >
            {confirmLabel}
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}

/** Swap the Private Integration Token without pausing the sync: paste → test → save. */
import { type ReactElement, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { notify } from "@/lib/notify";
import { useCurrentCompany, usePlatformStore } from "@/store";
import { TOKEN_CHECKS } from "./constants";
import { useCheckRun, useTimers } from "./hooks";
import { isPlausibleToken, maskedToken, tokenTail } from "./selectors";
import { CheckList, TokenInput, WhereToFind } from "./wizard-steps";

export interface RotateTokenDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RotateTokenDialog({ open, onOpenChange }: RotateTokenDialogProps): ReactElement {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup className="sm:max-w-md">
        <RotateBody onClose={() => onOpenChange(false)} />
      </DialogPopup>
    </Dialog>
  );
}

function RotateBody({ onClose }: { onClose: () => void }): ReactElement {
  const company = useCurrentCompany();
  const updateGhl = usePlatformStore((s) => s.updateGhl);
  const [token, setToken] = useState("");
  const [showError, setShowError] = useState(false);
  const run = useCheckRun(TOKEN_CHECKS.length, company.ghl.avgLatencyMs);
  const { state: runState } = run;
  const schedule = useTimers();

  const error = isPlausibleToken(token)
    ? undefined
    : token.trim()
      ? "That doesn’t look like a whole token — copy it again from GoHighLevel."
      : "Paste the new token.";

  // Save once, a moment after the last tick, so the passing checks are seen.
  const saved = useRef(false);
  useEffect(() => {
    if (runState !== "passed" || saved.current) return;
    saved.current = true;
    schedule(() => {
      const last4 = tokenTail(token);
      updateGhl(company.id, { tokenLast4: last4 });
      notify.success("Token rotated", `Fieldstone now signs in with ${maskedToken(last4)}. Delete the old token in GoHighLevel.`);
      onClose();
    }, 450);
  }, [runState, schedule, token, updateGhl, company.id, onClose]);

  const testing = runState !== "idle";

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (testing) return;
        if (error) {
          setShowError(true);
          return;
        }
        run.start();
      }}
    >
      <DialogHeader>
        <DialogTitle className="font-semibold text-lg leading-6">Rotate token</DialogTitle>
        <DialogDescription>
          Replace {maskedToken(company.ghl.tokenLast4)} with a new Private Integration Token. Syncing carries on while
          you switch.
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        {testing ? (
          <div className="motion-safe:animate-fade-in">
            <CheckList checks={TOKEN_CHECKS} run={run} />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <WhereToFind trail={["Settings", "Private integrations", "Fieldstone", "Rotate and expire later"]}>
              GoHighLevel keeps the old token working for 7 days, so nothing breaks mid-switch.
            </WhereToFind>
            <TokenInput
              autoFocus
              error={showError ? error : undefined}
              onChange={(value) => setToken(value)}
              value={token}
            />
          </div>
        )}
      </DialogPanel>
      <DialogFooter>
        <Button disabled={testing} onClick={onClose} type="button" variant="ghost">
          Cancel
        </Button>
        <Button data-testid="ghl-rotate-save" disabled={testing} type="submit">
          {testing ? "Testing…" : "Test and save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

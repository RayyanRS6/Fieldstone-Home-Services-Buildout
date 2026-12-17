import { type FormEvent, type ReactElement, useState } from "react";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** The reasons an office hears most; anything else goes in the text field. */
const PRESET_REASONS = [
  "Went with another contractor",
  "Price was too high",
  "Decided to wait",
  "Chose a repair instead",
  "No response after follow-ups",
  "Financing fell through",
] as const;

export interface LostReasonDialogProps {
  open: boolean;
  /** "Paul Dalton · Make my bathroom safer" */
  subject: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

/** Asks why a lead was lost before it moves to Lost. Cancelling leaves the lead where it was. */
export function LostReasonDialog({ open, subject, onConfirm, onCancel }: LostReasonDialogProps): ReactElement {
  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      open={open}
    >
      <DialogPopup className="sm:max-w-md" data-testid="lost-reason-dialog">
        {/* Remounted per opening, so every lead starts with a clean answer. */}
        {open && <LostReasonForm onConfirm={onConfirm} subject={subject} />}
      </DialogPopup>
    </Dialog>
  );
}

function LostReasonForm({ subject, onConfirm }: Pick<LostReasonDialogProps, "subject" | "onConfirm">): ReactElement {
  const [preset, setPreset] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const note = details.trim();
  const reason = preset && note ? `${preset} — ${note}` : (preset ?? note);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (reason) onConfirm(reason);
  };

  return (
    <form className="contents" onSubmit={submit}>
      <DialogHeader className="gap-1.5">
        <DialogTitle className="font-semibold text-lg leading-6">Why was this lead lost?</DialogTitle>
        <DialogDescription className="text-pretty">
          {subject}. The reason stays on the lead and the opportunity moves to Lost in GoHighLevel.
        </DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-4">
        <div aria-label="Common reasons" className="flex flex-wrap gap-1.5" role="group">
          {PRESET_REASONS.map((option) => {
            const active = preset === option;
            return (
              <Button
                aria-pressed={active}
                className={cn(
                  "rounded-full before:rounded-full",
                  !active && "text-muted-foreground hover:text-foreground",
                )}
                key={option}
                onClick={() => setPreset(active ? null : option)}
                size="sm"
                variant={active ? "default" : "outline"}
              >
                {option}
              </Button>
            );
          })}
        </div>
        <FormField label="Details" optional>
          <Textarea
            onChange={(event) => setDetails(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && reason) onConfirm(reason);
            }}
            placeholder="What did they say? e.g. went with a cheaper bid from a family friend"
            rows={3}
            value={details}
          />
        </FormField>
      </DialogPanel>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" />}>Keep lead open</DialogClose>
        <Button data-testid="lost-confirm" disabled={!reason} type="submit">
          Mark as lost
        </Button>
      </DialogFooter>
    </form>
  );
}

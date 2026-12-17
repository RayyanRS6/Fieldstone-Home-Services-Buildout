import { CheckIcon, CopyIcon } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { notify } from "@/lib/notify";

const CONFIRM_MS = 1600;

export interface CopyButtonProps {
  value: string;
  /** What is copied, for the tooltip and the accessible name: "Copy phone number". */
  label: string;
  className?: string;
}

/** Copies a value to the clipboard; the icon turns into a check for a moment to confirm. */
export function CopyButton({ value, label, className }: CopyButtonProps): ReactElement {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      notify.warning("Couldn’t copy", "The browser blocked clipboard access. Select the text and copy it instead.");
    }
  };

  const text = copied ? "Copied" : label;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={text}
            className={className}
            onClick={() => void copy()}
            size="icon-xs"
            variant="ghost"
          />
        }
      >
        {copied ? <CheckIcon className="text-success" /> : <CopyIcon />}
      </TooltipTrigger>
      <TooltipPopup>{text}</TooltipPopup>
    </Tooltip>
  );
}

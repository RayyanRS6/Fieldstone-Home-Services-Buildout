import { CheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "@/lib/utils";

interface SavedIndicatorProps {
  /** From `useSavedFlash()`. */
  saved: boolean;
  /**
   * Pin it to the top-right corner of the enclosing card, level with a
   * `SectionCard` title, so it reserves no room in the header while hidden.
   */
  corner?: boolean;
  className?: string;
}

/**
 * The quiet confirmation of an auto-saving card: a check and "Saved" that
 * fade in after a change and out again. Announced politely to screen readers.
 */
export function SavedIndicator({ saved, corner = false, className }: SavedIndicatorProps): ReactElement {
  return (
    <span
      className={cn(
        "inline-flex items-center",
        corner ? "pointer-events-none absolute end-4 top-4 h-5 sm:end-5 sm:top-4.5" : "relative",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex items-center gap-1 whitespace-nowrap font-normal text-muted-foreground text-xs transition-[opacity,translate] duration-200 ease-(--ease-out-quint) motion-reduce:transition-none",
          saved ? "translate-y-0 opacity-100" : "translate-y-0.5 opacity-0",
        )}
      >
        <CheckIcon className="size-3.5 text-success-foreground" />
        Saved
      </span>
      <span aria-live="polite" className="sr-only" role="status">
        {saved ? "Saved" : ""}
      </span>
    </span>
  );
}

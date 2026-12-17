import { StarIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface StarButtonProps {
  starred: boolean;
  onToggle: () => void;
  /** Whose conversation, for the accessible name. */
  name: string;
  size?: "icon-xs" | "icon-sm";
  className?: string;
}

/** Star / unstar a conversation. Filled amber once starred. */
export function StarButton({ starred, onToggle, name, size = "icon-sm", className }: StarButtonProps): ReactElement {
  const label = starred ? "Unstar" : "Star";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={`${label} conversation with ${name}`}
            aria-pressed={starred}
            className={cn("rounded-full before:rounded-full", className)}
            data-testid="inbox-star"
            onClick={onToggle}
            size={size}
            variant="ghost"
          />
        }
      >
        <StarIcon
          aria-hidden="true"
          className={cn(
            "transition-[color,fill,scale] duration-200 ease-(--ease-out-quint)",
            starred ? "fill-warning text-warning" : "text-muted-foreground",
          )}
        />
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

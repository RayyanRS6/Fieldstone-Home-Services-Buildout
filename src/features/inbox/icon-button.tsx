import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";

export interface IconButtonProps extends Omit<ButtonProps, "children" | "aria-label"> {
  /** Accessible name, and the tooltip unless `tooltip` says otherwise. */
  label: string;
  icon: LucideIcon;
  tooltip?: string;
}

/** An icon-only button with its name and a tooltip — every icon action in the inbox. */
export function IconButton({
  label,
  icon: Icon,
  tooltip,
  variant = "ghost",
  size = "icon-sm",
  ...props
}: IconButtonProps): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-label={label} size={size} variant={variant} {...props} />}>
        <Icon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipPopup>{tooltip ?? label}</TooltipPopup>
    </Tooltip>
  );
}

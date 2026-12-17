import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";

export interface IconButtonProps {
  /** Accessible name and tooltip. */
  label: string;
  icon: LucideIcon;
  onClick?: () => void;
  /** In-app destination (built with `paths`). */
  to?: string;
  /** External or protocol link (tel:, maps). */
  href?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}

/** An icon-only button with its tooltip and accessible name, as a button, an in-app link or a plain link. */
export function IconButton({
  label,
  icon: Icon,
  onClick,
  to,
  href,
  variant = "outline",
  size = "icon",
  className,
}: IconButtonProps): ReactElement {
  const render = to ? <Link to={to} /> : href ? <a href={href} /> : undefined;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button aria-label={label} className={className} onClick={onClick} render={render} size={size} variant={variant} />
        }
      >
        <Icon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

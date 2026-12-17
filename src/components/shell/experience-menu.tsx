/**
 * "Switch experience" — every surface of the prototype, so a demo can hop
 * between the admin console, the office, the field app and the estimator.
 *
 * @example
 * // Inside any menu:
 * <MenuPopup><ExperienceMenuGroup /></MenuPopup>
 * // On its own, behind any trigger:
 * <ExperienceMenu trigger={<Button variant="outline">Switch</Button>} />
 */
import { CheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link, useLocation } from "react-router";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuLinkItem,
  MenuPopup,
  type MenuPrimitive,
  MenuTrigger,
} from "@/components/ui/menu";
import { cn } from "@/lib/utils";
import { useCurrentCompany } from "@/store";
import { MENU_POPUP } from "./menu-motion";
import { experienceLinks, isNavActive } from "./nav";

/** The experiences as menu items, the one on screen checked. Needs a surrounding <Menu>. */
export function ExperienceMenuGroup({ label = "Switch experience" }: { label?: string }): ReactElement {
  const { slug } = useCurrentCompany();
  const { pathname } = useLocation();
  return (
    <MenuGroup>
      <MenuGroupLabel>{label}</MenuGroupLabel>
      {experienceLinks(slug).map((item) => {
        const Icon = item.icon;
        // The launcher lives at "/", which every path starts with — it only counts when exact.
        const current = isNavActive({ to: item.to, end: item.to === "/" }, pathname);
        return (
          <MenuLinkItem key={item.title} render={<Link to={item.to} />}>
            <Icon />
            <span className="min-w-0 flex-1 truncate">{item.title}</span>
            {current && <CheckIcon aria-label="Current" className="opacity-100" />}
          </MenuLinkItem>
        );
      })}
    </MenuGroup>
  );
}

export interface ExperienceMenuProps {
  /** The element that opens the menu (a Button, an avatar …). */
  trigger: NonNullable<MenuPrimitive.Trigger.Props["render"]>;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
}

/** A standalone experience switcher behind any trigger — for layouts without a user menu. */
export function ExperienceMenu({ trigger, side = "bottom", align = "end" }: ExperienceMenuProps): ReactElement {
  return (
    <Menu>
      <MenuTrigger render={trigger} />
      <MenuPopup align={align} className={cn("w-56", MENU_POPUP)} side={side}>
        <ExperienceMenuGroup />
      </MenuPopup>
    </Menu>
  );
}

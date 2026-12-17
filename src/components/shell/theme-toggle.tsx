import type { LucideIcon } from "lucide-react";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { type ThemePreference, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { MENU_POPUP } from "./menu-motion";

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

/** Light / Dark / System as radio items — for any MenuPopup or MenuSubPopup. */
export function ThemeRadioItems(): ReactElement {
  const { theme, setTheme } = useTheme();
  return (
    <MenuRadioGroup
      onValueChange={(value: unknown) => {
        const option = THEME_OPTIONS.find((o) => o.value === value);
        if (option) setTheme(option.value);
      }}
      value={theme}
    >
      {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
        <MenuRadioItem closeOnClick key={value} value={value}>
          <span className="flex items-center gap-2">
            <Icon aria-hidden="true" className="size-4 opacity-72" />
            {label}
          </span>
        </MenuRadioItem>
      ))}
    </MenuRadioGroup>
  );
}

/** Top-bar theme button: the sun or moon on screen, a Light / Dark / System menu behind it. */
export function ThemeToggle({ className }: { className?: string }): ReactElement {
  return (
    <Menu>
      <Tooltip>
        <TooltipTrigger
          render={
            <MenuTrigger
              render={<Button aria-label="Theme" className={cn("relative", className)} size="icon" variant="ghost" />}
            />
          }
        >
          <SunIcon className="transition-[scale,rotate] duration-200 ease-(--ease-out-quint) dark:-rotate-90 dark:scale-0" />
          <MoonIcon className="absolute rotate-90 scale-0 transition-[scale,rotate] duration-200 ease-(--ease-out-quint) dark:rotate-0 dark:scale-100" />
        </TooltipTrigger>
        <TooltipPopup side="bottom">Theme</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={cn("w-36", MENU_POPUP)}>
        <ThemeRadioItems />
      </MenuPopup>
    </Menu>
  );
}

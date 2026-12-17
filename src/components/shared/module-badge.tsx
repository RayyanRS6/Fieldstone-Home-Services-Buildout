import type { ReactElement } from "react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { MODULE_BY_ID } from "@/data/modules";
import { cn } from "@/lib/utils";
import type { ModuleId } from "@/types";

export type ModuleSize = "sm" | "md" | "lg";

const ICON_TILE: Record<ModuleSize, string> = {
  sm: "size-6 rounded-md [&_svg]:size-3.5",
  md: "size-8 rounded-lg [&_svg]:size-4",
  lg: "size-10 rounded-xl [&_svg]:size-5",
};

const BADGE_SIZE = { sm: "sm", md: "default", lg: "lg" } as const;

export interface ModuleIconProps {
  moduleId: ModuleId;
  size?: ModuleSize;
  className?: string;
}

/**
 * The module's icon in a soft tinted rounded square — the industry's "logo"
 * in lists, cards and pickers.
 *
 * @example
 * <ModuleIcon moduleId={job.moduleId} />
 * <ModuleIcon moduleId="roofing" size="lg" />
 */
export function ModuleIcon({ moduleId, size = "md", className }: ModuleIconProps): ReactElement {
  const mod = MODULE_BY_ID[moduleId];
  const Icon = mod.icon;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center align-middle",
        mod.tone.bg,
        mod.tone.text,
        ICON_TILE[size],
        className,
      )}
      data-slot="module-icon"
    >
      <Icon />
    </span>
  );
}

export interface ModuleBadgeProps {
  moduleId: ModuleId;
  /** Lead with the module's icon. */
  withIcon?: boolean;
  size?: ModuleSize;
  className?: string;
}

/**
 * Tinted pill with the module's short name ("HVAC", "Roofing").
 *
 * @example
 * <ModuleBadge moduleId={lead.moduleId} />
 * <ModuleBadge moduleId={lead.moduleId} withIcon />
 */
export function ModuleBadge({ moduleId, withIcon = false, size = "md", className }: ModuleBadgeProps): ReactElement {
  const mod = MODULE_BY_ID[moduleId];
  const Icon = mod.icon;
  return (
    <Badge
      // Middle-aligned so it sits on the text line whether or not it starts with an icon.
      className={cn("align-middle", mod.tone.bg, mod.tone.text, className)}
      size={BADGE_SIZE[size]}
      variant="secondary"
    >
      {withIcon && <Icon aria-hidden="true" />}
      {mod.name}
    </Badge>
  );
}

export interface ModuleDotProps {
  moduleId: ModuleId;
  className?: string;
}

/**
 * Small solid dot in the module colour, for legends, calendar events and dense rows.
 *
 * @example
 * <ModuleDot moduleId={appointment.moduleId} />
 */
export function ModuleDot({ moduleId, className }: ModuleDotProps): ReactElement {
  const mod = MODULE_BY_ID[moduleId];
  return (
    <span
      aria-label={mod.name}
      className={cn("inline-block size-2 shrink-0 rounded-full align-middle", mod.tone.solid, className)}
      data-slot="module-dot"
      role="img"
    />
  );
}

export interface ModuleListProps {
  moduleIds: ModuleId[];
  /** Show at most this many badges, then a "+N" chip that lists the rest on hover. */
  max?: number;
  size?: ModuleSize;
  withIcon?: boolean;
  className?: string;
}

/**
 * A row of module badges with "+N" overflow, e.g. a company's activated industries.
 *
 * @example
 * <ModuleList moduleIds={company.modules} max={3} />
 */
export function ModuleList({ moduleIds, max, size = "md", withIcon = false, className }: ModuleListProps): ReactElement {
  const shown = max === undefined ? moduleIds : moduleIds.slice(0, max);
  const hidden = moduleIds.slice(shown.length);
  const hiddenNames = hidden.map((id) => MODULE_BY_ID[id].name).join(", ");

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1 align-middle", className)} data-slot="module-list">
      {shown.map((id) => (
        <ModuleBadge key={id} moduleId={id} size={size} withIcon={withIcon} />
      ))}
      {hidden.length > 0 && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Badge
                aria-label={`${hidden.length} more: ${hiddenNames}`}
                className="align-middle"
                size={BADGE_SIZE[size]}
                variant="outline"
              />
            }
          >
            <span className="nums">+{hidden.length}</span>
          </TooltipTrigger>
          <TooltipPopup>{hiddenNames}</TooltipPopup>
        </Tooltip>
      )}
    </span>
  );
}

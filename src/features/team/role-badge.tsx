import type { ReactElement } from "react";
import { ModuleList } from "@/components/shared/module-badge";
import { Badge } from "@/components/ui/badge";
import { ROLE } from "@/data/labels";
import { cn } from "@/lib/utils";
import { useEnabledModules } from "@/store";
import type { ModuleId, TeamRole } from "@/types";

/** The role as a quiet outline chip — a role is not a status, so it carries no colour. */
export function RoleBadge({ role, className }: { role: TeamRole; className?: string }): ReactElement {
  return (
    <Badge className={cn("align-middle", className)} variant="outline">
      {ROLE[role].label}
    </Badge>
  );
}

/**
 * A person's trades as module badges — only those the company still has, and
 * nothing at all for a single-trade company, where every badge would say the same.
 */
export function MemberSkills({
  skills,
  max,
  className,
}: {
  skills: readonly ModuleId[];
  max?: number;
  className?: string;
}): ReactElement | null {
  const modules = useEnabledModules();
  if (modules.length <= 1) return null;
  const shown = modules.filter((module) => skills.includes(module.id)).map((module) => module.id);
  if (shown.length === 0) return null;
  return <ModuleList className={className} max={max} moduleIds={shown} />;
}

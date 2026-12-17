import { PERMISSION_GROUPS } from "@/data/permissions";
import type { PermissionGroup, PermissionKey, RolePermissions, TeamRole } from "@/types";

/** How much of one product area a role can reach. */
export type Access = "full" | "view" | "partial" | "none";

export const ACCESS_LABEL: Record<Access, string> = {
  full: "Full",
  view: "View",
  partial: "Some",
  none: "No access",
};

/** Column headings: the permission groups, shortened for a compact table. */
export const GROUP_SHORT: Record<string, string> = {
  leads: "Leads",
  estimates: "Estimates",
  jobs: "Jobs",
  schedule: "Schedule",
  finance: "Finance",
  team: "Team",
  settings: "Settings",
};

export interface GroupAccess {
  group: PermissionGroup;
  access: Access;
  /** The labels of the permissions the role has in this group ("View leads", "Edit leads"). */
  granted: string[];
}

export interface RoleSummary {
  role: TeamRole;
  groups: GroupAccess[];
  count: number;
  total: number;
}

function accessIn(group: PermissionGroup, granted: Set<PermissionKey>): Access {
  const have = group.permissions.filter((permission) => granted.has(permission.key));
  if (have.length === 0) return "none";
  if (have.length === group.permissions.length) return "full";
  return have.every((permission) => permission.key.endsWith(".view")) ? "view" : "partial";
}

/** What a role can do, area by area, from the company's own role → permission matrix. */
export function summarizeRole(role: TeamRole, matrix: RolePermissions): RoleSummary {
  const granted = new Set(matrix[role]);
  const groups = PERMISSION_GROUPS.map((group) => ({
    group,
    access: accessIn(group, granted),
    granted: group.permissions.filter((permission) => granted.has(permission.key)).map((permission) => permission.label),
  }));
  const total = PERMISSION_GROUPS.reduce((sum, group) => sum + group.permissions.length, 0);
  const count = PERMISSION_GROUPS.reduce(
    (sum, group) => sum + group.permissions.filter((permission) => granted.has(permission.key)).length,
    0,
  );
  return { role, groups, count, total };
}

/**
 * Role facts the team screens share: display order, who can be invited, who
 * works in the field, the defaults the invite form starts from and how
 * permissions depend on each other.
 */
import type { TeamTab } from "@/app/paths";
import { PERMISSION_KEYS } from "@/data/permissions";
import type { ModuleId, PermissionKey, TeamRole } from "@/types";

/** Most access first — the order of the permission matrix columns and the role filter. */
export const ROLE_ORDER: readonly TeamRole[] = ["owner", "admin", "dispatcher", "sales", "technician"];

/** Every role but the owner: a workspace has exactly one, set when the company is created. */
export const INVITABLE_ROLES: readonly TeamRole[] = ["technician", "sales", "dispatcher", "admin"];

/** People who go out to customers: they carry trade skills, stops and field stats. */
export function isFieldRole(role: TeamRole): boolean {
  return role === "technician" || role === "sales" || role === "owner";
}

/** What the invite form suggests for pay until someone types a rate. */
export const DEFAULT_HOURLY_RATE: Record<TeamRole, number> = {
  owner: 85,
  admin: 34,
  dispatcher: 24,
  sales: 30,
  technician: 32,
};

/** A believable job title when the inviter leaves it empty. */
export function defaultTitle(role: TeamRole, skills: readonly ModuleId[], moduleName: (id: ModuleId) => string): string {
  switch (role) {
    case "technician":
      return skills.length === 1 ? `${moduleName(skills[0])} Technician` : "Service Technician";
    case "sales":
      return "Estimator";
    case "dispatcher":
      return "Dispatcher";
    case "admin":
      return "Office Manager";
    case "owner":
      return "Owner";
  }
}

/* ── Members tab grouping ─────────────────────────────────────────────── */

/** The crew, the people who sell, and the office that runs it all. */
export type RoleGroup = "field" | "sales" | "office";

export const ROLE_GROUP: Record<TeamRole, RoleGroup> = {
  technician: "field",
  sales: "sales",
  owner: "office",
  admin: "office",
  dispatcher: "office",
};

export const ROLE_GROUP_LABEL: Record<RoleGroup, string> = {
  field: "Technicians",
  sales: "Sales",
  office: "Office",
};

export const ROLE_GROUP_ORDER: readonly RoleGroup[] = ["field", "sales", "office"];

/* ── Tabs ─────────────────────────────────────────────────────────────── */

/** Link to a tab with `paths.app.teamTab(tab)`. */
export type { TeamTab };

export const TEAM_TABS: readonly TeamTab[] = ["members", "workload", "performance", "roles"];

export function isTeamTab(value: string | null): value is TeamTab {
  return value !== null && (TEAM_TABS as readonly string[]).includes(value);
}

/* ── Permissions ──────────────────────────────────────────────────────── */

const VIEW_KEYS: readonly PermissionKey[] = PERMISSION_KEYS.filter((key) => key.endsWith(".view"));

const areaOf = (key: PermissionKey): string => key.split(".")[0];

/**
 * Doing anything in an area needs seeing it: "leads.edit" implies
 * "leads.view". The view permission a key depends on, if any.
 */
export function impliedView(key: PermissionKey): PermissionKey | undefined {
  if (key.endsWith(".view")) return undefined;
  return VIEW_KEYS.find((view) => areaOf(view) === areaOf(key));
}

/** The permissions that stop making sense without `key` (its area's edit/assign/manage keys). */
export function dependentsOf(key: PermissionKey): PermissionKey[] {
  if (!key.endsWith(".view")) return [];
  return PERMISSION_KEYS.filter((other) => other !== key && areaOf(other) === areaOf(key));
}

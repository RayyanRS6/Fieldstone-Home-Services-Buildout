import { useMemo } from "react";
import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_KEYS } from "@/data/permissions";
import { useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { PermissionKey, TeamRole } from "@/types";
import { dependentsOf, impliedView, ROLE_ORDER } from "../lib/roles";

export interface PermissionChange {
  role: TeamRole;
  key: PermissionKey;
  /** What the standard setup has. */
  standard: boolean;
}

export interface RolePermissions {
  has: (role: TeamRole, key: PermissionKey) => boolean;
  /** Grants or revokes, keeping the matrix coherent: editing implies viewing, and losing view drops the rest of the area. */
  set: (role: TeamRole, key: PermissionKey, enabled: boolean) => void;
  /** People per role. */
  counts: Record<TeamRole, number>;
  /** Cells that differ from the standard setup. */
  changes: PermissionChange[];
  restoreDefaults: () => void;
}

/** The company's role → permission matrix, read from settings and written through the store. */
export function useRolePermissions(): RolePermissions {
  const settings = useWorkspaceSlice("settings");
  const team = useWorkspaceSlice("team");
  const actions = useWorkspaceActions();
  const matrix = settings.rolePermissions;

  const counts = useMemo(() => {
    const result: Record<TeamRole, number> = { owner: 0, admin: 0, dispatcher: 0, sales: 0, technician: 0 };
    for (const member of team) result[member.role] += 1;
    return result;
  }, [team]);

  const changes = useMemo(
    () =>
      ROLE_ORDER.filter((role) => role !== "owner").flatMap((role) =>
        PERMISSION_KEYS.flatMap((key): PermissionChange[] => {
          const standard = DEFAULT_ROLE_PERMISSIONS[role].includes(key);
          return matrix[role].includes(key) === standard ? [] : [{ role, key, standard }];
        }),
      ),
    [matrix],
  );

  return useMemo(
    () => ({
      has: (role, key) => role === "owner" || matrix[role].includes(key),
      set: (role, key, enabled) => {
        if (role === "owner") return;
        actions.setRolePermission(role, key, enabled);
        if (enabled) {
          const view = impliedView(key);
          if (view && !matrix[role].includes(view)) actions.setRolePermission(role, view, true);
        } else {
          for (const dependent of dependentsOf(key)) {
            if (matrix[role].includes(dependent)) actions.setRolePermission(role, dependent, false);
          }
        }
      },
      counts,
      changes,
      restoreDefaults: () => {
        for (const change of changes) actions.setRolePermission(change.role, change.key, change.standard);
      },
    }),
    [matrix, actions, counts, changes],
  );
}

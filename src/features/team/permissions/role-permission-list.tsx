import { type ReactElement, useId, useState } from "react";
import { FilterChips } from "@/components/shared/toolbar";
import { Switch } from "@/components/ui/switch";
import { ROLE } from "@/data/labels";
import { PERMISSION_GROUPS } from "@/data/permissions";
import type { TeamRole } from "@/types";
import { ROLE_ORDER } from "../lib/roles";
import { useRevealSelected } from "../lib/use-reveal";
import type { RolePermissions } from "./use-role-permissions";

/**
 * The matrix for phones: pick a role, then switch its permissions on and off,
 * grouped by area. Five checkbox columns do not fit a 390px screen.
 */
export function RolePermissionList({ permissions }: { permissions: RolePermissions }): ReactElement {
  const { has, set, counts } = permissions;
  const [role, setRole] = useState<TeamRole>("technician");
  const baseId = useId();
  const chips = useRevealSelected<HTMLDivElement>(role, "[aria-pressed=true]", "[data-slot=filter-chips]");

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex flex-col gap-3 border-b px-4 py-3" ref={chips}>
        <FilterChips
          className="max-sm:-mx-4 max-sm:px-4 max-sm:mask-fade-x"
          onChange={setRole}
          options={ROLE_ORDER.map((value) => ({ value, label: ROLE[value].label, count: counts[value] }))}
          value={role}
        />
        <p className="text-pretty text-muted-foreground text-xs leading-4">
          {role === "owner" ? "The owner always has full access." : ROLE[role].description}
        </p>
      </div>
      {PERMISSION_GROUPS.map((group) => (
        <section aria-label={group.label} key={group.id}>
          <h3 className="border-b bg-muted/56 px-4 py-2 font-medium text-muted-foreground text-xs">{group.label}</h3>
          <ul className="divide-y border-b">
            {group.permissions.map((permission) => {
              const id = `${baseId}-${permission.key}`;
              return (
                <li className="flex items-center gap-4 px-4 py-3" key={permission.key}>
                  <label className="flex min-w-0 flex-1 flex-col" htmlFor={id}>
                    <span className="font-medium text-sm leading-5">{permission.label}</span>
                    <span className="text-pretty text-muted-foreground text-xs leading-4">{permission.description}</span>
                  </label>
                  <Switch
                    checked={has(role, permission.key)}
                    disabled={role === "owner"}
                    id={id}
                    onCheckedChange={(checked) => set(role, permission.key, checked)}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

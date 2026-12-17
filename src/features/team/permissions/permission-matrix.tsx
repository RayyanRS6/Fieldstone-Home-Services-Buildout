import { LockIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { ROLE } from "@/data/labels";
import { PERMISSION_GROUPS } from "@/data/permissions";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ROLE_ORDER } from "../lib/roles";
import type { RolePermissions } from "./use-role-permissions";

/*
 * A native table, not the kit's Table: that one scrolls sideways inside its own
 * container, which would trap the sticky header in the card. This one is laid
 * out to fit (fixed columns, wrapping copy), so the header can stick under the
 * top bar while the page scrolls, and the permission column stays put. A
 * status banner scrolls away with the page, so it is not part of the offset.
 */
const HEAD_CELL = "sticky top-[calc(var(--shell-top)-var(--shell-banner,0px))] z-10 border-b bg-card";
const ROW_HEAD = "sticky left-0 border-b bg-card px-4 py-3 text-left align-top font-normal sm:px-5";

export function PermissionMatrix({ permissions }: { permissions: RolePermissions }): ReactElement {
  const { has, set, counts } = permissions;
  return (
    <table className="w-full table-fixed border-separate border-spacing-0 text-sm [&>tbody:last-child>tr:last-child>*]:border-b-0">
      <caption className="sr-only">Permissions by role</caption>
      <colgroup>
        <col className="w-[34%] xl:w-[40%]" />
        {ROLE_ORDER.map((role) => (
          <col key={role} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <th
            className={cn(HEAD_CELL, "left-0 z-20 px-4 py-3 text-left align-bottom font-medium text-muted-foreground text-xs sm:px-5")}
            scope="col"
          >
            Permission
          </th>
          {ROLE_ORDER.map((role) => (
            <th className={cn(HEAD_CELL, "px-1 py-3 text-center align-bottom")} key={role} scope="col">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <span className="inline-flex cursor-default flex-col items-center gap-0.5 rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                  }
                  tabIndex={0}
                >
                  <span className="flex items-center gap-1 font-semibold text-[13px] leading-5">
                    {ROLE[role].label}
                    {role === "owner" && <LockIcon aria-hidden="true" className="size-3 text-muted-foreground" />}
                  </span>
                  <span className="nums font-normal text-muted-foreground text-xs leading-4">
                    {counts[role] > 0 ? plural(counts[role], "person", "people") : "No one yet"}
                  </span>
                </TooltipTrigger>
                <TooltipPopup className="max-w-56">
                  {role === "owner" ? "The owner always has full access." : ROLE[role].description}
                </TooltipPopup>
              </Tooltip>
            </th>
          ))}
        </tr>
      </thead>
      {PERMISSION_GROUPS.map((group) => (
        <tbody key={group.id}>
          <tr>
            <th
              className="sticky left-0 border-b bg-muted/56 px-4 py-2 text-left font-medium text-muted-foreground text-xs sm:px-5"
              colSpan={ROLE_ORDER.length + 1}
              scope="colgroup"
            >
              {group.label}
            </th>
          </tr>
          {group.permissions.map((permission) => (
            <tr className="group/row" key={permission.key}>
              <th className={cn(ROW_HEAD, "transition-colors group-hover/row:bg-accent/40")} scope="row">
                <span className="block font-medium text-sm leading-5">{permission.label}</span>
                <span className="block text-pretty text-muted-foreground text-xs leading-4">{permission.description}</span>
              </th>
              {ROLE_ORDER.map((role) => (
                <td
                  className="border-b px-1 py-3 text-center align-middle transition-colors group-hover/row:bg-accent/40"
                  key={role}
                >
                  <Checkbox
                    aria-label={`${permission.label} — ${ROLE[role].label}`}
                    checked={has(role, permission.key)}
                    className="relative pointer-coarse:after:absolute pointer-coarse:after:-inset-3"
                    disabled={role === "owner"}
                    onCheckedChange={(checked) => set(role, permission.key, checked)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}

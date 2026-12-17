import type { ReactElement } from "react";
import { paths } from "@/app/paths";
import { SectionCard } from "@/components/shared/section-card";
import { ToneDot } from "@/components/shared/status-badge";
import { ROLE } from "@/data/labels";
import { PERMISSION_GROUPS, PERMISSION_KEYS } from "@/data/permissions";
import { CardLink } from "@/features/dashboard/card-parts";
import { number } from "@/lib/format";
import { useWorkspaceSlice } from "@/store";
import type { TeamMember } from "@/types";
import { accessByGroup } from "../lib/selectors";

const LEVEL = {
  full: { tone: "success", text: "Full access" },
  partial: { tone: "info", text: "" },
  none: { tone: "neutral", text: "No access" },
} as const;

/** What this person's role lets them do, area by area, with a way to the matrix. */
export function AccessSection({ member }: { member: TeamMember }): ReactElement {
  const settings = useWorkspaceSlice("settings");
  const keys = member.role === "owner" ? PERMISSION_KEYS : settings.rolePermissions[member.role];
  const groups = accessByGroup(PERMISSION_GROUPS, keys);

  return (
    <SectionCard
      action={<CardLink to={paths.app.teamTab("roles")}>Permissions</CardLink>}
      description={`${ROLE[member.role].label} role · ${number(keys.length)} of ${number(PERMISSION_KEYS.length)} permissions`}
      title="Access"
    >
      <dl className="flex flex-col gap-3">
        {groups.map(({ group, granted, level }) => (
          <div className="flex min-w-0 items-start gap-2.5" key={group.id}>
            <ToneDot className="mt-1.5 size-1.5" tone={LEVEL[level].tone} />
            <div className="flex min-w-0 flex-1 flex-col">
              <dt className="font-medium text-sm leading-5">{group.label}</dt>
              <dd className="text-pretty text-muted-foreground text-xs leading-4">
                {level === "partial" ? granted.map((permission) => permission.label).join(" · ") : LEVEL[level].text}
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}

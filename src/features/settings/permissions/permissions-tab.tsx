import { ArrowRightIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { AvatarStack } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { ROLE } from "@/data/labels";
import { number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useWorkspaceSlice } from "@/store";
import type { TeamMember, TeamRole } from "@/types";
import { TabBody, TabHeader } from "../shared/tab-header";
import { ACCESS_LABEL, type Access, GROUP_SHORT, type GroupAccess, type RoleSummary, summarizeRole } from "./role-access";

const ROLES = Object.keys(ROLE) as TeamRole[];
const MATRIX_PATH = paths.app.teamTab("roles");

const ACCESS_CLASS: Record<Access, string> = {
  full: "font-medium text-foreground",
  view: "text-muted-foreground",
  partial: "text-muted-foreground",
  none: "text-muted-foreground/56",
};

interface RoleRow extends RoleSummary {
  members: TeamMember[];
}

function AccessCell({ item }: { item: GroupAccess }): ReactElement {
  const text = item.access === "none" ? "—" : ACCESS_LABEL[item.access];
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            aria-label={`${item.group.label}: ${item.access === "none" ? "no access" : item.granted.join(", ")}`}
            className={cn("cursor-default text-sm", ACCESS_CLASS[item.access])}
            tabIndex={0}
          />
        }
      >
        {text}
      </TooltipTrigger>
      <TooltipPopup>{item.access === "none" ? `No ${item.group.label.toLowerCase()} access` : item.granted.join(" · ")}</TooltipPopup>
    </Tooltip>
  );
}

const headcount = (members: TeamMember[]): string =>
  members.length === 0 ? "No one yet" : plural(members.length, "person", "people");

function RoleCell({ row }: { row: RoleRow }): ReactElement {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="font-medium">{ROLE[row.role].label}</span>
          <span className="nums text-muted-foreground text-xs">{headcount(row.members)}</span>
        </div>
        <div className="text-pretty text-muted-foreground text-xs leading-4">{ROLE[row.role].description}</div>
      </div>
      {row.members.length > 0 && <AvatarStack className="@max-[50rem]:hidden" max={3} people={row.members} size="sm" />}
    </div>
  );
}

/** Phones: the role, then what it can reach as a two-column list. */
function RoleCard({ row }: { row: RoleRow }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium text-sm">{ROLE[row.role].label}</div>
          <div className="text-muted-foreground text-xs">{ROLE[row.role].description}</div>
        </div>
        <span className="nums shrink-0 text-muted-foreground text-xs">{headcount(row.members)}</span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        {row.groups.map((item) => (
          <div className="flex items-baseline justify-between gap-2" key={item.group.id}>
            <dt className="text-muted-foreground">{GROUP_SHORT[item.group.id] ?? item.group.label}</dt>
            <dd className={ACCESS_CLASS[item.access]}>{item.access === "none" ? "—" : ACCESS_LABEL[item.access]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function PermissionsTab(): ReactElement {
  const settings = useWorkspaceSlice("settings");
  const team = useWorkspaceSlice("team");

  const rows = useMemo<RoleRow[]>(
    () =>
      ROLES.map((role) => ({
        ...summarizeRole(role, settings.rolePermissions),
        members: team.filter((member) => member.role === role),
      })),
    [settings.rolePermissions, team],
  );

  const columns = useMemo<DataTableColumn<RoleRow>[]>(() => {
    const groups = rows[0]?.groups ?? [];
    return [
      // max-w-0 lets the column give way to the access columns; the description wraps instead.
      // min-w-40: with all seven areas the table must still fit a 650px card (a 700px tablet window).
      { id: "role", header: "Role", className: "w-full min-w-40 max-w-0", cell: (row) => <RoleCell row={row} /> },
      ...groups.map(
        (item, index): DataTableColumn<RoleRow> => ({
          id: item.group.id,
          header: GROUP_SHORT[item.group.id] ?? item.group.label,
          align: "center",
          cell: (row) => <AccessCell item={row.groups[index]} />,
        }),
      ),
    ];
  }, [rows]);

  return (
    <TabBody>
      <TabHeader
        actions={
          <Button render={<Link to={MATRIX_PATH} />} variant="outline">
            Edit permissions
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        }
        description="What each role can reach, area by area. The full matrix — every permission for every role — lives in Team."
        title="Roles & permissions"
      />
      <SectionCard
        description={`${plural(team.length, "person", "people")} across ${number(ROLES.length)} roles`}
        flush
        footer="Full: everything in the area · View: can look but not change · Some: part of it. Point at an answer to see the exact permissions."
        title="Access by role"
      >
        <div className="@container min-w-0">
          <DataTable columns={columns} getRowId={(row) => row.role} mobileCard={(row) => <RoleCard row={row} />} rows={rows} />
        </div>
      </SectionCard>
    </TabBody>
  );
}

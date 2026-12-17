import { CrownIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link } from "react-router";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleList } from "@/components/shared/module-badge";
import { PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { MemberStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE } from "@/data/labels";
import { PLAN_BY_ID, PLANS } from "@/data/plans";
import { number, plural, shortDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { createWorkspaceActions, useWorkspaceFor } from "@/store";
import type { Company, TeamMember, TeamRole } from "@/types";
import { companyTabHref, possessive } from "../metrics";
import { ASSIGNABLE_ROLES, InviteUserSheet } from "./invite-user-sheet";

function isAssignable(value: unknown): value is TeamRole {
  return ASSIGNABLE_ROLES.some((role) => role === value);
}

function RoleSelect({ company, member }: { company: Company; member: TeamMember }): ReactElement {
  if (member.role === "owner") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        <CrownIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
        Owner
      </span>
    );
  }
  return (
    <Select
      onValueChange={(next) => {
        if (!isAssignable(next) || next === member.role) return;
        createWorkspaceActions(company.id).updateMember(member.id, { role: next });
        notify.success("Role updated", `${member.name} is now ${ROLE[next].label} — ${ROLE[next].description.toLowerCase()}.`);
      }}
      value={member.role}
    >
      <SelectTrigger aria-label={`Role for ${member.name}`} className="w-36 min-w-0" size="sm">
        <SelectValue>{() => ROLE[member.role].label}</SelectValue>
      </SelectTrigger>
      <SelectPopup alignItemWithTrigger={false}>
        {ASSIGNABLE_ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            <span className="flex flex-col">
              <span>{ROLE[role].label}</span>
              <span className="text-muted-foreground text-xs">{ROLE[role].description}</span>
            </span>
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

/** Seats against the plan, the team with their roles, and inviting someone new. */
export function UsersTab({ company }: { company: Company }): ReactElement {
  const ws = useWorkspaceFor(company.id);
  const [inviting, setInviting] = useState(false);
  const team = ws?.team ?? [];
  const full = company.seatsUsed >= company.seatLimit;
  const multiModule = company.modules.length > 1;
  const nextPlan = PLANS.find((plan) => plan.seatsIncluded > PLAN_BY_ID[company.plan].seatsIncluded);
  const ratio = company.seatLimit > 0 ? company.seatsUsed / company.seatLimit : 0;

  const columns = useMemo<DataTableColumn<TeamMember>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        cell: (member) => <PersonCell hue={member.hue} initials={member.initials} name={member.name} secondary={member.email} />,
        sortValue: (member) => member.name,
        // Takes whatever the nowrap columns leave; `max-w-0` lets a long email truncate instead of pushing.
        className: "max-w-0 w-full min-w-48",
      },
      {
        id: "role",
        header: "Role",
        cell: (member) => <RoleSelect company={company} member={member} />,
        sortValue: (member) => Object.keys(ROLE).indexOf(member.role),
      },
      { id: "title", header: "Title", cell: (member) => <span className="text-sm">{member.title}</span>, hideBelow: "xl" },
      ...(multiModule
        ? [
            {
              id: "skills",
              header: "Skills",
              cell: (member: TeamMember) =>
                member.skills.length > 0 ? (
                  <ModuleList className="flex-nowrap" max={2} moduleIds={member.skills} size="sm" />
                ) : (
                  <span className="text-muted-foreground text-xs">Office</span>
                ),
              // From 1400px, so names and emails keep their room on a laptop.
              className: "max-[87.5rem]:hidden",
            },
          ]
        : []),
      {
        id: "status",
        header: "Status",
        cell: (member) => <MemberStatusBadge status={member.status} />,
        hideBelow: "md",
      },
      {
        id: "joined",
        header: "Joined",
        cell: (member) => <span className="nums text-muted-foreground text-sm">{shortDate(member.joinedAt)}</span>,
        sortValue: (member) => member.joinedAt,
        align: "right",
        hideBelow: "md",
      },
    ],
    [company, multiModule],
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionCard contentClassName="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between" title="Seats">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="nums text-sm">
            <span className="font-semibold text-2xl tracking-tight">{number(company.seatsUsed)}</span>
            <span className="text-muted-foreground"> of {plural(company.seatLimit, "seat")} on {PLAN_BY_ID[company.plan].name}</span>
          </p>
          <Meter aria-label={`${company.seatsUsed} of ${company.seatLimit} seats used`} className="max-w-md" max={Math.max(company.seatLimit, company.seatsUsed, 1)} value={company.seatsUsed}>
            <MeterTrack className="h-2 rounded-full bg-muted">
              <MeterIndicator className={cn("rounded-full", ratio >= 1 ? "bg-warning" : "bg-foreground/72")} />
            </MeterTrack>
          </Meter>
          {full && (
            <p className="text-pretty text-muted-foreground text-xs">
              {company.seatsUsed > company.seatLimit
                ? `${plural(company.seatsUsed - company.seatLimit, "user")} over the ${PLAN_BY_ID[company.plan].name} allowance — they keep access.`
                : "Every seat is taken."}{" "}
              {nextPlan ? (
                <>
                  <Link className="font-medium text-foreground underline-offset-4 hover:underline" to={companyTabHref(company.id, "billing")}>
                    Move to {nextPlan.name}
                  </Link>{" "}
                  for {plural(nextPlan.seatsIncluded, "seat")} before inviting anyone else.
                </>
              ) : (
                "Contact their success manager to add seats."
              )}
            </p>
          )}
        </div>
        <Button className="self-start sm:self-center" disabled={full || !ws} onClick={() => setInviting(true)} variant="outline">
          <UserPlusIcon aria-hidden="true" />
          Invite user
        </Button>
      </SectionCard>

      <SectionCard description={`${plural(team.length, "person", "people")} in ${possessive(company.name)} workspace`} flush title="Team">
        <DataTable
          columns={columns}
          empty={<EmptyState compact description="Invite the owner's team to get them started." icon={UsersIcon} title="Nobody here yet" />}
          getRowId={(member) => member.id}
          initialSort={{ id: "role", direction: "asc" }}
          mobileCard={(member) => (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <PersonCell hue={member.hue} initials={member.initials} name={member.name} secondary={member.title} wrap />
              </div>
              <RoleSelect company={company} member={member} />
            </div>
          )}
          rows={team}
        />
      </SectionCard>

      <InviteUserSheet company={company} onOpenChange={setInviting} open={inviting} />
    </div>
  );
}

import { UserPlusIcon, UsersRoundIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { useSearchParams } from "react-router";
import { Page, PageHeader } from "@/components/shared/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { number, plural } from "@/lib/format";
import { useCurrentCompany, useWorkspaceSlice } from "@/store";
import { isTeamTab, type TeamTab } from "./lib/roles";
import { useRevealSelected } from "./lib/use-reveal";
import { useRoster, useTeamClock } from "./lib/use-team";
import { MembersTab, type MembersView } from "./members/members-tab";
import { PerformanceTab } from "./performance/performance-tab";
import { PermissionsTab } from "./permissions/permissions-tab";
import { SeatUsage, seatsOf } from "./seat-usage";
import { InviteMemberSheet } from "./sheets/invite-member-sheet";
import { WorkloadTab } from "./workload/workload-tab";

const TAB_LABEL: Record<TeamTab, string> = {
  members: "Members",
  workload: "Workload",
  performance: "Performance",
  roles: "Roles & permissions",
};

const TAB_PARAM = "tab";

export default function TeamPage(): ReactElement {
  const company = useCurrentCompany();
  const team = useWorkspaceSlice("team");
  const now = useTeamClock();
  const roster = useRoster(now);
  const [params, setParams] = useSearchParams();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [membersView, setMembersView] = useState<MembersView>("cards");
  // Bumped after an invite, so the members list drops its filters and shows the new face.
  const [listKey, setListKey] = useState(0);

  const requested = params.get(TAB_PARAM);
  const tab: TeamTab = isTeamTab(requested) ? requested : "members";
  const tabStrip = useRevealSelected<HTMLDivElement>(tab, "[data-active]");
  const selectTab = (next: TeamTab): void => {
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === "members") updated.delete(TAB_PARAM);
        else updated.set(TAB_PARAM, next);
        return updated;
      },
      { replace: true },
    );
  };

  const seats = seatsOf(company);
  const technicians = team.filter((member) => member.role === "technician").length;
  const working = team.filter((member) => member.status === "on_job" || member.status === "en_route").length;
  const description = [
    plural(team.length, "person", "people"),
    technicians > 0 ? plural(technicians, "technician") : "no technicians yet",
    working > 0 ? `${number(working)} on jobs right now` : "no one on a job right now",
  ].join(" · ");

  const inviteButton = (
    <Button disabled={seats.full} onClick={() => setInviteOpen(true)}>
      <UserPlusIcon aria-hidden="true" />
      Invite member
    </Button>
  );

  return (
    <>
      <Page>
        <PageHeader
          actions={
            <>
              <SeatUsage className="me-2" seats={seats} />
              {seats.full ? (
                <Tooltip>
                  {/* A disabled button gets no pointer events, so the tooltip hangs on a wrapper. */}
                  <TooltipTrigger render={<span className="inline-flex" />}>{inviteButton}</TooltipTrigger>
                  <TooltipPopup>All {number(seats.limit)} seats are in use</TooltipPopup>
                </Tooltip>
              ) : (
                inviteButton
              )}
            </>
          }
          description={description}
          title="Team"
        />

        {seats.full && (
          <Alert variant="warning">
            <UsersRoundIcon aria-hidden="true" />
            <AlertTitle>Every seat on your {seats.planName} plan is taken</AlertTitle>
            <AlertDescription>
              {plural(seats.limit, "seat")} are in use, the owner’s included. To invite someone new, move up a plan
              or free a seat for them.
            </AlertDescription>
          </Alert>
        )}

        <Tabs className="min-w-0 gap-6" onValueChange={(value: TeamTab) => selectTab(value)} value={tab}>
          <div className="no-scrollbar max-sm:mask-fade-x -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" ref={tabStrip}>
            <TabsList className="w-max min-w-full justify-start border-b" variant="underline">
              {(Object.keys(TAB_LABEL) as TeamTab[]).map((value) => (
                <TabsTab className="grow-0 px-3" key={value} value={value}>
                  {TAB_LABEL[value]}
                  {value === "members" && (
                    <span className="nums font-normal text-muted-foreground text-xs">{number(team.length)}</span>
                  )}
                </TabsTab>
              ))}
            </TabsList>
          </div>
          <TabsPanel value="members">
            <MembersTab
              canInvite={!seats.full}
              key={listKey}
              onInvite={() => setInviteOpen(true)}
              onViewChange={setMembersView}
              roster={roster}
              view={membersView}
            />
          </TabsPanel>
          <TabsPanel value="workload">
            <WorkloadTab now={now} roster={roster} />
          </TabsPanel>
          <TabsPanel value="performance">
            <PerformanceTab now={now} />
          </TabsPanel>
          <TabsPanel value="roles">
            <PermissionsTab />
          </TabsPanel>
        </Tabs>
      </Page>
      <InviteMemberSheet
        onInvited={() => {
          setListKey((key) => key + 1);
          selectTab("members");
        }}
        onOpenChange={setInviteOpen}
        open={inviteOpen}
      />
    </>
  );
}

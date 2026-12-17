import { startOfDay } from "date-fns";
import { UserRoundSearchIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Page } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { useCrumb } from "@/components/shell/crumbs";
import { Button } from "@/components/ui/button";
import { PERMISSION_KEYS } from "@/data/permissions";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { TeamMember } from "@/types";
import { isFieldRole } from "./lib/roles";
import { activeJobsFor, isOpenLead, memberDay } from "./lib/selectors";
import { useMemberAppointments, useSellerStats, useTeamClock } from "./lib/use-team";
import { AccessSection } from "./profile/access-section";
import { ActivitySection } from "./profile/activity-section";
import { PerformanceSection } from "./profile/performance-section";
import { ProfileHeader } from "./profile/profile-header";
import { ProfileStats, profileStats } from "./profile/profile-stats";
import { ScheduleEmptySection, TodaySection, UpcomingSection } from "./profile/schedule-sections";
import { ActiveJobsSection, OpenLeadsSection } from "./profile/work-sections";
import { EditMemberSheet } from "./sheets/edit-member-sheet";

const DAY = 86_400_000;
const WEEK = 7 * DAY;

export default function MemberPage(): ReactElement {
  const { memberId } = useParams();
  const member = useLookups().member(memberId);
  useCrumb(member?.name);
  return member ? <MemberProfile member={member} /> : <MemberNotFound />;
}

function MemberNotFound(): ReactElement {
  return (
    <Page width="narrow">
      <SectionCard className="mt-6">
        <EmptyState
          action={<Button render={<Link to={paths.app.team} />}>Back to team</Button>}
          description="They may have left the team, or the link belongs to another company’s workspace."
          icon={UserRoundSearchIcon}
          title="We couldn’t find this person"
        />
      </SectionCard>
    </Page>
  );
}

function MemberProfile({ member }: { member: TeamMember }): ReactElement {
  const now = useTeamClock();
  const jobs = useWorkspaceSlice("jobs");
  const leads = useWorkspaceSlice("leads");
  const activity = useWorkspaceSlice("activity");
  const settings = useWorkspaceSlice("settings");
  const appointments = useMemberAppointments(member);
  const sellers = useSellerStats(now);
  const [editing, setEditing] = useState(false);

  const day = startOfDay(now).getTime();
  const today = useMemo(() => memberDay(appointments, new Date(day)), [appointments, day]);
  const hasUpcoming = useMemo(() => {
    const from = day + DAY;
    return appointments.some((stop) => {
      const at = Date.parse(stop.start);
      return at >= from && at < from + 7 * DAY;
    });
  }, [appointments, day]);
  const activeJobs = useMemo(() => activeJobsFor(jobs, member.id), [jobs, member.id]);
  const openLeads = useMemo(
    () => leads.filter((lead) => lead.ownerId === member.id && isOpenLead(lead)),
    [leads, member.id],
  );
  const seller = sellers.find((row) => row.member.id === member.id);
  const actionsThisWeek = useMemo(
    () => activity.filter((item) => item.actorId === member.id && Date.parse(item.at) >= day - WEEK).length,
    [activity, member.id, day],
  );
  const permissionCount = member.role === "owner" ? PERMISSION_KEYS.length : settings.rolePermissions[member.role].length;

  const field = isFieldRole(member.role) || appointments.length > 0;
  const showJobs = member.role === "technician" || activeJobs.length > 0;
  const showLeads = !showJobs && (member.role === "sales" || member.role === "owner" || openLeads.length > 0);

  const stats = profileStats({ member, seller, actionsThisWeek, permissionCount, now });

  return (
    <>
      <Page>
        <ProfileHeader member={member} onEdit={() => setEditing(true)} />
        <ProfileStats items={stats} />
        {field ? (
          <div className="grid min-w-0 gap-4 lg:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
              {today.stops.length === 0 && !hasUpcoming ? (
                <ScheduleEmptySection member={member} />
              ) : (
                <>
                  <TodaySection day={today} member={member} />
                  <UpcomingSection appointments={appointments} member={member} now={now} />
                </>
              )}
              {showJobs && <ActiveJobsSection jobs={activeJobs} member={member} />}
              {showLeads && <OpenLeadsSection leads={openLeads} member={member} />}
              <ActivitySection member={member} />
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <PerformanceSection appointments={appointments} member={member} now={now} />
              <AccessSection member={member} />
            </div>
          </div>
        ) : (
          <div className="grid min-w-0 gap-4 lg:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
              <ActivitySection member={member} />
              {openLeads.length > 0 && <OpenLeadsSection leads={openLeads} member={member} />}
            </div>
            <AccessSection member={member} />
          </div>
        )}
      </Page>
      <EditMemberSheet member={member} onOpenChange={setEditing} open={editing} />
    </>
  );
}

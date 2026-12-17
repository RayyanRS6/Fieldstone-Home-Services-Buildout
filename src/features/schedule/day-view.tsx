import { CalendarClockIcon, UsersIcon } from "lucide-react";
import { type ReactElement, useCallback } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { Appointment, TeamMember } from "@/types";
import { DayBoard } from "./day-board";
import { MemberSwitcher } from "./member-switcher";
import { type BoardMove, moveChanges } from "./use-board-drag";

/** Saves a drop on the board (the board calls it a painted frame after the drop, once the block shows landed). */
function useBoardMove(): (move: BoardMove) => void {
  const actions = useWorkspaceActions();
  return useCallback((move: BoardMove) => actions.updateAppointment(move.appointment.id, moveChanges(move)), [actions]);
}

export interface DayViewProps {
  date: Date;
  isToday: boolean;
  isMobile: boolean;
  /** The day's appointments (filtered). */
  appointments: readonly Appointment[];
  /** Board columns. */
  members: readonly TeamMember[];
  /** A team filter chose the columns (see `DayBoard`). */
  memberFiltered: boolean;
  /** Anyone who goes out on calls at all — none means the company has no field team yet. */
  people: readonly TeamMember[];
  stopsByMember: ReadonlyMap<string, number>;
  /** Phones show one person at a time. */
  phoneMemberId: string | undefined;
  onPhoneMemberChange: (memberId: string) => void;
  highlightId: string | undefined;
  onOpen: (appointmentId: string) => void;
}

/** The Day view: the dispatch board in its card, a person switcher above it on phones, and its empty states. */
export function DayView({
  date,
  isToday,
  isMobile,
  appointments,
  members,
  memberFiltered,
  people,
  stopsByMember,
  phoneMemberId,
  onPhoneMemberChange,
  highlightId,
  onOpen,
}: DayViewProps): ReactElement {
  const settings = useWorkspaceSlice("settings");
  const move = useBoardMove();
  const phoneMember =
    members.find((member) => member.id === phoneMemberId) ??
    members.find((member) => (stopsByMember.get(member.id) ?? 0) > 0) ??
    members[0];
  const noTeam = people.length === 0;

  return (
    <>
      {isMobile && members.length > 1 && (
        <MemberSwitcher counts={stopsByMember} members={members} onChange={onPhoneMemberChange} value={phoneMember?.id} />
      )}
      <SectionCard className="min-h-0 flex-1" contentClassName="flex min-h-0 flex-col" flush>
        {members.length === 0 ? (
          <EmptyState
            action={
              noTeam ? (
                <Button render={<Link to={paths.app.team} />} size="sm" variant="outline">
                  <UsersIcon aria-hidden="true" />
                  Add a technician
                </Button>
              ) : undefined
            }
            className="my-auto py-10"
            description={
              noTeam
                ? "The day board has a column for every technician. Add your field team to start dispatching."
                : "Nobody matches these filters on this day."
            }
            icon={noTeam ? UsersIcon : CalendarClockIcon}
            title={noTeam ? "No technicians yet" : "No one to show"}
          />
        ) : (
          <DayBoard
            appointments={appointments}
            day={date}
            highlightId={highlightId}
            hours={settings.businessHours}
            isToday={isToday}
            memberFiltered={memberFiltered}
            members={isMobile && phoneMember ? [phoneMember] : members}
            onMove={move}
            onOpen={onOpen}
            showHeader={!isMobile}
          />
        )}
      </SectionCard>
    </>
  );
}

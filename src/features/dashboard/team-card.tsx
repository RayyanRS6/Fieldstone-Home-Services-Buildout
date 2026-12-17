import { StarIcon, UserPlusIcon, UsersRoundIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonCell } from "@/components/shared/person";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { money, number, percent } from "@/lib/format";
import type { TeamMember } from "@/types";
import { CardLink } from "./card-parts";
import { useTeamLeaders } from "./use-dashboard-metrics";

/* Utilization steps in once the card is wider than a phone (a container query on the list). */
const GRID = "grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-3 @sm:grid-cols-[minmax(0,1fr)_5rem_5rem]";

export function TeamCard({ className }: { className?: string }): ReactElement {
  const leaders = useTeamLeaders();

  return (
    <SectionCard
      action={<CardLink to={paths.app.team}>View team</CardLink>}
      className={className}
      contentClassName="flex flex-col"
      description={leaders.length > 0 ? "Top technicians by revenue this month" : "Technicians and their numbers"}
      flush={leaders.length > 0}
      title="Team"
    >
      {leaders.length > 0 ? (
        <div className="@container">
          <div
            className={`${GRID} whitespace-nowrap border-b px-4 py-2 font-medium text-muted-foreground text-xs sm:px-5`}
            role="presentation"
          >
            <span>Technician</span>
            <span className="text-end">Revenue MTD</span>
            <span className="hidden @sm:block">Utilization</span>
          </div>
          <ol>
            {leaders.map((member) => (
              <TeamRow key={member.id} member={member} />
            ))}
          </ol>
        </div>
      ) : (
        <EmptyState
          action={
            <Button render={<Link to={paths.app.team} />} size="sm" variant="outline">
              <UserPlusIcon aria-hidden="true" />
              Add a technician
            </Button>
          }
          className="my-auto"
          compact
          description="Jobs, ratings and revenue per technician show here once your crew is set up."
          icon={UsersRoundIcon}
          title="No technicians yet"
        />
      )}
    </SectionCard>
  );
}

function TeamRow({ member }: { member: TeamMember }): ReactElement {
  const { stats } = member;
  const utilization = Math.min(1, Math.max(0, stats.utilization));
  return (
    <li className="border-b last:border-b-0">
      <Link
        className={`${GRID} min-h-15 px-4 py-2.5 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5`}
        title={member.title}
        to={paths.app.member(member.id)}
      >
        <PersonCell
          hue={member.hue}
          initials={member.initials}
          name={member.name}
          secondary={
            // Inline (not flex), so a narrow card ends the line with an ellipsis instead of clipping it.
            <span className="nums">
              {number(stats.jobsCompleted)} jobs · {number(stats.visitsCompleted)} visits ·{" "}
              <StarIcon aria-hidden="true" className="-mt-0.5 inline size-3" /> {stats.rating.toFixed(1)}
              <span className="sr-only"> rating out of 5</span>
            </span>
          }
          size="md"
          status={member.status}
        />
        <span className="nums text-end font-medium text-sm">{money(stats.revenueMtd)}</span>
        <span className="hidden items-center gap-2 @sm:flex">
          <span aria-hidden="true" className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full bg-(--chart-2) opacity-70"
              style={{ width: `${Math.round(utilization * 100)}%` }}
            />
          </span>
          <span className="nums w-7 shrink-0 text-end text-muted-foreground text-xs">{percent(utilization)}</span>
        </span>
      </Link>
    </li>
  );
}

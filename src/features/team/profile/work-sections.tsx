import { BriefcaseBusinessIcon, FunnelIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { JobStatusBadge, StageBadge } from "@/components/shared/status-badge";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { CardLink } from "@/features/dashboard/card-parts";
import { firstName, moneyCompact, plural, shortDate } from "@/lib/format";
import { useLookups } from "@/store";
import type { Job, Lead, TeamMember } from "@/types";

const ROW =
  "flex min-h-15 items-center gap-3 px-4 py-2.5 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5";

const LIMIT = 6;

export function ActiveJobsSection({ member, jobs }: { member: TeamMember; jobs: Job[] }): ReactElement {
  const lookups = useLookups();
  const leading = jobs.filter((job) => job.leadTechId === member.id).length;

  return (
    <SectionCard
      action={jobs.length > 0 ? <CardLink to={paths.app.jobs}>All jobs</CardLink> : undefined}
      description={
        jobs.length > 0
          ? `${plural(jobs.length, "job")} under way or scheduled · leads ${leading}`
          : "Jobs they lead or crew on"
      }
      flush={jobs.length > 0}
      footer={jobs.length > LIMIT ? `Showing ${LIMIT} of ${plural(jobs.length, "job")}` : undefined}
      title="Active jobs"
    >
      {jobs.length > 0 ? (
        <ul className="divide-y">
          {jobs.slice(0, LIMIT).map((job) => (
            <li key={job.id}>
              <Link className={ROW} to={paths.app.job(job.id)}>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="shrink-0 font-mono text-muted-foreground text-xs">{job.number}</span>
                    <span className="truncate font-medium text-sm leading-5">{job.title}</span>
                  </span>
                  <span className="flex min-w-0 items-center gap-2">
                    <Meter aria-label={`${job.number} progress`} className="w-24 shrink-0 gap-0" value={job.progress}>
                      <MeterTrack className="h-1.5 rounded-full bg-muted">
                        <MeterIndicator className="rounded-full bg-(--chart-4)" />
                      </MeterTrack>
                    </Meter>
                    <span className="nums shrink-0 text-muted-foreground text-xs">{job.progress}%</span>
                    <span className="truncate text-muted-foreground text-xs">
                      · {job.leadTechId === member.id ? "Lead" : "Crew"} · {lookups.customer(job.customerId)?.name ?? "Customer"}
                    </span>
                  </span>
                </span>
                <JobStatusBadge className="shrink-0" status={job.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          compact
          description={`${firstName(member.name)} isn’t on any open jobs. Crews are set on each job.`}
          icon={BriefcaseBusinessIcon}
          title="No active jobs"
        />
      )}
    </SectionCard>
  );
}

export function OpenLeadsSection({ member, leads }: { member: TeamMember; leads: Lead[] }): ReactElement {
  const lookups = useLookups();
  const value = leads.reduce((sum, lead) => sum + lead.value, 0);
  const sorted = leads.toSorted((a, b) => b.value - a.value);

  return (
    <SectionCard
      action={leads.length > 0 ? <CardLink to={paths.app.pipeline}>Pipeline</CardLink> : undefined}
      description={leads.length > 0 ? `${plural(leads.length, "open lead")} · ${moneyCompact(value)}` : "Leads they own"}
      flush={leads.length > 0}
      footer={leads.length > LIMIT ? `Showing the ${LIMIT} largest of ${plural(leads.length, "lead")}` : undefined}
      title="Open pipeline"
    >
      {leads.length > 0 ? (
        <ul className="divide-y">
          {sorted.slice(0, LIMIT).map((lead) => (
            <li key={lead.id}>
              <Link className={ROW} to={paths.app.lead(lead.id)}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium text-sm leading-5">
                    {lookups.customer(lead.customerId)?.name ?? "Customer"}
                  </span>
                  <span className="truncate text-muted-foreground text-xs leading-4">
                    {lead.title} · since {shortDate(lead.createdAt)}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Money className="font-medium text-sm" value={lead.value} />
                  <StageBadge size="sm" stage={lead.stage} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          compact
          description={`No open leads belong to ${firstName(member.name)} right now.`}
          icon={FunnelIcon}
          title="Nothing in the pipeline"
        />
      )}
    </SectionCard>
  );
}

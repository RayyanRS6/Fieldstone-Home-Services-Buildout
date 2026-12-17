import { FilePlusIcon, HammerIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { JobStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { firstName, money, number, plural, shortDate } from "@/lib/format";
import { useLookups } from "@/store";
import type { Customer, Job } from "@/types";
import { callName, isActiveJob, isDeliveredJob } from "../selectors";
import { ModuleTitle } from "./appointment-row";
import { RecordList, RecordRow } from "./record-row";

function dates(job: Job): string {
  if (job.completedAt) return `Done ${shortDate(job.completedAt)}`;
  const start = shortDate(job.scheduledStart);
  const end = shortDate(job.scheduledEnd);
  return start === end ? start : `${start} – ${end}`;
}

function JobProgress({ job }: { job: Job }): ReactElement {
  return (
    <span className="hidden w-28 items-center gap-2 @lg:flex">
      <Progress aria-label={`${job.number} progress`} className="w-16" value={job.progress} />
      <span className="nums w-9 text-right text-muted-foreground text-xs">{job.progress}%</span>
    </span>
  );
}

export interface JobsTabProps {
  customer: Customer;
  jobs: Job[];
  showModule: boolean;
}

export function JobsTab({ customer, jobs, showModule }: JobsTabProps): ReactElement {
  const lookups = useLookups();
  const active = jobs.filter(isActiveJob).length;
  const delivered = jobs.filter(isDeliveredJob).reduce((sum, job) => sum + job.revenue, 0);
  const create = paths.app.estimateFor({ customerId: customer.id });

  return (
    <SectionCard
      description={
        jobs.length > 0
          ? [plural(jobs.length, "job"), active > 0 ? `${number(active)} under way` : null, `${money(delivered)} delivered`]
              .filter(Boolean)
              .join(" · ")
          : undefined
      }
      flush={jobs.length > 0}
      title="Jobs"
    >
      {jobs.length > 0 ? (
        <RecordList>
          {jobs.map((job) => {
            const tech = lookups.member(job.leadTechId);
            const meta = [job.serviceCategory, tech ? firstName(tech.name) : null, dates(job)].filter(Boolean).join(" · ");
            return (
              <RecordRow
                key={job.id}
                meta={
                  <>
                    {/* A narrow card has no room for the bar, so the progress leads the line instead. */}
                    {isActiveJob(job) && <span className="nums @lg:hidden">{job.progress}% done · </span>}
                    {meta}
                  </>
                }
                title={
                  <ModuleTitle moduleId={job.moduleId} showModule={showModule}>
                    <span className="me-2 font-mono font-normal text-muted-foreground text-xs">{job.number}</span>
                    {job.title}
                  </ModuleTitle>
                }
                to={paths.app.job(job.id)}
                trailing={
                  <>
                    <Money className="font-medium text-sm" value={job.revenue} />
                    <JobStatusBadge status={job.status} />
                    {isActiveJob(job) && <JobProgress job={job} />}
                  </>
                }
              />
            );
          })}
        </RecordList>
      ) : (
        <EmptyState
          action={
            <Button render={<Link to={create} />} size="sm" variant="outline">
              <FilePlusIcon aria-hidden="true" />
              Create estimate
            </Button>
          }
          compact
          description={`Jobs start from an accepted estimate. Price the work for ${callName(customer)} to get one going.`}
          icon={HammerIcon}
          title="No jobs yet"
        />
      )}
    </SectionCard>
  );
}

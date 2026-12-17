import { type ReactElement, useCallback, useMemo } from "react";
import { Money } from "@/components/shared/money";
import { ModuleIcon } from "@/components/shared/module-badge";
import { PersonAvatar } from "@/components/shared/person";
import { JobStatusBadge, StageBadge } from "@/components/shared/status-badge";
import { MODULE_BY_ID } from "@/data/modules";
import { OPEN_STAGE_IDS, STAGE_BY_ID } from "@/data/pipeline";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { Customer, Job, JobStatus, Lead } from "@/types";
import { OptionText, PickerCombobox, PickerValue } from "./parts";
import { type PickerGroup, searchIndex } from "./search";

/* ── lead ──────────────────────────────────────────────────────────────── */

/** A lead with its customer, so rows, search and the trigger need no lookups. */
interface LeadRow {
  id: string;
  lead: Lead;
  customer: Customer | undefined;
  /** The picker is narrowed to one customer: lead with the work, not the person. */
  forCustomer: boolean;
}

const leadLabel = ({ lead, customer, forCustomer }: LeadRow): string =>
  forCustomer || !customer ? lead.title : `${customer.name} — ${lead.title}`;

const leadIndex = ({ lead, customer }: LeadRow): string =>
  searchIndex(
    lead.title,
    customer?.name,
    customer?.phone,
    lead.serviceCategory,
    MODULE_BY_ID[lead.moduleId].name,
    STAGE_BY_ID[lead.stage].name,
  );

function LeadOption({ row }: { row: LeadRow }): ReactElement {
  const { lead, customer, forCustomer } = row;
  return (
    <>
      {forCustomer || !customer ? (
        <ModuleIcon moduleId={lead.moduleId} />
      ) : (
        <PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="md" />
      )}
      <OptionText
        primary={forCustomer || !customer ? lead.title : customer.name}
        secondary={forCustomer || !customer ? lead.serviceCategory : lead.title}
      />
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        <StageBadge size="sm" stage={lead.stage} />
        <Money className="text-muted-foreground text-xs" value={lead.value} />
      </span>
    </>
  );
}

const renderLeadOption = (row: LeadRow): ReactElement => <LeadOption row={row} />;

const renderLeadValue = ({ lead, customer, forCustomer }: LeadRow): ReactElement =>
  forCustomer || !customer ? (
    <PickerValue leading={<ModuleIcon moduleId={lead.moduleId} size="sm" />}>{lead.title}</PickerValue>
  ) : (
    <PickerValue
      leading={<PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="xs" />}
    >
      {customer.name} <span className="text-muted-foreground">· {lead.title}</span>
    </PickerValue>
  );

export interface LeadPickerProps {
  /** Lead id. */
  value: string | undefined;
  onChange: (leadId: string | undefined) => void;
  /** Only this customer's leads. */
  customerId?: string;
  /** Hide won and lost leads. */
  openOnly?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Choose a lead, most recently active first. Rows show the customer, the
 * lead title, its stage and value; without `openOnly`, won and lost leads follow under "Closed".
 *
 * @example
 * <LeadPicker id="lead" value={leadId} onChange={setLeadId} customerId={customerId} openOnly />
 */
export function LeadPicker({
  value,
  onChange,
  customerId,
  openOnly = false,
  placeholder = "Select a lead",
  disabled,
  className,
  id,
}: LeadPickerProps): ReactElement {
  const leads = useWorkspaceSlice("leads");
  const lookups = useLookups();
  const forCustomer = customerId !== undefined;

  const resolve = useCallback(
    (leadId: string): LeadRow | undefined => {
      const lead = lookups.lead(leadId);
      return lead ? { id: lead.id, lead, customer: lookups.customer(lead.customerId), forCustomer } : undefined;
    },
    [lookups, forCustomer],
  );

  const groups = useMemo((): PickerGroup<LeadRow>[] => {
    const rows = leads
      .filter((lead) => !forCustomer || lead.customerId === customerId)
      .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((lead) => ({ id: lead.id, lead, customer: lookups.customer(lead.customerId), forCustomer }));
    const open = rows.filter((row) => OPEN_STAGE_IDS.includes(row.lead.stage));
    if (openOnly) return [{ label: "", items: open }];
    const closed = rows.filter((row) => !OPEN_STAGE_IDS.includes(row.lead.stage));
    return closed.length > 0 && open.length > 0
      ? [
          { label: "Open", items: open },
          { label: "Closed", items: closed },
        ]
      : [{ label: "", items: rows }];
  }, [leads, lookups, customerId, forCustomer, openOnly]);

  return (
    <PickerCombobox
      className={className}
      disabled={disabled}
      emptyHint="Search by customer, title or service."
      emptyMessage={customerId ? "No leads for this customer yet" : openOnly ? "No open leads" : "No leads yet"}
      getLabel={leadLabel}
      getSearchIndex={leadIndex}
      groups={groups}
      id={id}
      noun="leads"
      onChange={onChange}
      placeholder={placeholder}
      popupClassName="min-w-80"
      renderOption={renderLeadOption}
      renderValue={renderLeadValue}
      resolve={resolve}
      searchPlaceholder="Search leads…"
      value={value}
    />
  );
}

/* ── job ───────────────────────────────────────────────────────────────── */

/** Statuses of work still on the board, in the order a dispatcher cares about them. */
const ACTIVE_STATUSES: JobStatus[] = ["in_progress", "scheduled", "on_hold"];

interface JobRow {
  id: string;
  job: Job;
  customer: Customer | undefined;
}

const jobLabel = ({ job }: JobRow): string => `${job.number} ${job.title}`;

const jobIndex = ({ job, customer }: JobRow): string =>
  searchIndex(job.number, job.title, customer?.name, job.address.city, job.serviceCategory);

function JobNumber({ job }: { job: Job }): ReactElement {
  return <span className="me-1.5 font-mono font-normal text-muted-foreground text-xs">{job.number}</span>;
}

function JobOption({ row }: { row: JobRow }): ReactElement {
  const { job, customer } = row;
  return (
    <>
      <ModuleIcon moduleId={job.moduleId} />
      <OptionText
        primary={
          <>
            <JobNumber job={job} />
            {job.title}
          </>
        }
        secondary={customer ? `${customer.name} · ${job.address.city}` : job.address.city}
      />
      <JobStatusBadge className="shrink-0" size="sm" status={job.status} />
    </>
  );
}

const renderJobOption = (row: JobRow): ReactElement => <JobOption row={row} />;

const renderJobValue = ({ job }: JobRow): ReactElement => (
  <PickerValue leading={<ModuleIcon moduleId={job.moduleId} size="sm" />}>
    <JobNumber job={job} />
    {job.title}
  </PickerValue>
);

/** Active work first (in progress, then soonest start); finished work after, newest first. */
function compareJobs(a: Job, b: Job): number {
  const rankA = ACTIVE_STATUSES.indexOf(a.status);
  const rankB = ACTIVE_STATUSES.indexOf(b.status);
  if (rankA !== -1 && rankB !== -1)
    return rankA === rankB ? a.scheduledStart.localeCompare(b.scheduledStart) : rankA - rankB;
  if (rankA !== -1) return -1;
  if (rankB !== -1) return 1;
  return b.scheduledStart.localeCompare(a.scheduledStart);
}

export interface JobPickerProps {
  /** Job id. */
  value: string | undefined;
  onChange: (jobId: string | undefined) => void;
  /** Hide completed, invoiced and cancelled jobs. */
  activeOnly?: boolean;
  /** Only jobs this person leads or crews on. */
  memberId?: string;
  /** The job is optional: once one is chosen, a "No job" row at the top unsets it (`onChange(undefined)`). */
  clearable?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Choose a job. Rows show the job number, title, customer and status; active
 * work comes first, finished work follows under "Finished" unless `activeOnly`.
 *
 * @example
 * <JobPicker id="job" value={jobId} onChange={setJobId} activeOnly memberId={tech.id} />
 * <JobPicker clearable value={jobId} onChange={setJobId} placeholder="Overhead — no job" />
 */
export function JobPicker({
  value,
  onChange,
  activeOnly = false,
  memberId,
  clearable = false,
  placeholder = "Select a job",
  disabled,
  className,
  id,
}: JobPickerProps): ReactElement {
  const jobs = useWorkspaceSlice("jobs");
  const lookups = useLookups();

  const resolve = useCallback(
    (jobId: string): JobRow | undefined => {
      const job = lookups.job(jobId);
      return job ? { id: job.id, job, customer: lookups.customer(job.customerId) } : undefined;
    },
    [lookups],
  );

  const groups = useMemo((): PickerGroup<JobRow>[] => {
    const rows = jobs
      .filter((job) => !memberId || job.leadTechId === memberId || job.crewIds.includes(memberId))
      .toSorted(compareJobs)
      .map((job) => ({ id: job.id, job, customer: lookups.customer(job.customerId) }));
    const active = rows.filter((row) => ACTIVE_STATUSES.includes(row.job.status));
    if (activeOnly) return [{ label: "", items: active }];
    const finished = rows.filter((row) => !ACTIVE_STATUSES.includes(row.job.status));
    return active.length > 0 && finished.length > 0
      ? [
          { label: "Active", items: active },
          { label: "Finished", items: finished },
        ]
      : [{ label: "", items: rows }];
  }, [jobs, lookups, memberId, activeOnly]);

  return (
    <PickerCombobox
      className={className}
      clearHint="Not tied to a job"
      clearLabel="No job"
      disabled={disabled}
      emptyHint="Search by number, title, customer or city."
      emptyMessage={memberId ? "No jobs assigned yet" : activeOnly ? "No active jobs" : "No jobs yet"}
      getLabel={jobLabel}
      getSearchIndex={jobIndex}
      groups={groups}
      id={id}
      noun="jobs"
      onChange={onChange}
      onClear={clearable ? () => onChange(undefined) : undefined}
      placeholder={placeholder}
      popupClassName="min-w-80"
      renderOption={renderJobOption}
      renderValue={renderJobValue}
      resolve={resolve}
      searchPlaceholder="Search jobs…"
      value={value}
    />
  );
}

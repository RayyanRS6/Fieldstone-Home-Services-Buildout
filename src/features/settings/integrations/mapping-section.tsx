/**
 * 3 · Mapping — how Fieldstone's pipeline stages, appointment types and
 * record fields line up with the company's GoHighLevel sub-account.
 */
import { ArrowLeftRightIcon, ArrowRightIcon, CircleCheckIcon, CircleDashedIcon, TriangleAlertIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo, useState } from "react";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { SectionCard } from "@/components/shared/section-card";
import { StageBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BRAND } from "@/config/brand";
import { APPOINTMENT_TYPE, LEAD_SOURCE } from "@/data/labels";
import { PIPELINE_STAGES } from "@/data/pipeline";
import { estimateTotals } from "@/lib/estimate";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCatalog, useCurrentCompany, useEnabledModules, useWorkspaceSlice } from "@/store";
import type { AppointmentType, LeadStageId, PipelineStage } from "@/types";
import {
  APPOINTMENT_TYPE_HINT,
  APPOINTMENT_TYPES,
  CALENDAR_CHOICES,
  CREW_CALENDAR,
  CUSTOM_FIELDS,
  type CustomFieldMapping,
  DO_NOT_SYNC,
  EXTRA_CALENDARS,
  EXTRA_GHL_STAGES,
} from "./constants";

/** Where customer-facing estimate links live: the platform's own domain. */
const PLATFORM_DOMAIN = BRAND.supportEmail.split("@")[1] ?? "fieldstone.app";

export function MappingSection(): ReactElement {
  return (
    <div className="@container/mapping flex min-w-0 flex-col gap-4">
      <div className="grid min-w-0 gap-4 @5xl/mapping:grid-cols-2">
        <StageMapping />
        <CalendarMapping />
      </div>
      <CustomFieldMappingCard />
    </div>
  );
}

/* ── shared bits ───────────────────────────────────────────────────────── */

function MapSelect({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  label: string;
}): ReactElement {
  return (
    <Select<string> onValueChange={(next) => next !== null && onChange(next)} value={value}>
      <SelectTrigger aria-label={label} className="w-full min-w-0 max-w-60" size="sm">
        <SelectValue />
      </SelectTrigger>
      <SelectPopup>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

type TickState = "ok" | "warning" | "off" | "pending";

const TICK: Record<TickState, { Icon: typeof CircleCheckIcon; className: string }> = {
  ok: { Icon: CircleCheckIcon, className: "text-success-foreground" },
  warning: { Icon: TriangleAlertIcon, className: "text-warning-foreground" },
  off: { Icon: CircleDashedIcon, className: "text-muted-foreground" },
  pending: { Icon: CircleDashedIcon, className: "text-muted-foreground" },
};

/** The status column: a tinted icon and a quiet word (the word only for screen readers when `compact`). */
function MapTick({ state, label, compact = false }: { state: TickState; label: string; compact?: boolean }): ReactElement {
  const { Icon, className } = TICK[state];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs",
        state === "warning" ? "text-warning-foreground" : "text-muted-foreground",
      )}
      title={compact ? label : undefined}
    >
      <Icon aria-hidden="true" className={cn("size-4 shrink-0", className)} />
      <span className={cn(compact && "sr-only")}>{label}</span>
    </span>
  );
}

function ResetButton({ onClick }: { onClick: () => void }): ReactElement {
  return (
    <Button className="-me-2" onClick={onClick} size="sm" variant="ghost">
      Reset
    </Button>
  );
}

/** A two-line cell: the name, and a quiet line under it. */
function TwoLine({ title, meta }: { title: ReactNode; meta?: ReactNode }): ReactElement {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-sm leading-5">{title}</span>
      {meta && <span className="truncate text-muted-foreground text-xs leading-4">{meta}</span>}
    </span>
  );
}

/* ── pipeline stages ───────────────────────────────────────────────────── */

function StageMapping(): ReactElement {
  const { ghl } = useCurrentCompany();
  const [overrides, setOverrides] = useState<Partial<Record<LeadStageId, string>>>({});
  const options = useMemo(
    () => [...new Set([...PIPELINE_STAGES.map((stage) => stage.ghlStageName), ...EXTRA_GHL_STAGES])],
    [],
  );
  const mappedTo = (stage: PipelineStage): string => overrides[stage.id] ?? stage.ghlStageName;
  // Two Fieldstone stages on one GoHighLevel stage can't be told apart when the change comes back.
  const shared = new Map<string, number>();
  for (const stage of PIPELINE_STAGES) shared.set(mappedTo(stage), (shared.get(mappedTo(stage)) ?? 0) + 1);
  const tick = (stage: PipelineStage, compact = false): ReactElement =>
    (shared.get(mappedTo(stage)) ?? 0) > 1 ? (
      <MapTick compact={compact} label="Shared" state="warning" />
    ) : (
      <MapTick compact={compact} label="Mapped" state="ok" />
    );
  const select = (stage: PipelineStage): ReactElement => (
    <MapSelect
      label={`${stage.name}: GoHighLevel stage`}
      onChange={(value) => setOverrides((current) => ({ ...current, [stage.id]: value }))}
      options={options}
      value={mappedTo(stage)}
    />
  );

  const columns: DataTableColumn<PipelineStage>[] = [
    { id: "stage", header: "Fieldstone", cell: (stage) => <StageBadge stage={stage.id} />, className: "w-[36%]" },
    {
      id: "arrow",
      header: <span className="sr-only">Direction</span>,
      cell: () => <ArrowLeftRightIcon aria-label="Two-way" className="size-3.5 text-muted-foreground" role="img" />,
      className: "w-8 px-0",
      align: "center",
    },
    { id: "ghl", header: "GoHighLevel stage", cell: select },
    {
      id: "status",
      header: <span className="sr-only">Status</span>,
      cell: (stage) => tick(stage),
      align: "right",
      className: "w-28",
    },
  ];

  return (
    <SectionCard
      action={Object.keys(overrides).length > 0 ? <ResetButton onClick={() => setOverrides({})} /> : undefined}
      description={ghl.pipelineName ? <>Each stage ↔ “{ghl.pipelineName}”</> : "Each stage ↔ its GoHighLevel pipeline stage"}
      flush
      title="Pipeline stages"
    >
      <DataTable
        columns={columns}
        dense
        getRowId={(stage) => stage.id}
        mobileCard={(stage) => (
          <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3">
            <span className="min-w-0">
              <StageBadge stage={stage.id} />
            </span>
            {select(stage)}
            {tick(stage, true)}
          </div>
        )}
        rows={PIPELINE_STAGES}
      />
    </SectionCard>
  );
}

/* ── calendars ─────────────────────────────────────────────────────────── */

function CalendarMapping(): ReactElement {
  const { ghl } = useCurrentCompany();
  const [overrides, setOverrides] = useState<Partial<Record<AppointmentType, string>>>({});
  const mainCalendar = ghl.calendarName || CALENDAR_CHOICES[0];
  const options = useMemo(() => [...new Set([mainCalendar, ...EXTRA_CALENDARS, DO_NOT_SYNC])], [mainCalendar]);
  const mappedTo = (type: AppointmentType): string =>
    overrides[type] ?? (type === "job" ? CREW_CALENDAR : mainCalendar);
  const tick = (type: AppointmentType, compact = false): ReactElement =>
    mappedTo(type) === DO_NOT_SYNC ? (
      <MapTick compact={compact} label="Not synced" state="off" />
    ) : (
      <MapTick compact={compact} label="Two-way" state="ok" />
    );
  const select = (type: AppointmentType): ReactElement => (
    <MapSelect
      label={`${APPOINTMENT_TYPE[type].label}: GoHighLevel calendar`}
      onChange={(value) => setOverrides((current) => ({ ...current, [type]: value }))}
      options={options}
      value={mappedTo(type)}
    />
  );

  const columns: DataTableColumn<AppointmentType>[] = [
    {
      id: "type",
      header: "Appointment type",
      cell: (type) => <TwoLine meta={APPOINTMENT_TYPE_HINT[type]} title={APPOINTMENT_TYPE[type].label} />,
      className: "max-w-0 w-[36%]",
    },
    {
      id: "arrow",
      header: <span className="sr-only">Direction</span>,
      cell: (type) =>
        mappedTo(type) === DO_NOT_SYNC ? null : (
          <ArrowLeftRightIcon aria-label="Two-way" className="size-3.5 text-muted-foreground" role="img" />
        ),
      className: "w-8 px-0",
      align: "center",
    },
    { id: "ghl", header: "GoHighLevel calendar", cell: select },
    {
      id: "status",
      header: <span className="sr-only">Status</span>,
      cell: (type) => tick(type),
      align: "right",
      className: "w-28",
    },
  ];

  return (
    <SectionCard
      action={Object.keys(overrides).length > 0 ? <ResetButton onClick={() => setOverrides({})} /> : undefined}
      description="Reschedules on either side move the same appointment"
      flush
      title="Calendars"
    >
      <DataTable
        columns={columns}
        getRowId={(type) => type}
        mobileCard={(type) => (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
            <TwoLine meta={APPOINTMENT_TYPE_HINT[type]} title={APPOINTMENT_TYPE[type].label} />
            {tick(type, true)}
            <div className="col-span-2">{select(type)}</div>
          </div>
        )}
        rows={APPOINTMENT_TYPES}
      />
    </SectionCard>
  );
}

/* ── custom fields ─────────────────────────────────────────────────────── */

/** What a field's example line says before the workspace has anything to show. */
const NO_EXAMPLE: Record<CustomFieldMapping["id"], string> = {
  industry: "No industries activated yet",
  category: "No service lines yet",
  estimate_total: "From the first estimate",
  estimate_link: "From the first estimate",
  job_number: "From the first job",
  lead_source: "From the first lead",
};

function CustomFieldMappingCard(): ReactElement {
  const { ghl } = useCurrentCompany();
  const modules = useEnabledModules();
  const { categories } = useCatalog();
  const estimates = useWorkspaceSlice("estimates");
  const jobs = useWorkspaceSlice("jobs");
  const leads = useWorkspaceSlice("leads");
  const connected = ghl.status !== "pending";

  // What each field would carry for this company's newest records.
  const examples = useMemo((): Record<CustomFieldMapping["id"], string | undefined> => {
    const estimate = estimates[0];
    const newestLead = leads.reduce<(typeof leads)[number] | undefined>(
      (latest, lead) => (!latest || lead.createdAt > latest.createdAt ? lead : latest),
      undefined,
    );
    return {
      industry: modules.map((module) => module.name).join(", ") || undefined,
      category: categories[0]?.name,
      estimate_total: estimate ? money(estimateTotals(estimate).total) : undefined,
      estimate_link: estimate ? `${PLATFORM_DOMAIN}/e/${estimate.number.toLowerCase()}` : undefined,
      job_number: jobs[0]?.number,
      lead_source: newestLead ? LEAD_SOURCE[newestLead.source] : undefined,
    };
  }, [modules, categories, estimates, jobs, leads]);

  const tick = (): ReactElement =>
    connected ? <MapTick label="Mapped" state="ok" /> : <MapTick label="Created on connect" state="pending" />;
  const fieldCell = (field: CustomFieldMapping): ReactElement => (
    <TwoLine meta={examples[field.id] ? `e.g. ${examples[field.id]}` : NO_EXAMPLE[field.id]} title={field.label} />
  );
  const ghlCell = (field: CustomFieldMapping): ReactElement => (
    <TwoLine
      meta={`${field.object} · ${field.type}`}
      title={<code className="font-mono text-[13px]">{field.key}</code>}
    />
  );

  const columns: DataTableColumn<CustomFieldMapping>[] = [
    { id: "field", header: "Fieldstone field", cell: fieldCell, className: "max-w-0 w-[36%]" },
    {
      id: "arrow",
      header: <span className="sr-only">Direction</span>,
      cell: () => <ArrowRightIcon aria-label="Fieldstone to GoHighLevel" className="size-3.5 text-muted-foreground" role="img" />,
      className: "w-8 px-0",
      align: "center",
    },
    { id: "ghl", header: "GoHighLevel custom field", cell: ghlCell, className: "max-w-0" },
    { id: "status", header: <span className="sr-only">Status</span>, cell: tick, align: "right", className: "w-36" },
  ];

  return (
    <SectionCard
      description="Written to the contact or opportunity on every change, ready for GHL workflows and reports"
      flush
      title="Custom fields"
    >
      <DataTable
        columns={columns}
        getRowId={(field) => field.id}
        mobileCard={(field) => (
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              {fieldCell(field)}
              <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
                <ArrowRightIcon aria-hidden="true" className="size-3 shrink-0" />
                <code className="truncate font-mono text-foreground">{field.key}</code>
                <span className="shrink-0">· {field.object}</span>
              </span>
            </div>
            {tick()}
          </div>
        )}
        rows={CUSTOM_FIELDS}
      />
    </SectionCard>
  );
}

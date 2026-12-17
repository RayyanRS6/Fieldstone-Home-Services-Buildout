/**
 * Dev data explorer — open /__preview/data.
 *
 * Reads the seeded workspaces through the same hooks the product uses and
 * shows them in the shared components and the chart kit, so this page is the
 * integration check for the whole foundation: real companies, people, leads
 * and analytics in the real building blocks. The buttons run real domain
 * actions — the stage counts, the thread, the sync log, the feed and the toast
 * all change in front of you.
 */
import { MoonIcon, RefreshCwIcon, SunIcon } from "lucide-react";
import { Fragment, type ReactElement, type ReactNode, useMemo, useState } from "react";
import { MemoryRouter, useInRouterContext } from "react-router";
import { paths } from "@/app/paths";
import { AreaTrend, BarList, BarSeries, CHART_COLORS, ChartLegend, Donut, Funnel, ProgressRing } from "@/components/charts";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { GhlChip, SyncDirectionIcon, SyncedHint } from "@/components/shared/ghl";
import { ModuleBadge, ModuleIcon, ModuleList } from "@/components/shared/module-badge";
import { Money, MoneyRange } from "@/components/shared/money";
import { Page, PageHeader, PageSection } from "@/components/shared/page";
import { AvatarStack, PersonCell } from "@/components/shared/person";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { SectionCard } from "@/components/shared/section-card";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import {
  AppointmentStatusBadge,
  CompanyStatusBadge,
  EstimateStatusBadge,
  ExpenseStatusBadge,
  GhlStatusBadge,
  JobStatusBadge,
  MemberStatusBadge,
  PriorityBadge,
  StageBadge,
  SyncStatusBadge,
  ToneBadge,
} from "@/components/shared/status-badge";
import { FilterSelect } from "@/components/shared/toolbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { APPOINTMENT_TYPE, CHANNEL, EXPENSE_CATEGORY, LEAD_SOURCE, ROLE, SYNC_ENTITY } from "@/data/labels";
import { OPEN_STAGE_IDS, PIPELINE_STAGES, STAGE_BY_ID } from "@/data/pipeline";
import { PLAN_BY_ID } from "@/data/plans";
import { AUDIT_EVENTS, PLATFORM_METRICS } from "@/data/platform";
import { calculatorStats } from "@/lib/calculator";
import { estimateTotals } from "@/lib/estimate";
import {
  change,
  fullAddress,
  humanize,
  money,
  moneyCompact,
  number,
  percent,
  plural,
  relativeTime,
  shortDate,
  timeRange,
} from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import {
  type Lookups,
  useCompanies,
  useCurrentCompany,
  useEnabledModules,
  useLookups,
  useSwitchCompany,
  useSyncStatus,
  useWorkspace,
  useWorkspaceActions,
} from "@/store";
import type {
  Appointment,
  AuditEvent,
  Automation,
  Company,
  Conversation,
  Customer,
  Estimate,
  Expense,
  Job,
  Lead,
  MonthlyMetric,
  SyncEvent,
  TeamMember,
} from "@/types";

/** Rows per page in every record table. */
const PAGE_SIZE = 6;

const SYNC_STATE_LABEL = {
  syncing: "A change is syncing",
  synced: "Everything is in sync",
  attention: "Some changes need a look",
  disconnected: "Disconnected — changes are queued",
  pending: "Not connected yet",
} as const;

const isToday = (iso: string): boolean => new Date(iso).toDateString() === new Date().toDateString();

const winRate = (month: MonthlyMetric): number =>
  month.estimatesSent > 0 ? month.estimatesAccepted / month.estimatesSent : 0;

/* ── Small helpers ─────────────────────────────────────────────────────── */

/** A card title with the size of the collection behind it. */
function CountTitle({ children, total }: { children: ReactNode; total: number }): ReactElement {
  return (
    <span className="flex items-center gap-2">
      {children}
      <Badge className="nums" variant="outline">
        {number(total)}
      </Badge>
    </span>
  );
}

/** Two lines in one cell: the main value and a quieter second line. Both truncate. */
function Stacked({ primary, secondary, mono = false }: { primary: ReactNode; secondary?: ReactNode; mono?: boolean }): ReactElement {
  return (
    <span className="flex min-w-0 flex-col text-sm">
      <span className="truncate font-medium leading-5">{primary}</span>
      {secondary !== undefined && secondary !== "" && (
        <span className={cn("truncate text-muted-foreground text-xs leading-4", mono && "font-mono")}>{secondary}</span>
      )}
    </span>
  );
}

const Muted = ({ children }: { children: ReactNode }): ReactElement => (
  <span className="text-muted-foreground">{children}</span>
);

const Reference = ({ children }: { children: ReactNode }): ReactElement => (
  <span className="whitespace-nowrap font-mono text-[13px]">{children}</span>
);

interface RecordsProps<T> {
  title: string;
  description?: ReactNode;
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  /** The phone card, built from column ids: one cell on the left, the others stacked on the right. */
  phone?: { main: string; trailing: string[] };
  /** A hand-made phone card, when the row deserves more than `phone` gives it. */
  mobileCard?: (row: T) => ReactNode;
  footer?: ReactNode;
  /** Show every row instead of paging. */
  unpaged?: boolean;
}

/** One collection in the standard panel: a flush `DataTable` with paging, a phone layout and a designed empty state. */
function Records<T>({
  title,
  description,
  columns,
  rows,
  getRowId,
  onRowClick,
  phone,
  mobileCard,
  footer,
  unpaged = false,
}: RecordsProps<T>): ReactElement {
  const cell = (id: string, row: T): ReactNode => columns.find((column) => column.id === id)?.cell(row);
  const phoneCard = phone
    ? (row: T): ReactNode => (
        <div className="flex min-w-0 items-center justify-between gap-3 text-sm">
          <div className="min-w-0 flex-1">{cell(phone.main, row)}</div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            {phone.trailing.map((id) => (
              <span key={id}>{cell(id, row)}</span>
            ))}
          </div>
        </div>
      )
    : undefined;

  return (
    <SectionCard
      description={description}
      flush
      footer={footer}
      title={<CountTitle total={rows.length}>{title}</CountTitle>}
    >
      <DataTable
        columns={columns}
        empty={<EmptyState compact description="Nothing was generated for this company." title={`No ${title.toLowerCase()}`} />}
        getRowId={getRowId}
        mobileCard={mobileCard ?? phoneCard}
        onRowClick={onRowClick}
        pageSize={unpaged ? undefined : PAGE_SIZE}
        rows={rows}
      />
    </SectionCard>
  );
}

/* ── Columns ───────────────────────────────────────────────────────────── */

/** Long text gives way first: the cell truncates instead of stretching the table. */
const WIDE = "w-[30%] max-w-0";

function buildColumns(find: Lookups) {
  const customerCell = (id: string, secondary?: ReactNode): ReactNode => {
    const customer = find.customer(id);
    return customer ? <PersonCell hue={customer.hue} initials={customer.initials} name={customer.name} secondary={secondary} /> : "—";
  };
  const memberCell = (id: string | undefined): ReactNode => {
    const member = find.member(id);
    return member ? <PersonCell hue={member.hue} initials={member.initials} name={member.name} size="sm" /> : "—";
  };
  const crewOf = (ids: string[]): TeamMember[] => ids.flatMap((id) => find.member(id) ?? []);

  const appointments: DataTableColumn<Appointment>[] = [
    { id: "time", header: "Time", cell: (a) => <span className="nums whitespace-nowrap">{timeRange(a.start, a.end)}</span>, sortValue: (a) => Date.parse(a.start) },
    { id: "visit", header: "Visit", className: WIDE, cell: (a) => <Stacked primary={a.title} secondary={APPOINTMENT_TYPE[a.type].label} /> },
    { id: "customer", header: "Customer", hideBelow: "md", cell: (a) => customerCell(a.customerId) },
    {
      id: "crew",
      header: "Assigned to",
      hideBelow: "lg",
      cell: (a) => (
        <span className="flex items-center gap-2">
          <AvatarStack max={3} people={crewOf(a.assigneeIds)} size="sm" />
          <span className="truncate">{find.member(a.assigneeIds[0])?.name ?? "—"}</span>
        </span>
      ),
    },
    { id: "module", header: "Service", hideBelow: "xl", cell: (a) => <ModuleBadge moduleId={a.moduleId} withIcon /> },
    { id: "status", header: "Status", cell: (a) => <AppointmentStatusBadge status={a.status} /> },
  ];

  const leads: DataTableColumn<Lead>[] = [
    { id: "lead", header: "Lead", className: WIDE, cell: (l) => customerCell(l.customerId, l.title), sortValue: (l) => find.customer(l.customerId)?.name ?? "" },
    { id: "module", header: "Service", hideBelow: "md", cell: (l) => <ModuleBadge moduleId={l.moduleId} withIcon />, sortValue: (l) => l.moduleId },
    { id: "stage", header: "Stage", cell: (l) => <StageBadge stage={l.stage} />, sortValue: (l) => PIPELINE_STAGES.findIndex((stage) => stage.id === l.stage) },
    { id: "priority", header: "Priority", hideBelow: "lg", cell: (l) => <PriorityBadge priority={l.priority} /> },
    { id: "owner", header: "Owner", hideBelow: "lg", cell: (l) => memberCell(l.ownerId), sortValue: (l) => find.member(l.ownerId)?.name ?? "" },
    {
      id: "next",
      header: "Next action",
      hideBelow: "xl",
      className: "w-[18%] max-w-0",
      cell: (l) => (l.nextAction ? <Stacked primary={l.nextAction.label} secondary={relativeTime(l.nextAction.dueAt)} /> : <Muted>—</Muted>),
    },
    { id: "value", header: "Value", align: "right", cell: (l) => <Money className="font-medium" value={l.value} />, sortValue: (l) => l.value },
  ];

  const customers: DataTableColumn<Customer>[] = [
    { id: "name", header: "Customer", className: "w-[26%] max-w-0", cell: (c) => <PersonCell hue={c.hue} initials={c.initials} name={c.name} secondary={c.email} />, sortValue: (c) => c.name },
    { id: "phone", header: "Phone", hideBelow: "md", cell: (c) => <span className="nums whitespace-nowrap">{c.phone}</span> },
    { id: "address", header: "Address", hideBelow: "lg", className: "w-[22%] max-w-0 truncate", cell: (c) => `${c.address.line1}, ${c.address.city}` },
    { id: "property", header: "Property", hideBelow: "xl", className: "w-[26%] max-w-0 truncate text-muted-foreground", cell: (c) => c.property },
    { id: "jobs", header: "Jobs", align: "right", cell: (c) => <span className="nums">{c.jobsCount}</span>, sortValue: (c) => c.jobsCount },
    { id: "ltv", header: "Lifetime value", align: "right", cell: (c) => <Money value={c.lifetimeValue} />, sortValue: (c) => c.lifetimeValue },
  ];

  const estimates: DataTableColumn<Estimate>[] = [
    { id: "number", header: "Number", cell: (e) => <Reference>{e.number}</Reference>, sortValue: (e) => e.number },
    { id: "estimate", header: "Estimate", className: WIDE, cell: (e) => <Stacked primary={e.title} secondary={find.customer(e.customerId)?.name} /> },
    { id: "module", header: "Service", hideBelow: "lg", cell: (e) => <ModuleBadge moduleId={e.moduleId} withIcon /> },
    { id: "status", header: "Status", cell: (e) => <EstimateStatusBadge status={e.status} /> },
    {
      id: "origin",
      header: "Built by",
      hideBelow: "md",
      cell: (e) => (e.origin === "calculator" ? <ToneBadge tone="brand">Customer, in the calculator</ToneBadge> : memberCell(e.createdById)),
    },
    { id: "lines", header: "Lines", align: "right", hideBelow: "lg", cell: (e) => <span className="nums">{e.lineItems.length}</span> },
    { id: "total", header: "Total", align: "right", cell: (e) => <Money className="font-medium" value={estimateTotals(e).total} />, sortValue: (e) => estimateTotals(e).total },
  ];

  const jobs: DataTableColumn<Job>[] = [
    { id: "number", header: "Number", cell: (j) => <Reference>{j.number}</Reference>, sortValue: (j) => j.number },
    { id: "job", header: "Job", className: WIDE, cell: (j) => <Stacked primary={j.title} secondary={find.customer(j.customerId)?.name} /> },
    { id: "status", header: "Status", cell: (j) => <JobStatusBadge status={j.status} /> },
    {
      id: "crew",
      header: "Crew",
      hideBelow: "lg",
      cell: (j) => (
        <span className="flex items-center gap-2">
          <AvatarStack max={3} people={crewOf(j.crewIds)} size="sm" />
          <span className="truncate">{find.member(j.leadTechId)?.name ?? "—"}</span>
        </span>
      ),
    },
    { id: "starts", header: "Starts", hideBelow: "md", cell: (j) => <span className="nums whitespace-nowrap">{shortDate(j.scheduledStart)}</span>, sortValue: (j) => Date.parse(j.scheduledStart) },
    {
      id: "progress",
      header: "Progress",
      hideBelow: "xl",
      cell: (j) => (
        <span className="flex items-center gap-2">
          <ProgressRing color={j.progress === 100 ? "var(--success)" : undefined} size={20} strokeWidth={3} value={j.progress} />
          <span className="nums">{j.progress}%</span>
        </span>
      ),
      sortValue: (j) => j.progress,
    },
    { id: "revenue", header: "Revenue", align: "right", cell: (j) => <Money className="font-medium" value={j.revenue} />, sortValue: (j) => j.revenue },
  ];

  const conversations: DataTableColumn<Conversation>[] = [
    { id: "customer", header: "Customer", cell: (c) => customerCell(c.customerId, CHANNEL[c.channel]) },
    {
      id: "last",
      header: "Last message",
      className: "w-[46%] max-w-0 truncate text-muted-foreground",
      cell: (c) => {
        const last = c.messages[c.messages.length - 1];
        if (!last) return "—";
        const who = last.direction === "inbound" ? "Customer" : last.automated ? "Workflow" : (find.member(last.authorId)?.name ?? "Team");
        return `${who}: ${last.body}`;
      },
    },
    { id: "messages", header: "Messages", align: "right", hideBelow: "md", cell: (c) => <span className="nums">{c.messages.length}</span> },
    { id: "unread", header: "Unread", align: "right", cell: (c) => (c.unreadCount > 0 ? <ToneBadge tone="info">{c.unreadCount}</ToneBadge> : <Muted>—</Muted>) },
    { id: "when", header: "When", align: "right", hideBelow: "md", cell: (c) => <span className="nums whitespace-nowrap text-muted-foreground">{relativeTime(c.lastMessageAt)}</span> },
  ];

  const expenses: DataTableColumn<Expense>[] = [
    { id: "date", header: "Date", cell: (e) => <span className="nums whitespace-nowrap">{shortDate(e.date)}</span>, sortValue: (e) => Date.parse(e.date) },
    { id: "vendor", header: "Vendor", className: "w-[24%] max-w-0", cell: (e) => <Stacked primary={e.vendor} secondary={EXPENSE_CATEGORY[e.category].label} />, sortValue: (e) => e.vendor },
    { id: "what", header: "What for", hideBelow: "lg", className: "w-[30%] max-w-0 truncate text-muted-foreground", cell: (e) => e.description },
    { id: "job", header: "Job", hideBelow: "md", cell: (e) => (e.jobId ? <Reference>{find.job(e.jobId)?.number ?? "—"}</Reference> : <Muted>Overhead</Muted>) },
    { id: "status", header: "Status", cell: (e) => <ExpenseStatusBadge status={e.status} /> },
    { id: "amount", header: "Amount", align: "right", cell: (e) => <Money cents className="font-medium" value={e.amount} />, sortValue: (e) => e.amount },
  ];

  const team: DataTableColumn<TeamMember>[] = [
    { id: "member", header: "Team member", cell: (m) => <PersonCell hue={m.hue} initials={m.initials} name={m.name} secondary={m.title} status={m.status} />, sortValue: (m) => m.name },
    { id: "role", header: "Role", hideBelow: "md", cell: (m) => ROLE[m.role].label },
    { id: "skills", header: "Trades", hideBelow: "lg", cell: (m) => (m.skills.length > 0 ? <ModuleList max={2} moduleIds={m.skills} /> : <Muted>—</Muted>) },
    { id: "status", header: "Status", cell: (m) => <MemberStatusBadge status={m.status} /> },
    { id: "rating", header: "Rating", align: "right", hideBelow: "md", cell: (m) => <span className="nums">{m.stats.rating.toFixed(1)}</span>, sortValue: (m) => m.stats.rating },
    { id: "onTime", header: "On time", align: "right", hideBelow: "lg", cell: (m) => <span className="nums">{percent(m.stats.onTimeRate)}</span>, sortValue: (m) => m.stats.onTimeRate },
    { id: "revenue", header: "Revenue, month to date", align: "right", hideBelow: "xl", cell: (m) => <Money value={m.stats.revenueMtd} />, sortValue: (m) => m.stats.revenueMtd },
  ];

  const automations: DataTableColumn<Automation>[] = [
    { id: "workflow", header: "Workflow", className: "w-[36%] max-w-0", cell: (a) => <Stacked primary={a.name} secondary={a.trigger.label} /> },
    { id: "trigger", header: "Trigger", hideBelow: "lg", cell: (a) => humanize(a.trigger.type) },
    {
      id: "state",
      header: "State",
      cell: (a) => (
        <ToneBadge dot tone={a.enabled ? "success" : "neutral"}>
          {a.enabled ? "On" : "Off"}
        </ToneBadge>
      ),
    },
    { id: "steps", header: "Steps", align: "right", hideBelow: "md", cell: (a) => <span className="nums">{a.steps.length}</span> },
    { id: "runs", header: "Runs, 30 days", align: "right", cell: (a) => <span className="nums">{number(a.runs30d)}</span>, sortValue: (a) => a.runs30d },
    { id: "success", header: "Success", align: "right", hideBelow: "md", cell: (a) => <span className="nums">{percent(a.successRate, 1)}</span>, sortValue: (a) => a.successRate },
  ];

  const sync: DataTableColumn<SyncEvent>[] = [
    { id: "when", header: "When", cell: (e) => <span className="nums whitespace-nowrap text-muted-foreground">{relativeTime(e.at)}</span> },
    {
      id: "direction",
      header: "Direction",
      hideBelow: "md",
      cell: (e) => (
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <SyncDirectionIcon direction={e.direction} />
          {e.direction === "push" ? "App to GHL" : "GHL to app"}
        </span>
      ),
    },
    { id: "record", header: "Record", hideBelow: "lg", cell: (e) => SYNC_ENTITY[e.entity] },
    { id: "what", header: "What happened", className: "w-[44%] max-w-0", cell: (e) => <Stacked mono primary={e.summary} secondary={e.detail} /> },
    { id: "status", header: "Status", cell: (e) => <SyncStatusBadge status={e.status} /> },
    { id: "duration", header: "Took", align: "right", hideBelow: "xl", cell: (e) => (e.durationMs > 0 ? <span className="nums">{number(e.durationMs)} ms</span> : <Muted>—</Muted>) },
  ];

  return { appointments, leads, customers, estimates, jobs, conversations, expenses, team, automations, sync };
}

const COMPANY_COLUMNS: DataTableColumn<Company>[] = [
  {
    id: "company",
    header: "Company",
    className: "w-[28%] max-w-0",
    cell: (c) => (
      <span className="flex min-w-0 items-center gap-3">
        <CompanyAvatar company={c} />
        <Stacked primary={c.name} secondary={`${c.city}, ${c.state}`} />
      </span>
    ),
    sortValue: (c) => c.name,
  },
  { id: "plan", header: "Plan", hideBelow: "md", cell: (c) => PLAN_BY_ID[c.plan].name },
  { id: "modules", header: "Industries", hideBelow: "lg", cell: (c) => <ModuleList max={2} moduleIds={c.modules} /> },
  { id: "seats", header: "Seats", align: "right", hideBelow: "xl", cell: (c) => <span className="nums">{`${c.seatsUsed} / ${c.seatLimit}`}</span>, sortValue: (c) => c.seatsUsed },
  { id: "mrr", header: "MRR", align: "right", cell: (c) => <Money value={c.mrr} />, sortValue: (c) => c.mrr },
  { id: "health", header: "Health", align: "right", hideBelow: "lg", cell: (c) => <span className="nums">{c.health}</span>, sortValue: (c) => c.health },
  { id: "status", header: "Account", cell: (c) => <CompanyStatusBadge status={c.status} /> },
  { id: "ghl", header: "GoHighLevel", hideBelow: "md", cell: (c) => <GhlStatusBadge status={c.ghl.status} /> },
];

const AUDIT_COLUMNS: DataTableColumn<AuditEvent>[] = [
  { id: "when", header: "When", cell: (e) => <span className="nums whitespace-nowrap text-muted-foreground">{relativeTime(e.at)}</span> },
  { id: "action", header: "Event", className: "w-[60%] max-w-0", cell: (e) => <Stacked primary={e.action} secondary={e.target} /> },
  { id: "actor", header: "By", hideBelow: "md", cell: (e) => e.actor },
  { id: "kind", header: "Area", hideBelow: "lg", cell: (e) => humanize(e.kind) },
];

/* ── Lead sheet ────────────────────────────────────────────────────────── */

function LeadSheetBody({ lead, find }: { lead: Lead; find: Lookups }): ReactElement {
  const customer = find.customer(lead.customerId);
  const owner = find.member(lead.ownerId);
  const estimate = find.estimate(lead.estimateId);
  return (
    <>
      <div className="flex items-center justify-between gap-4 rounded-xl bg-muted p-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-muted-foreground text-xs">Estimated value</span>
          <Money className="font-semibold text-2xl leading-none tracking-tight" value={lead.value} />
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <StageBadge stage={lead.stage} />
          <span className="nums text-muted-foreground text-xs">{percent(STAGE_BY_ID[lead.stage].probability)} likely to close</span>
        </div>
      </div>

      {customer && (
        <section className="flex flex-col gap-3">
          <h3 className="font-semibold text-sm">Contact</h3>
          <DetailList>
            <DetailItem label="Phone">{customer.phone}</DetailItem>
            <DetailItem label="Email">{customer.email}</DetailItem>
            <DetailItem label="Address">{fullAddress(customer.address)}</DetailItem>
            <DetailItem label="Property">{customer.property}</DetailItem>
          </DetailList>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h3 className="font-semibold text-sm">Opportunity</h3>
        <DetailList columns={2}>
          <DetailItem label="Service">
            <ModuleBadge moduleId={lead.moduleId} withIcon />
          </DetailItem>
          <DetailItem label="Category">{lead.serviceCategory}</DetailItem>
          <DetailItem label="Priority">
            <PriorityBadge priority={lead.priority} />
          </DetailItem>
          <DetailItem label="Source">{LEAD_SOURCE[lead.source]}</DetailItem>
          <DetailItem label="Owner">
            {owner ? <PersonCell hue={owner.hue} initials={owner.initials} name={owner.name} size="xs" /> : "—"}
          </DetailItem>
          <DetailItem label="Next action">
            {lead.nextAction ? `${lead.nextAction.label} · ${relativeTime(lead.nextAction.dueAt)}` : "—"}
          </DetailItem>
        </DetailList>
        <p className="text-pretty text-muted-foreground text-sm">{lead.notes}</p>
      </section>

      {estimate && (
        <section className="flex flex-col gap-3">
          <h3 className="font-semibold text-sm">Estimate</h3>
          <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
            <Stacked mono primary={estimate.title} secondary={estimate.number} />
            <span className="flex shrink-0 items-center gap-2">
              <EstimateStatusBadge status={estimate.status} />
              <Money className="font-medium text-sm" value={estimateTotals(estimate).total} />
            </span>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
        <GhlChip>Opportunity</GhlChip>
        <span className="font-mono">{lead.ghlOpportunityId}</span>
      </div>
    </>
  );
}

/* ── The page ──────────────────────────────────────────────────────────── */

function Explorer(): ReactElement {
  const { resolved, toggle } = useTheme();
  const companies = useCompanies();
  const company = useCurrentCompany();
  const switchCompany = useSwitchCompany();
  const modules = useEnabledModules();
  const ws = useWorkspace();
  const actions = useWorkspaceActions();
  const find = useLookups();
  const sync = useSyncStatus();

  const [sheetOpen, setSheetOpen] = useState(false);
  // The id stays after closing so the sheet does not blank out while it animates away.
  const [sheetLeadId, setSheetLeadId] = useState<string | undefined>(undefined);
  const sheetLead = find.lead(sheetLeadId);

  const columns = useMemo(() => buildColumns(find), [find]);
  const today = useMemo(() => ws.appointments.filter((a) => isToday(a.start)), [ws.appointments]);
  const stages = useMemo(
    () =>
      PIPELINE_STAGES.map((stage) => {
        const leads = ws.leads.filter((lead) => lead.stage === stage.id).sort((a, b) => a.order - b.order);
        return { stage, leads, value: leads.reduce((sum, lead) => sum + lead.value, 0) };
      }),
    [ws.leads],
  );
  const activity = useMemo(
    () => ws.activity.map((item) => ({ ...item, actor: find.member(item.actorId) })),
    [ws.activity, find],
  );
  // Each calculator's headline numbers take a small search to work out, so they are computed once per catalog.
  const catalog = useMemo(
    () =>
      modules.map((mod) => {
        const calculator = ws.calculators[mod.id];
        return {
          mod,
          priceBook: ws.priceBook.filter((item) => item.moduleId === mod.id).length,
          templates: ws.estimateTemplates.filter((template) => template.moduleId === mod.id).length,
          published: calculator?.published ?? false,
          calculator: calculator ? calculatorStats(calculator) : undefined,
        };
      }),
    [modules, ws.calculators, ws.priceBook, ws.estimateTemplates],
  );

  const firstNewLead = stages.find((entry) => entry.stage.id === "new")?.leads[0];
  const firstThread = ws.conversations[0];
  const lastMessage = firstThread?.messages[firstThread.messages.length - 1];
  const nextTheme = resolved === "dark" ? "light" : "dark";

  /* Analytics: the last entry is the month to date, so "last month" is the one before it. */
  const { monthly, leadsBySource } = ws.analytics;
  const fullMonths = monthly.slice(0, -1);
  const last = monthly[monthly.length - 2];
  const previous = monthly[monthly.length - 3];
  const versus = `vs ${previous.label}`;
  const stats: StatCardProps[] = [
    { label: `Revenue, ${last.label}`, value: money(last.revenue), delta: change(last.revenue, previous.revenue), deltaLabel: versus, trend: fullMonths.map((m) => m.revenue) },
    { label: `New leads, ${last.label}`, value: number(last.leads), delta: change(last.leads, previous.leads), deltaLabel: versus, trend: fullMonths.map((m) => m.leads) },
    { label: `Win rate, ${last.label}`, value: percent(winRate(last)), delta: change(winRate(last), winRate(previous)), deltaLabel: versus, trend: fullMonths.map(winRate) },
    { label: `Expenses, ${last.label}`, value: money(last.expenses), delta: change(last.expenses, previous.expenses), deltaLabel: versus, invertDelta: true, trend: fullMonths.map((m) => m.expenses) },
  ];
  const trendLegend = [
    { label: "Revenue", color: CHART_COLORS[0] },
    { label: "Expenses", color: CHART_COLORS[1] },
  ];
  // BarSeries reads numbers from the top level of each row, so the per-module split is spread into it.
  const moduleRevenue = monthly.map((month) => ({ label: month.label, ...month.revenueByModule }));
  const moduleSeries = modules.map((mod) => ({ key: mod.id, label: mod.name, color: mod.tone.color }));
  const moduleTotals = modules.map((mod) => ({
    label: mod.name,
    value: monthly.reduce((sum, month) => sum + (month.revenueByModule[mod.id] ?? 0), 0),
    color: mod.tone.color,
  }));

  const platform = PLATFORM_METRICS[PLATFORM_METRICS.length - 1];
  const platformBefore = PLATFORM_METRICS[PLATFORM_METRICS.length - 2];
  const platformStats: StatCardProps[] = [
    { label: "Companies", value: number(platform.companies), delta: change(platform.companies, platformBefore.companies), deltaLabel: "vs last month", trend: PLATFORM_METRICS.map((m) => m.companies) },
    { label: "Monthly recurring revenue", value: money(platform.mrr), delta: change(platform.mrr, platformBefore.mrr), deltaLabel: "vs last month", trend: PLATFORM_METRICS.map((m) => m.mrr) },
    { label: "Active users", value: number(platform.activeUsers), delta: change(platform.activeUsers, platformBefore.activeUsers), deltaLabel: "vs last month", trend: PLATFORM_METRICS.map((m) => m.activeUsers) },
    { label: "Sync error rate", value: percent(platform.syncErrorRate, 2), delta: change(platform.syncErrorRate, platformBefore.syncErrorRate), deltaLabel: "vs last month", invertDelta: true, trend: PLATFORM_METRICS.map((m) => m.syncErrorRate) },
  ];

  const openLead = (lead: Lead): void => {
    setSheetLeadId(lead.id);
    setSheetOpen(true);
  };
  const stageIndex = sheetLead ? PIPELINE_STAGES.findIndex((stage) => stage.id === sheetLead.stage) : -1;
  const nextStage = sheetLead && OPEN_STAGE_IDS.includes(sheetLead.stage) ? PIPELINE_STAGES[stageIndex + 1] : undefined;

  return (
    <div className="min-h-svh bg-background">
      <Page>
        <PageHeader
          actions={
            <>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label={`Switch to ${nextTheme} theme`}
                      data-testid="theme-toggle"
                      onClick={toggle}
                      size="icon"
                      variant="ghost"
                    />
                  }
                >
                  {resolved === "dark" ? <SunIcon /> : <MoonIcon />}
                </TooltipTrigger>
                <TooltipPopup>Switch to {nextTheme} theme</TooltipPopup>
              </Tooltip>
              <FilterSelect
                label="Company"
                onChange={switchCompany}
                options={companies.map((option) => ({
                  value: option.id,
                  label: option.name,
                  icon: <CompanyAvatar company={option} size="sm" />,
                }))}
                value={company.id}
              />
            </>
          }
          backTo={{ label: "Launcher", to: paths.home }}
          description="The seeded workspace of every company, read through the store and shown in the shared components and the chart kit. Pick a company to see what the generator gave it; the buttons run real actions."
          eyebrow="Style guide"
          title="Data explorer"
        />

        {/* Keyed by company: tables start again on page one, unsorted, when the workspace changes. */}
        <Fragment key={company.id}>
          <SectionCard
            contentClassName="flex flex-col gap-5"
            footer={
              <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span>
                  {company.ghl.locationName} · pipeline “{company.ghl.pipelineName}” · {SYNC_STATE_LABEL[sync.state]}
                </span>
                <SyncedHint at={sync.lastSyncAt} />
              </span>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <CompanyAvatar company={company} size="xl" />
                <div className="flex min-w-0 flex-col">
                  <h2 className="truncate font-semibold text-base leading-6 tracking-tight">{company.name}</h2>
                  <p className="truncate text-muted-foreground text-sm leading-5">{company.tagline}</p>
                  <p className="nums truncate text-muted-foreground text-xs leading-5">
                    {company.city}, {company.state} · {PLAN_BY_ID[company.plan].name} plan · {company.seatsUsed} of{" "}
                    {company.seatLimit} seats
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <ModuleList moduleIds={company.modules} withIcon />
                <CompanyStatusBadge status={company.status} />
                <GhlStatusBadge status={company.ghl.status} />
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-t pt-5 sm:grid-cols-4 lg:grid-cols-8">
              {(
                [
                  ["Team", ws.team.length],
                  ["Customers", ws.customers.length],
                  ["Leads", ws.leads.length],
                  ["Appointments", ws.appointments.length],
                  ["Estimates", ws.estimates.length],
                  ["Jobs", ws.jobs.length],
                  ["Expenses", ws.expenses.length],
                  ["Conversations", ws.conversations.length],
                ] as const
              ).map(([label, value]) => (
                <div className="flex flex-col gap-0.5" key={label}>
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                  <dd className="nums font-semibold text-xl leading-6 tracking-tight">{number(value)}</dd>
                </div>
              ))}
            </dl>
          </SectionCard>

          <PageSection description="Real domain actions: each one records the sync event, the activity item and the toast." title="Try it">
            <div className="grid gap-4 lg:grid-cols-3">
              <SectionCard
                contentClassName="flex flex-wrap items-center justify-between gap-3"
                description={`Runs moveLead on the first card in “${STAGE_BY_ID.new.name}”.`}
                title="Move a lead"
              >
                <span className="min-w-0 flex-1 text-sm">
                  {firstNewLead ? (
                    <Stacked
                      primary={firstNewLead.title}
                      secondary={`${find.customer(firstNewLead.customerId)?.name ?? "—"} · ${money(firstNewLead.value)}`}
                    />
                  ) : (
                    <Muted>No new leads left to move.</Muted>
                  )}
                </span>
                <Button
                  data-testid="move-lead"
                  disabled={!firstNewLead}
                  onClick={() => {
                    if (firstNewLead) actions.moveLead(firstNewLead.id, "contacted");
                  }}
                  size="sm"
                >
                  Move to {STAGE_BY_ID.contacted.name}
                </Button>
              </SectionCard>

              <SectionCard
                contentClassName="flex flex-wrap items-center justify-between gap-3"
                description="Runs sendMessage in the most recent conversation."
                title="Send a message"
              >
                <span className="min-w-0 flex-1 text-sm">
                  {firstThread && lastMessage ? (
                    <Stacked
                      primary={`${find.customer(firstThread.customerId)?.name ?? "—"} · ${plural(firstThread.messages.length, "message")}`}
                      secondary={`${lastMessage.direction === "inbound" ? "Customer" : "Sent"}${lastMessage.status ? ` (${lastMessage.status})` : ""}: ${lastMessage.body}`}
                    />
                  ) : (
                    <Muted>No conversations yet.</Muted>
                  )}
                </span>
                <Button
                  data-testid="send-message"
                  disabled={!firstThread}
                  onClick={() => {
                    if (firstThread) actions.sendMessage(firstThread.id, "Thanks for the note. I'll confirm the details and get right back to you.");
                  }}
                  size="sm"
                  variant="outline"
                >
                  Send a reply
                </Button>
              </SectionCard>

              <SectionCard
                contentClassName="flex flex-wrap items-center justify-between gap-3"
                description="Runs syncNow: a pull from GoHighLevel."
                title="Sync with GoHighLevel"
              >
                <span className="min-w-0 flex-1 text-sm">
                  <Stacked
                    primary={SYNC_STATE_LABEL[sync.state]}
                    secondary={`${plural(sync.inFlight, "change")} in flight · ${plural(sync.issues, "issue")}`}
                  />
                </span>
                <Button data-testid="sync-now" onClick={() => actions.syncNow()} size="sm" variant="outline">
                  <RefreshCwIcon />
                  Sync now
                </Button>
              </SectionCard>
            </div>
          </PageSection>

          <PageSection description={`${last.label} against ${previous.label}; trends cover the last eleven full months.`} title="Analytics">
            <div className="grid gap-4 lg:grid-cols-3">
              <StatStrip className="lg:col-span-3" items={stats} />

              <SectionCard
                // The legend sits in the header from `sm` up and under the chart on phones.
                action={<ChartLegend className="max-sm:hidden" items={trendLegend} />}
                className="lg:col-span-2"
                description="Last 12 months, this month to date"
                title="Revenue and expenses"
              >
                <AreaTrend
                  axisFormat={moneyCompact}
                  data={monthly}
                  format={money}
                  series={[
                    { key: "revenue", label: "Revenue" },
                    { key: "expenses", label: "Expenses" },
                  ]}
                  xKey="label"
                />
                <ChartLegend className="mt-4 sm:hidden" items={trendLegend} />
              </SectionCard>

              <SectionCard description="Last 12 months" title="Revenue by industry">
                <Donut centerLabel="Revenue" data={moduleTotals} format={moneyCompact} legend="bottom" />
              </SectionCard>

              <SectionCard className="lg:col-span-2" description="Stacked, in the module colours" title="Revenue by industry, by month">
                <BarSeries axisFormat={moneyCompact} data={moduleRevenue} format={money} series={moduleSeries} stacked xKey="label" />
                <ChartLegend className="mt-4" items={moduleSeries.map((series) => ({ label: series.label, color: series.color }))} />
              </SectionCard>

              <SectionCard description="Every lead on the board" title="Lead sources">
                <BarList
                  items={leadsBySource.map((entry) => ({
                    label: LEAD_SOURCE[entry.source],
                    value: entry.count,
                    hint: `${number(entry.won)} won`,
                  }))}
                />
              </SectionCard>

              <SectionCard className="lg:col-span-3" description={`${last.label}: from new lead to accepted estimate`} title="Sales funnel">
                <Funnel
                  steps={[
                    { label: "Leads", value: last.leads },
                    { label: "Site visits", value: last.siteVisits },
                    { label: "Estimates sent", value: last.estimatesSent },
                    { label: "Accepted", value: last.estimatesAccepted, hint: `${plural(last.jobsCompleted, "job")} completed` },
                  ]}
                />
              </SectionCard>
            </div>
          </PageSection>

          <PageSection description="Every collection in the workspace. Headers sort, rows page, and a lead opens in the sheet." title="Records">
            <div className="flex flex-col gap-4">
              <SectionCard title={<CountTitle total={ws.leads.length}>Leads by stage</CountTitle>}>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4 lg:grid-cols-7">
                  {stages.map(({ stage, leads, value }) => (
                    <li className="flex min-w-0 flex-col gap-1" data-testid={`stage-${stage.id}`} key={stage.id}>
                      <StageBadge className="self-start" stage={stage.id} />
                      <span className="nums font-semibold text-xl leading-6 tracking-tight">{leads.length}</span>
                      <Money className="text-muted-foreground text-xs" value={value} />
                    </li>
                  ))}
                </ul>
              </SectionCard>

              <Records
                columns={columns.leads}
                description="Click a row for the lead's details"
                getRowId={(lead) => lead.id}
                mobileCard={(lead) => (
                  <div className="flex min-w-0 flex-col gap-2">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      {columns.leads[0].cell(lead)}
                      <Money className="pt-0.5 font-medium text-sm" value={lead.value} />
                    </div>
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5 ps-[2.625rem]">
                      <ModuleBadge moduleId={lead.moduleId} withIcon />
                      <StageBadge stage={lead.stage} />
                    </span>
                  </div>
                )}
                onRowClick={openLead}
                rows={ws.leads}
                title="Leads"
              />
              <Records
                columns={columns.appointments}
                description="In time order, with whoever is assigned"
                getRowId={(appointment) => appointment.id}
                phone={{ main: "visit", trailing: ["time", "status"] }}
                rows={today}
                title="Today's appointments"
                unpaged
              />
              <Records
                columns={columns.customers}
                getRowId={(customer) => customer.id}
                phone={{ main: "name", trailing: ["ltv"] }}
                rows={ws.customers}
                title="Customers"
              />
              <Records
                columns={columns.estimates}
                getRowId={(estimate) => estimate.id}
                phone={{ main: "estimate", trailing: ["total", "status"] }}
                rows={ws.estimates}
                title="Estimates"
              />
              <Records
                columns={columns.jobs}
                getRowId={(job) => job.id}
                phone={{ main: "job", trailing: ["revenue", "status"] }}
                rows={ws.jobs}
                title="Jobs"
              />
              <Records
                columns={columns.team}
                getRowId={(member) => member.id}
                phone={{ main: "member", trailing: ["status"] }}
                rows={ws.team}
                title="Team"
              />
              <Records
                columns={columns.conversations}
                getRowId={(thread) => thread.id}
                phone={{ main: "customer", trailing: ["when", "unread"] }}
                rows={ws.conversations}
                title="Conversations"
              />
              <Records
                columns={columns.expenses}
                getRowId={(expense) => expense.id}
                phone={{ main: "vendor", trailing: ["amount", "status"] }}
                rows={ws.expenses}
                title="Expenses"
              />
              <Records
                columns={columns.automations}
                getRowId={(automation) => automation.id}
                phone={{ main: "workflow", trailing: ["state"] }}
                rows={ws.automations}
                title="Automations"
              />
              <Records
                columns={columns.sync}
                footer={<SyncedHint at={sync.lastSyncAt} />}
                getRowId={(event) => event.id}
                phone={{ main: "what", trailing: ["status", "when"] }}
                rows={ws.syncEvents}
                title="Sync log"
              />
            </div>
          </PageSection>

          <PageSection description="What the office sees first, and what this company sells." title="Feed and catalog">
            <div className="grid gap-4 lg:grid-cols-3">
              <SectionCard title={<CountTitle total={ws.activity.length}>Activity</CountTitle>}>
                <ActivityFeed items={activity} limit={7} />
              </SectionCard>

              <SectionCard flush title={<CountTitle total={ws.notifications.length}>Notifications</CountTitle>}>
                <ul className="divide-y">
                  {ws.notifications.slice(0, 6).map((notification) => (
                    <li className="flex min-w-0 items-start gap-3 px-4 py-3 sm:px-5" key={notification.id}>
                      <span
                        aria-hidden
                        className={cn("mt-1.5 size-2 shrink-0 rounded-full", notification.read ? "bg-transparent" : "bg-brand")}
                      />
                      <Stacked primary={notification.title} secondary={notification.body} />
                      <span className="nums ms-auto shrink-0 whitespace-nowrap text-muted-foreground text-xs leading-5">
                        {relativeTime(notification.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </SectionCard>

              <SectionCard description="This company's copies of the module defaults" flush title="Catalog">
                {catalog.length === 0 ? (
                  <EmptyState compact description="Activate an industry module for this company first." title="No modules" />
                ) : (
                  <ul className="divide-y">
                    {catalog.map(({ mod, priceBook, templates, published, calculator }) => (
                      <li className="flex min-w-0 flex-col gap-2 px-4 py-3 sm:px-5" key={mod.id}>
                        <span className="flex min-w-0 items-center gap-3">
                          <ModuleIcon moduleId={mod.id} />
                          <Stacked
                            primary={mod.longName}
                            secondary={`${plural(mod.serviceCategories.length, "service")} · ${plural(mod.workflow.length, "workflow stage")}`}
                          />
                        </span>
                        <span className="nums flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-xs">
                          <span>{plural(priceBook, "price book item")}</span>
                          <span>{plural(templates, "template")}</span>
                          {calculator && (
                            <span>
                              Calculator <MoneyRange high={calculator.upTo} low={calculator.from} />
                            </span>
                          )}
                          {calculator && <ToneBadge tone={published ? "success" : "neutral"}>{published ? "Published" : "Draft"}</ToneBadge>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </div>
          </PageSection>
        </Fragment>

        <PageSection description="The operator's side: every company account, the monthly series and the audit log." title="Platform">
          <div className="flex flex-col gap-4">
            <StatStrip items={platformStats} />
            <Records
              columns={COMPANY_COLUMNS}
              description="Click a row to open that company's workspace above"
              getRowId={(row) => row.id}
              onRowClick={(row) => switchCompany(row.id)}
              phone={{ main: "company", trailing: ["status", "ghl"] }}
              rows={companies}
              title="Companies"
              unpaged
            />
            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard description="Month-end snapshots, last 12 months" title="Monthly recurring revenue">
                <AreaTrend axisFormat={moneyCompact} data={PLATFORM_METRICS} format={money} series={[{ key: "mrr", label: "MRR" }]} xKey="label" />
              </SectionCard>
              <Records
                columns={AUDIT_COLUMNS}
                description="Newest first"
                getRowId={(event) => event.id}
                phone={{ main: "action", trailing: ["when"] }}
                rows={AUDIT_EVENTS}
                title="Audit log"
              />
            </div>
          </div>
        </PageSection>
      </Page>

      <ResponsiveSheet
        className="flex flex-col gap-6"
        description={sheetLead?.title}
        footer={
          <>
            <Button onClick={() => setSheetOpen(false)} variant="outline">
              Close
            </Button>
            {sheetLead && nextStage && (
              <Button data-testid="advance-lead" onClick={() => actions.moveLead(sheetLead.id, nextStage.id)}>
                Move to {nextStage.name}
              </Button>
            )}
          </>
        }
        onOpenChange={setSheetOpen}
        open={sheetOpen && sheetLead !== undefined}
        title={sheetLead ? (find.customer(sheetLead.customerId)?.name ?? "Lead") : "Lead"}
      >
        {sheetLead && <LeadSheetBody find={find} lead={sheetLead} />}
      </ResponsiveSheet>
    </div>
  );
}

/**
 * Standalone today, a route inside the app router later: bring a router only
 * when there is none, because the header and the activity feed render `<Link>`s.
 */
export default function PreviewData(): ReactElement {
  const inRouter = useInRouterContext();
  if (inRouter) return <Explorer />;
  return (
    <MemoryRouter>
      <Explorer />
    </MemoryRouter>
  );
}

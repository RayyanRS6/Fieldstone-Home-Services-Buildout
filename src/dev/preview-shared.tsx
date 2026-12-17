/**
 * Dev style guide for src/components/shared — open /__preview/shared.
 * Everything runs on the inline sample data below (no store), so this page
 * keeps working while features change around it. The one exception is the
 * Companies card, which shows the real seeded accounts in their brand colours.
 */
import {
  BuildingIcon,
  CalendarClockIcon,
  CircleDollarSignIcon,
  HammerIcon,
  HashIcon,
  InboxIcon,
  LayoutGridIcon,
  MailIcon,
  MapPinIcon,
  MoonIcon,
  PhoneIcon,
  PlusIcon,
  ReceiptIcon,
  Rows3Icon,
  Rows4Icon,
  SearchXIcon,
  SunIcon,
  TargetIcon,
  UserRoundIcon,
} from "lucide-react";
import { type ReactElement, type ReactNode, useMemo, useState } from "react";
import { MemoryRouter, useInRouterContext } from "react-router";
import { paths } from "@/app/paths";
import { ActivityFeed, type ActivityFeedItem } from "@/components/shared/activity-feed";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { Delta } from "@/components/shared/delta";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { GhlChip, SyncDirectionIcon, SyncedHint } from "@/components/shared/ghl";
import { ModuleBadge, ModuleDot, ModuleIcon, ModuleList } from "@/components/shared/module-badge";
import { Money, MoneyRange } from "@/components/shared/money";
import { Page, PageHeader, PageSection } from "@/components/shared/page";
import { AvatarStack, PersonAvatar, PersonCell } from "@/components/shared/person";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard, type StatCardProps, StatStrip } from "@/components/shared/stat-card";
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
import { FilterChips, FilterSelect, SearchInput, Toolbar, ViewToggle } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { SEED_COMPANIES } from "@/data/companies";
import { LEAD_SOURCE, PRIORITY, type Tone } from "@/data/labels";
import { MODULES } from "@/data/modules";
import { OPEN_STAGE_IDS, PIPELINE_STAGES, STAGE_BY_ID } from "@/data/pipeline";
import { fullAddress, money, moneyCompact, number, percent, plural, relativeTime, shortAddress } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type {
  AppointmentStatus,
  Company,
  CompanyStatus,
  Customer,
  EstimateStatus,
  Expense,
  GhlStatus,
  JobStatus,
  Lead,
  MemberStatus,
  ModuleId,
  Priority,
  SyncEvent,
  SyncStatus,
  TeamMember,
} from "@/types";

/* ── Sample data ───────────────────────────────────────────────────────── */

const minutesAgo = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();
const HOUR = 60;
const DAY = 24 * HOUR;

type Person = Pick<TeamMember, "id" | "name" | "initials" | "hue" | "title" | "status" | "skills">;

const TEAM: Person[] = [
  { id: "tm_maya", name: "Maya Chen", initials: "MC", hue: 262, title: "Owner and general manager", status: "available", skills: ["hvac", "plumbing"] },
  { id: "tm_luis", name: "Luis Ortega", initials: "LO", hue: 205, title: "Lead HVAC technician", status: "on_job", skills: ["hvac"] },
  { id: "tm_priya", name: "Priya Raman", initials: "PR", hue: 338, title: "Sales consultant", status: "available", skills: ["hvac", "renovation"] },
  { id: "tm_dan", name: "Dan Kowalski", initials: "DK", hue: 152, title: "Dispatcher", status: "available", skills: [] },
  { id: "tm_tasha", name: "Tasha Brooks", initials: "TB", hue: 28, title: "Journeyman plumber", status: "en_route", skills: ["plumbing"] },
  { id: "tm_marcus", name: "Marcus Reed", initials: "MR", hue: 232, title: "Roofing crew lead", status: "off_duty", skills: ["roofing"] },
  { id: "tm_erin", name: "Erin Walsh", initials: "EW", hue: 88, title: "Estimator", status: "available", skills: ["electrical", "roofing"] },
];

const member = (id: string): Person => TEAM.find((person) => person.id === id) ?? TEAM[0];

/** Just the avatar fields — for places where a presence dot would be noise. */
const face = ({ name, initials, hue }: Person): Pick<Person, "name" | "initials" | "hue"> => ({ name, initials, hue });

interface LeadRow {
  lead: Pick<Lead, "id" | "title" | "moduleId" | "stage" | "value" | "source" | "priority" | "updatedAt">;
  customer: Pick<Customer, "name" | "initials" | "hue" | "email" | "phone" | "address" | "property" | "ghlContactId">;
  owner: Person;
}

const LEADS: LeadRow[] = [
  {
    lead: { id: "ld_1042", title: "Replace 3-ton AC and furnace", moduleId: "hvac", stage: "estimate_sent", value: 12480, source: "calculator", priority: "high", updatedAt: minutesAgo(12) },
    customer: { name: "Dana Whitfield", initials: "DW", hue: 18, email: "dana.whitfield@gmail.com", phone: "(512) 555-0142", address: { line1: "418 Juniper Ln", city: "Austin", state: "TX", zip: "78704" }, property: "2,400 sq ft · built 1998 · gas furnace", ghlContactId: "ct_8Hq2LmZx41" },
    owner: member("tm_priya"),
  },
  {
    lead: { id: "ld_1041", title: "Tankless water heater install", moduleId: "plumbing", stage: "negotiation", value: 4950, source: "google_ads", priority: "medium", updatedAt: minutesAgo(48) },
    customer: { name: "Robert Alvarez", initials: "RA", hue: 190, email: "r.alvarez@outlook.com", phone: "(512) 555-0188", address: { line1: "2207 Barton Hills Dr", city: "Austin", state: "TX", zip: "78704" }, property: "1,850 sq ft · built 2006 · 50 gal tank", ghlContactId: "ct_3Vd9QpRt07" },
    owner: member("tm_priya"),
  },
  {
    lead: { id: "ld_1040", title: "Full roof replacement, 28 squares", moduleId: "roofing", stage: "visit_scheduled", value: 18900, source: "referral", priority: "high", updatedAt: minutesAgo(2 * HOUR) },
    customer: { name: "Hannah Lindqvist", initials: "HL", hue: 300, email: "hannah@lindqvist.studio", phone: "(512) 555-0117", address: { line1: "96 Ridgecrest Ct", city: "Round Rock", state: "TX", zip: "78681" }, property: "3,100 sq ft · built 2001 · architectural shingle", ghlContactId: "ct_7Ny4KbWs22" },
    owner: member("tm_marcus"),
  },
  {
    lead: { id: "ld_1039", title: "Panel upgrade to 200A service", moduleId: "electrical", stage: "contacted", value: 3800, source: "website", priority: "medium", updatedAt: minutesAgo(3 * HOUR) },
    customer: { name: "Okafor Family Dental", initials: "OD", hue: 140, email: "office@okafordental.com", phone: "(512) 555-0163", address: { line1: "1500 W Anderson Ln", line2: "Suite 210", city: "Austin", state: "TX", zip: "78757" }, property: "Commercial · 4,200 sq ft · 125A panel", ghlContactId: "ct_1Zc6TfHy90" },
    owner: member("tm_erin"),
  },
  {
    lead: { id: "ld_1038", title: "Primary bathroom remodel", moduleId: "renovation", stage: "new", value: 27400, source: "calculator", priority: "high", updatedAt: minutesAgo(5 * HOUR) },
    customer: { name: "Grace Nakamura", initials: "GN", hue: 262, email: "grace.nakamura@icloud.com", phone: "(512) 555-0109", address: { line1: "730 Pecan Grove Rd", city: "Cedar Park", state: "TX", zip: "78613" }, property: "2,950 sq ft · built 2012 · 110 sq ft bath", ghlContactId: "ct_5Lw8XeJn63" },
    owner: member("tm_priya"),
  },
  {
    lead: { id: "ld_1037", title: "Ductless mini-split, 2 zones", moduleId: "hvac", stage: "won", value: 7250, source: "repeat", priority: "low", updatedAt: minutesAgo(DAY + 2 * HOUR) },
    customer: { name: "Tom Brennan", initials: "TB", hue: 48, email: "tbrennan@fastmail.com", phone: "(512) 555-0171", address: { line1: "55 Shoal Creek Blvd", city: "Austin", state: "TX", zip: "78757" }, property: "1,400 sq ft · built 1974 · detached studio", ghlContactId: "ct_9Ar3MvCk18" },
    owner: member("tm_luis"),
  },
  {
    lead: { id: "ld_1036", title: "Kitchen repipe and shutoff valves", moduleId: "plumbing", stage: "estimate_sent", value: 6120, source: "phone", priority: "medium", updatedAt: minutesAgo(2 * DAY) },
    customer: { name: "Sofia Marchetti", initials: "SM", hue: 350, email: "sofia.marchetti@gmail.com", phone: "(512) 555-0126", address: { line1: "3312 Windsor Rd", city: "Austin", state: "TX", zip: "78703" }, property: "2,100 sq ft · built 1962 · galvanized supply", ghlContactId: "ct_2Bd7GsPq55" },
    owner: member("tm_tasha"),
  },
  {
    lead: { id: "ld_1035", title: "Level 2 EV charger install", moduleId: "electrical", stage: "won", value: 1650, source: "facebook", priority: "low", updatedAt: minutesAgo(3 * DAY) },
    customer: { name: "Jerome Banks", initials: "JB", hue: 215, email: "jerome.banks@hey.com", phone: "(512) 555-0194", address: { line1: "812 Maplewood Ave", city: "Pflugerville", state: "TX", zip: "78660" }, property: "2,300 sq ft · built 2018 · attached garage", ghlContactId: "ct_6Uf1NxDa37" },
    owner: member("tm_erin"),
  },
  {
    lead: { id: "ld_1034", title: "Storm damage repair, ridge and flashing", moduleId: "roofing", stage: "lost", value: 5300, source: "google_ads", priority: "medium", updatedAt: minutesAgo(5 * DAY) },
    customer: { name: "Linda Cho", initials: "LC", hue: 110, email: "lindacho@yahoo.com", phone: "(512) 555-0150", address: { line1: "1209 Brushy Creek Trl", city: "Leander", state: "TX", zip: "78641" }, property: "2,650 sq ft · built 2009 · 3-tab shingle", ghlContactId: "ct_4Eo5RiVb81" },
    owner: member("tm_marcus"),
  },
];

type Segment = "all" | "open" | "won" | "lost";

const inSegment = (row: LeadRow, segment: Segment): boolean => {
  if (segment === "all") return true;
  if (segment === "open") return OPEN_STAGE_IDS.includes(row.lead.stage);
  return row.lead.stage === segment;
};

type Period = "month" | "quarter" | "year";

/** `volume` scales the monthly counts so switching the period changes the numbers, not just the wording. */
const PERIODS: Record<Period, { label: string; versus: string; volume: number }> = {
  month: { label: "This month", versus: "vs last month", volume: 1 },
  quarter: { label: "This quarter", versus: "vs last quarter", volume: 2.9 },
  year: { label: "This year", versus: "vs last year", volume: 11.4 },
};
const PERIOD_ORDER: Period[] = ["month", "quarter", "year"];
const PERIOD_OPTIONS = PERIOD_ORDER.map((value) => ({ value, label: PERIODS[value].label }));

function stripStats(period: Period): StatCardProps[] {
  const { versus, volume } = PERIODS[period];
  return [
    { label: "New leads", value: number(Math.round(64 * volume)), delta: 0.125, deltaLabel: versus, trend: [38, 41, 40, 47, 45, 52, 57, 64] },
    { label: "Estimates sent", value: number(Math.round(41 * volume)), delta: 0.051, deltaLabel: versus, trend: [30, 33, 31, 36, 35, 39, 38, 41] },
    { label: "Win rate", value: percent(0.38), delta: -0.024, deltaLabel: versus, trend: [41, 43, 40, 42, 41, 39, 40, 38] },
    { label: "Avg. job value", value: money(6840), delta: 0.082, deltaLabel: versus, trend: [5900, 6100, 6050, 6300, 6250, 6500, 6600, 6840] },
  ];
}

const STAT_CARDS: (StatCardProps & { id: string })[] = [
  { id: "revenue", label: "Revenue this month", value: money(84200), delta: 0.104, deltaLabel: "vs last month", hint: "89% of the $95K goal", icon: CircleDollarSignIcon, trend: [52, 58, 55, 63, 61, 70, 76, 84], href: paths.app.finance },
  { id: "pipeline", label: "Open pipeline", value: moneyCompact(212600), delta: 0.048, deltaLabel: "vs last month", hint: "37 leads · $118K weighted", icon: TargetIcon, trend: [180, 176, 188, 195, 190, 201, 207, 213] },
  { id: "jobs", label: "Jobs in progress", value: number(12), delta: 0, deltaLabel: "same as last week", hint: "4 more start this week", icon: HammerIcon, trend: [11, 13, 12, 12, 14, 12, 11, 12] },
  { id: "costs", label: "Job costs", value: money(31450), delta: 0.063, deltaLabel: "vs last month", hint: "37% of revenue", invertDelta: true, icon: ReceiptIcon, trend: [24, 26, 25, 27, 29, 28, 30, 31] },
];

const ACTIVITY: ActivityFeedItem[] = [
  { id: "ac_1", at: minutesAgo(12), kind: "lead", actor: member("tm_priya"), text: "moved Dana Whitfield to Estimate sent", href: paths.app.lead("ld_1042") },
  { id: "ac_2", at: minutesAgo(26), kind: "estimate", text: "estimate EST-1042 was viewed by Dana Whitfield", href: paths.app.estimate("est_1042") },
  { id: "ac_3", at: minutesAgo(64), kind: "appointment", actor: member("tm_luis"), text: "completed the site visit at 418 Juniper Ln" },
  { id: "ac_4", at: minutesAgo(2 * HOUR + 10), kind: "automation", text: "workflow “Estimate follow-up” sent an SMS to Robert Alvarez" },
  { id: "ac_5", at: minutesAgo(3 * HOUR + 25), kind: "expense", actor: member("tm_tasha"), text: "logged $486.20 at Ferguson Supply for JOB-2087" },
  { id: "ac_6", at: minutesAgo(DAY + HOUR), kind: "job", actor: member("tm_marcus"), text: "marked JOB-2079 as completed", href: paths.app.job("job_2079") },
  { id: "ac_7", at: minutesAgo(2 * DAY), kind: "sync", text: "14 contacts were pulled from GoHighLevel" },
];

const SYNC_LOG: Pick<SyncEvent, "id" | "at" | "direction" | "summary" | "status" | "detail">[] = [
  { id: "sy_1", at: minutesAgo(1), direction: "push", summary: "Dana Whitfield moved to Estimate sent", status: "syncing", detail: "PUT /opportunities/:id" },
  { id: "sy_2", at: minutesAgo(9), direction: "pull", summary: "Inbound SMS from Robert Alvarez", status: "success", detail: "Webhook · InboundMessage" },
  { id: "sy_3", at: minutesAgo(47), direction: "push", summary: "Site visit booked for Hannah Lindqvist", status: "retrying", detail: "POST /calendars/events · 429" },
  { id: "sy_4", at: minutesAgo(3 * HOUR), direction: "pull", summary: "Phone number changed on Grace Nakamura", status: "conflict", detail: "Webhook · ContactUpdate" },
];

const JOB_STATUSES: JobStatus[] = ["scheduled", "in_progress", "on_hold", "completed", "invoiced", "cancelled"];
const APPOINTMENT_STATUSES: AppointmentStatus[] = ["scheduled", "confirmed", "en_route", "in_progress", "completed", "cancelled", "no_show"];
const ESTIMATE_STATUSES: EstimateStatus[] = ["draft", "sent", "viewed", "accepted", "declined", "expired"];
const COMPANY_STATUSES: CompanyStatus[] = ["active", "trial", "onboarding", "past_due", "suspended"];
const GHL_STATUSES: GhlStatus[] = ["connected", "degraded", "disconnected", "pending"];
const SYNC_STATUSES: SyncStatus[] = ["syncing", "success", "retrying", "failed", "conflict"];
const MEMBER_STATUSES: MemberStatus[] = ["available", "en_route", "on_job", "off_duty"];
const PRIORITIES: Priority[] = ["low", "medium", "high"];
const EXPENSE_STATUSES: Expense["status"][] = ["approved", "pending", "rejected"];
const TONES: Tone[] = ["neutral", "info", "success", "warning", "error", "brand"];
const MODULE_IDS: ModuleId[] = MODULES.map((mod) => mod.id);

/**
 * The real seeded accounts, one per account status — between them they also
 * show every GoHighLevel connection state. (A static seed, not the store.)
 */
const COMPANIES: Company[] = COMPANY_STATUSES.flatMap(
  (status) => SEED_COMPANIES.find((company) => company.status === status) ?? [],
);

type GalleryGroup = "all" | "stats" | "lists" | "panels" | "identity";

const GROUPS: { value: GalleryGroup; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "stats", label: "Stats" },
  { value: "lists", label: "Lists" },
  { value: "panels", label: "Panels" },
  { value: "identity", label: "Identity" },
];

/* ── Small gallery helpers ─────────────────────────────────────────────── */

/** Component names under a section title, set in mono like code. Dropped on phones, where they only add noise. */
function Names({ children }: { children: string }): ReactElement {
  return <span className="font-mono text-xs max-sm:hidden">{children}</span>;
}

function BadgeRow({ children }: { children: ReactNode }): ReactElement {
  return <span className="flex flex-wrap items-center gap-1.5">{children}</span>;
}

function Specimen({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-muted-foreground text-xs">{label}</span>
      <div className={cn("flex min-w-0 flex-wrap items-center gap-3", className)}>{children}</div>
    </div>
  );
}

/* ── Stats ─────────────────────────────────────────────────────────────── */

function StatsSection(): ReactElement {
  const [period, setPeriod] = useState<Period>("month");
  return (
    <PageSection
      action={<FilterSelect label="Period" onChange={setPeriod} options={PERIOD_OPTIONS} value={period} />}
      description={<Names>StatStrip · StatCard · Delta</Names>}
      title="Stats"
    >
      {/* One grid, so the strip and the tiles are spaced like the tiles are from each other (gap-4). */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatStrip className="col-span-2 lg:col-span-4" items={stripStats(period)} />
        {STAT_CARDS.map(({ id, ...stat }) => (
          <StatCard key={id} {...stat} />
        ))}
      </div>
    </PageSection>
  );
}

/* ── Lists ─────────────────────────────────────────────────────────────── */

function LeadCard({ row }: { row: LeadRow }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <PersonCell {...row.customer} secondary={row.lead.title} />
        <Money className="pt-0.5 font-medium text-sm" value={row.lead.value} />
      </div>
      {/* Indented to the text column: avatar width + gap. */}
      <div className="flex items-center justify-between gap-3 ps-[2.625rem]">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <ModuleBadge moduleId={row.lead.moduleId} withIcon />
          <StageBadge stage={row.lead.stage} />
        </span>
        <span className="nums shrink-0 text-muted-foreground text-xs">{relativeTime(row.lead.updatedAt)}</span>
      </div>
    </div>
  );
}

const LEAD_COLUMNS: DataTableColumn<LeadRow>[] = [
  {
    id: "lead",
    header: "Lead",
    // max-w-0 lets the widest column give way first, so long titles truncate instead of stretching the table.
    className: "w-[34%] max-w-0",
    cell: (row) => <PersonCell {...row.customer} secondary={row.lead.title} />,
    sortValue: (row) => row.customer.name,
  },
  {
    id: "module",
    header: "Service",
    hideBelow: "md",
    cell: (row) => <ModuleBadge moduleId={row.lead.moduleId} withIcon />,
    sortValue: (row) => row.lead.moduleId,
  },
  {
    id: "stage",
    header: "Stage",
    cell: (row) => <StageBadge stage={row.lead.stage} />,
    sortValue: (row) => PIPELINE_STAGES.findIndex((stage) => stage.id === row.lead.stage),
  },
  {
    id: "priority",
    header: "Priority",
    hideBelow: "lg",
    cell: (row) => <PriorityBadge priority={row.lead.priority} />,
    sortValue: (row) => PRIORITIES.indexOf(row.lead.priority),
  },
  {
    id: "owner",
    header: "Owner",
    hideBelow: "lg",
    cell: (row) => <PersonCell {...face(row.owner)} size="sm" />,
    sortValue: (row) => row.owner.name,
  },
  {
    id: "value",
    header: "Value",
    align: "right",
    cell: (row) => <Money className="font-medium" value={row.lead.value} />,
    sortValue: (row) => row.lead.value,
  },
  {
    id: "updated",
    header: "Updated",
    align: "right",
    hideBelow: "xl",
    cell: (row) => <span className="nums text-muted-foreground">{relativeTime(row.lead.updatedAt)}</span>,
    sortValue: (row) => Date.parse(row.lead.updatedAt),
  },
];

/** Dense rows are one line tall: the request gets its own column instead of sitting under the name. */
const COMPACT_LEAD_COLUMNS: DataTableColumn<LeadRow>[] = [
  {
    id: "lead",
    header: "Lead",
    cell: (row) => <PersonCell {...row.customer} size="xs" />,
    sortValue: (row) => row.customer.name,
  },
  {
    id: "request",
    header: "Request",
    className: "w-[30%] max-w-0 truncate text-muted-foreground",
    hideBelow: "md",
    cell: (row) => row.lead.title,
    sortValue: (row) => row.lead.title,
  },
  ...LEAD_COLUMNS.slice(1).map((column) =>
    column.id === "owner"
      ? { ...column, cell: (row: LeadRow) => <PersonCell {...face(row.owner)} size="xs" /> }
      : column,
  ),
];

type LeadView = "table" | "compact" | "cards";

function LeadsSection({ onOpenLead }: { onOpenLead: (row: LeadRow) => void }): ReactElement {
  const [segment, setSegment] = useState<Segment>("all");
  const [query, setQuery] = useState("");
  const [moduleFilter, setModuleFilter] = useState<ModuleId | "all">("all");
  const [priority, setPriority] = useState<Priority | "all">("all");
  const [view, setView] = useState<LeadView>("table");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return LEADS.filter(
      (row) =>
        inSegment(row, segment) &&
        (moduleFilter === "all" || row.lead.moduleId === moduleFilter) &&
        (priority === "all" || row.lead.priority === priority) &&
        (needle === "" || `${row.customer.name} ${row.lead.title}`.toLowerCase().includes(needle)),
    );
  }, [segment, query, moduleFilter, priority]);

  const clearFilters = (): void => {
    setQuery("");
    setSegment("all");
    setModuleFilter("all");
    setPriority("all");
  };

  const empty = (
    <EmptyState
      action={
        <Button onClick={clearFilters} size="sm" variant="outline">
          Clear filters
        </Button>
      }
      compact
      description="No leads match this search and these filters."
      icon={SearchXIcon}
      title="No matching leads"
    />
  );

  const summary = `${plural(filtered.length, "lead")} · ${money(filtered.reduce((sum, row) => sum + row.lead.value, 0))} in estimates`;

  return (
    <PageSection
      action={
        <Button size="sm" variant="outline">
          <PlusIcon />
          New lead
        </Button>
      }
      description={<Names>FilterChips · Toolbar · SearchInput · FilterSelect · ViewToggle · DataTable</Names>}
      title="Lists"
    >
      <FilterChips
        onChange={setSegment}
        options={[
          { value: "all", label: "All leads", count: LEADS.length },
          { value: "open", label: "Open", count: LEADS.filter((row) => inSegment(row, "open")).length },
          { value: "won", label: "Won", count: LEADS.filter((row) => inSegment(row, "won")).length },
          { value: "lost", label: "Lost", count: LEADS.filter((row) => inSegment(row, "lost")).length },
        ]}
        value={segment}
      />
      {/* Phones: search and view toggle share the first row, filters take the second. Tablets: one row, search flexes. */}
      <Toolbar>
        <SearchInput
          className="flex-[1_1_12rem] lg:w-64 lg:flex-none"
          onChange={setQuery}
          placeholder="Search leads"
          value={query}
        />
        <ViewToggle
          className="sm:order-last sm:ml-auto"
          onChange={setView}
          options={[
            { value: "table", label: "Table", icon: Rows3Icon },
            { value: "compact", label: "Compact table", icon: Rows4Icon },
            { value: "cards", label: "Cards", icon: LayoutGridIcon },
          ]}
          value={view}
        />
        <FilterSelect
          allLabel="All"
          label="Service"
          onChange={setModuleFilter}
          options={MODULES.filter((mod) => mod.status === "live").map((mod) => ({
            value: mod.id,
            label: mod.name,
            icon: <ModuleDot moduleId={mod.id} />,
          }))}
          value={moduleFilter}
        />
        <FilterSelect
          allLabel="Any"
          label="Priority"
          onChange={setPriority}
          options={PRIORITIES.map((value) => ({ value, label: PRIORITY[value].label }))}
          value={priority}
        />
      </Toolbar>

      {view === "cards" ? (
        filtered.length === 0 ? (
          <SectionCard>{empty}</SectionCard>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((row) => (
              <SectionCard key={row.lead.id}>
                <LeadCard row={row} />
              </SectionCard>
            ))}
          </div>
        )
      ) : (
        <SectionCard
          description={summary}
          flush
          footer={
            <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span>Stages mirror the “Sales pipeline” in GoHighLevel.</span>
              <SyncedHint at={LEADS[0].lead.updatedAt} />
            </span>
          }
          title="Leads"
        >
          {/* Keyed: the two tables keep separate sort and page state. */}
          {view === "table" ? (
            <DataTable
              columns={LEAD_COLUMNS}
              empty={empty}
              getRowId={(row) => row.lead.id}
              key="table"
              mobileCard={(row) => <LeadCard row={row} />}
              onRowClick={onOpenLead}
              pageSize={6}
              rows={filtered}
            />
          ) : (
            <DataTable
              className="max-h-72"
              columns={COMPACT_LEAD_COLUMNS}
              dense
              empty={empty}
              getRowId={(row) => row.lead.id}
              initialSort={{ id: "value", direction: "desc" }}
              key="compact"
              onRowClick={onOpenLead}
              rows={filtered}
              stickyHeader
            />
          )}
        </SectionCard>
      )}
    </PageSection>
  );
}

/* ── Panels ────────────────────────────────────────────────────────────── */

function PanelsSection(): ReactElement {
  const customer = LEADS[0].customer;
  return (
    <PageSection description={<Names>SectionCard · ActivityFeed · DetailList · EmptyState</Names>} title="Panels">
      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard
          action={
            <Button className="-me-2" size="sm" variant="ghost">
              View all
            </Button>
          }
          description="Across the office and the field"
          title="Recent activity"
        >
          <ActivityFeed items={ACTIVITY} />
        </SectionCard>

        <SectionCard
          action={<GhlChip>Contact</GhlChip>}
          contentClassName="flex flex-col gap-5"
          description="Short facts stacked, properties in rows"
          footer={<SyncedHint at={minutesAgo(2)} />}
          title={customer.name}
        >
          <DetailList columns={2}>
            <DetailItem label="Lifetime value">
              <Money className="font-medium" value={18640} />
            </DetailItem>
            <DetailItem label="Open estimate">
              <MoneyRange high={13900} low={11200} />
            </DetailItem>
            <DetailItem label="Jobs completed">
              <span className="nums">3</span>
            </DetailItem>
            <DetailItem label="Customer since">March 2023</DetailItem>
          </DetailList>
          <hr className="border-border" />
          <DetailList>
            <DetailItem icon={PhoneIcon} label="Phone">
              {customer.phone}
            </DetailItem>
            <DetailItem icon={MailIcon} label="Email">
              {customer.email}
            </DetailItem>
            <DetailItem icon={MapPinIcon} label="Address">
              {fullAddress(customer.address)}
            </DetailItem>
            <DetailItem icon={UserRoundIcon} label="Owner">
              <PersonCell {...face(LEADS[0].owner)} size="xs" />
            </DetailItem>
            <DetailItem icon={CalendarClockIcon} label="Next visit">
              Thu, 9:30 – 11:00 AM
            </DetailItem>
            <DetailItem icon={HashIcon} label="GHL contact">
              <span className="font-mono text-[13px]">{customer.ghlContactId}</span>
            </DetailItem>
          </DetailList>
        </SectionCard>

        <SectionCard description="Empty and zero states are designed" title="Unassigned leads">
          <EmptyState
            action={
              <Button size="sm" variant="outline">
                <PlusIcon />
                Add a lead
              </Button>
            }
            description="New requests from the price calculator and GoHighLevel forms land here until someone picks them up."
            icon={InboxIcon}
            title="Nothing waiting"
          />
        </SectionCard>
      </div>
    </PageSection>
  );
}

/* ── Identity ──────────────────────────────────────────────────────────── */

function StatusBadgesCard(): ReactElement {
  return (
    <SectionCard description="Labels and tones come from data/labels" title="Status badges">
      <DetailList>
        <DetailItem label="Job">
          <BadgeRow>
            {JOB_STATUSES.map((status) => (
              <JobStatusBadge key={status} status={status} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Appointment">
          <BadgeRow>
            {APPOINTMENT_STATUSES.map((status) => (
              <AppointmentStatusBadge key={status} status={status} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Estimate">
          <BadgeRow>
            {ESTIMATE_STATUSES.map((status) => (
              <EstimateStatusBadge key={status} status={status} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Expense">
          <BadgeRow>
            {EXPENSE_STATUSES.map((status) => (
              <ExpenseStatusBadge key={status} status={status} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Priority">
          <BadgeRow>
            {PRIORITIES.map((value) => (
              <PriorityBadge key={value} priority={value} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Pipeline stage">
          <BadgeRow>
            {PIPELINE_STAGES.map((stage) => (
              <StageBadge key={stage.id} stage={stage.id} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Company">
          <BadgeRow>
            {COMPANY_STATUSES.map((status) => (
              <CompanyStatusBadge key={status} status={status} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Team member">
          <BadgeRow>
            {MEMBER_STATUSES.map((status) => (
              <MemberStatusBadge key={status} status={status} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="GHL connection">
          <BadgeRow>
            {GHL_STATUSES.map((status) => (
              <GhlStatusBadge key={status} status={status} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Sync event">
          <BadgeRow>
            {SYNC_STATUSES.map((status) => (
              <SyncStatusBadge key={status} status={status} />
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Tones">
          <BadgeRow>
            {TONES.map((tone) => (
              <ToneBadge dot key={tone} tone={tone}>
                {tone.charAt(0).toUpperCase() + tone.slice(1)}
              </ToneBadge>
            ))}
          </BadgeRow>
        </DetailItem>
        <DetailItem label="Delta">
          <BadgeRow>
            <Delta value={0.104} />
            <Delta value={-0.032} />
            <Delta value={0} />
            <Delta invert value={0.063} />
            <Delta invert value={-0.041} />
          </BadgeRow>
        </DetailItem>
      </DetailList>
    </SectionCard>
  );
}

function PeopleCard({ className }: { className?: string }): ReactElement {
  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col gap-5"
      description="Tints are derived from each person's hue"
      title="People"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Specimen label="PersonAvatar · xs to xl">
          <PersonAvatar {...face(TEAM[0])} size="xs" />
          <PersonAvatar {...face(TEAM[1])} size="sm" />
          <PersonAvatar {...face(TEAM[2])} size="md" />
          <PersonAvatar {...face(TEAM[3])} size="lg" />
          <PersonAvatar {...face(TEAM[4])} size="xl" />
        </Specimen>
        <Specimen label="With status">
          <PersonAvatar {...TEAM[0]} size="lg" />
          <PersonAvatar {...TEAM[4]} size="lg" />
          <PersonAvatar {...TEAM[1]} size="lg" />
          <PersonAvatar {...TEAM[5]} size="lg" />
        </Specimen>
        <Specimen label="AvatarStack · sm, md, lg">
          <AvatarStack max={3} people={TEAM} size="sm" />
          <AvatarStack people={TEAM} />
          <AvatarStack people={TEAM.slice(0, 3)} size="lg" />
        </Specimen>
        <Specimen label="Derived from a name only">
          <PersonAvatar name="Dana Whitfield" />
          <PersonAvatar name="Robert Alvarez" />
          <PersonAvatar name="Hannah Lindqvist" />
          <PersonAvatar name="Okafor Family Dental" />
        </Specimen>
      </div>
      <Specimen className="gap-x-8" label="PersonCell · xs, sm, md, xl">
        <PersonCell {...face(TEAM[6])} size="xs" />
        <PersonCell {...face(TEAM[3])} size="sm" />
        <PersonCell {...face(TEAM[2])} secondary="(512) 555-0131" />
        <PersonCell {...TEAM[1]} secondary={TEAM[1].title} size="xl" />
      </Specimen>
      <hr className="border-border" />
      <ul className="flex flex-col gap-3">
        {TEAM.map((person) => (
          <li className="flex min-w-0 items-center justify-between gap-3" key={person.id}>
            <PersonCell {...person} secondary={person.title} size="lg" />
            <span className="flex shrink-0 items-center gap-2">
              <ModuleList className="max-sm:hidden" max={1} moduleIds={person.skills} />
              <MemberStatusBadge status={person.status} />
            </span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function ModulesCard(): ReactElement {
  return (
    <SectionCard
      contentClassName="flex flex-col gap-5"
      description="One colour and icon per industry, everywhere"
      title="Industry modules"
    >
      <ul className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {MODULES.map((mod) => (
          <li className="flex min-w-0 items-center gap-3" key={mod.id}>
            <ModuleIcon moduleId={mod.id} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium text-sm leading-5">{mod.longName}</span>
              <span className="flex items-center gap-1.5 text-muted-foreground text-xs leading-4">
                <ModuleDot moduleId={mod.id} />
                {mod.status === "live" ? "Live" : "Coming soon"}
              </span>
            </span>
            <ModuleBadge moduleId={mod.id} withIcon />
          </li>
        ))}
      </ul>
      <hr className="border-border" />
      <div className="grid gap-5 sm:grid-cols-2">
        <Specimen label="ModuleIcon · sm, md, lg">
          <ModuleIcon moduleId="hvac" size="sm" />
          <ModuleIcon moduleId="plumbing" size="md" />
          <ModuleIcon moduleId="roofing" size="lg" />
        </Specimen>
        <Specimen label="ModuleBadge · sm, md, lg">
          <ModuleBadge moduleId="renovation" size="sm" />
          <ModuleBadge moduleId="electrical" />
          <ModuleBadge moduleId="hvac" size="lg" withIcon />
        </Specimen>
        <Specimen label="ModuleList · max 3">
          <ModuleList max={3} moduleIds={MODULE_IDS} />
        </Specimen>
        <Specimen label="ModuleList · with icons">
          <ModuleList moduleIds={["hvac", "plumbing"]} withIcon />
        </Specimen>
      </div>
    </SectionCard>
  );
}

function GoHighLevelCard(): ReactElement {
  return (
    <SectionCard
      description="Two-way sync affordances — never the GoHighLevel logo"
      flush
      footer={
        <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <SyncedHint at={minutesAgo(2)} />
          <SyncedHint />
        </span>
      }
      title={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          GoHighLevel
          <GhlChip />
          <GhlChip>Estimate follow-up</GhlChip>
        </span>
      }
    >
      <ul className="divide-y">
        {SYNC_LOG.map((event) => (
          <li className="flex min-w-0 items-center gap-3 px-4 py-3 sm:px-5" key={event.id}>
            <SyncDirectionIcon direction={event.direction} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm leading-5">{event.summary}</span>
              <span className="truncate font-mono text-muted-foreground text-xs leading-4">{event.detail}</span>
            </span>
            <SyncStatusBadge status={event.status} />
            <span className="nums w-14 shrink-0 text-right text-muted-foreground text-xs max-sm:hidden">
              {relativeTime(event.at)}
            </span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function CompaniesCard({ className }: { className?: string }): ReactElement {
  return (
    <SectionCard
      className={className}
      description="The tenant's logo stand-in, in its brand colour"
      flush
      title="Companies"
    >
      <ul className="divide-y">
        {COMPANIES.map((company) => (
          <li className="flex min-w-0 items-center gap-3 px-4 py-3 sm:px-5" key={company.id}>
            <CompanyAvatar company={company} size="lg" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium text-sm leading-5">{company.name}</span>
              <span className="truncate text-muted-foreground text-xs leading-4">
                {company.city}, {company.state} · {plural(company.modules.length, "module")}
              </span>
            </span>
            <ModuleList className="max-md:hidden" max={2} moduleIds={company.modules} />
            <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-1.5">
              <CompanyStatusBadge status={company.status} />
              <GhlStatusBadge status={company.ghl.status} />
            </span>
          </li>
        ))}
        <li className="px-4 py-4 sm:px-5">
          <Specimen label="CompanyAvatar · sm, md, lg, xl">
            <CompanyAvatar company={COMPANIES[0]} size="sm" />
            <CompanyAvatar company={COMPANIES[1]} size="md" />
            <CompanyAvatar company={COMPANIES[2]} size="lg" />
            <CompanyAvatar company={COMPANIES[3]} size="xl" />
          </Specimen>
        </li>
      </ul>
    </SectionCard>
  );
}

function IdentitySection(): ReactElement {
  return (
    <PageSection
      description={<Names>Status badges · ModuleBadge · PersonAvatar · CompanyAvatar · GhlChip</Names>}
      title="Identity"
    >
      {/* Two independent columns: cards keep their natural height and the last one in each takes up the slack. */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <StatusBadgesCard />
          <PeopleCard className="flex-1" />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <ModulesCard />
          <GoHighLevelCard />
          <CompaniesCard className="flex-1" />
        </div>
      </div>
    </PageSection>
  );
}

/* ── Lead sheet ────────────────────────────────────────────────────────── */

function LeadSheetBody({ row }: { row: LeadRow }): ReactElement {
  const stage = STAGE_BY_ID[row.lead.stage];
  return (
    <>
      <div className="flex items-center justify-between gap-4 rounded-xl bg-muted p-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-muted-foreground text-xs">Estimated value</span>
          <Money className="font-semibold text-2xl leading-none tracking-tight" value={row.lead.value} />
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <StageBadge stage={row.lead.stage} />
          <span className="nums text-muted-foreground text-xs">{percent(stage.probability)} likely to close</span>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h3 className="font-semibold text-sm">Contact</h3>
        <DetailList>
          <DetailItem icon={PhoneIcon} label="Phone">
            {row.customer.phone}
          </DetailItem>
          <DetailItem icon={MailIcon} label="Email">
            {row.customer.email}
          </DetailItem>
          <DetailItem icon={MapPinIcon} label="Address">
            {fullAddress(row.customer.address)}
          </DetailItem>
          <DetailItem icon={BuildingIcon} label="Property">
            {row.customer.property}
          </DetailItem>
        </DetailList>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-semibold text-sm">Opportunity</h3>
        <DetailList columns={2}>
          <DetailItem label="Service">
            <ModuleBadge moduleId={row.lead.moduleId} withIcon />
          </DetailItem>
          <DetailItem label="Priority">
            <PriorityBadge priority={row.lead.priority} />
          </DetailItem>
          <DetailItem label="Source">{LEAD_SOURCE[row.lead.source]}</DetailItem>
          <DetailItem label="Owner">
            <PersonCell {...face(row.owner)} size="xs" />
          </DetailItem>
        </DetailList>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-sm">Activity</h3>
          <SyncedHint at={row.lead.updatedAt} />
        </div>
        <ActivityFeed dense items={ACTIVITY} limit={5} />
      </section>

      <div className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
        <GhlChip>Opportunity</GhlChip>
        <span className="font-mono">{row.customer.ghlContactId}</span>
      </div>
    </>
  );
}

/* ── The page ──────────────────────────────────────────────────────────── */

function Gallery(): ReactElement {
  const { resolved, toggle } = useTheme();
  const [group, setGroup] = useState<GalleryGroup>("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  // Kept after closing so the sheet does not blank out while it animates away.
  const [sheetRow, setSheetRow] = useState<LeadRow>(LEADS[0]);
  const [confirming, setConfirming] = useState(false);

  const openLead = (row: LeadRow): void => {
    setSheetRow(row);
    setSheetOpen(true);
  };

  const show = (target: GalleryGroup): boolean => group === "all" || group === target;
  const nextTheme = resolved === "dark" ? "light" : "dark";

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
              <Button data-testid="open-confirm" onClick={() => setConfirming(true)} variant="outline">
                Confirm dialog
              </Button>
              <Button data-testid="open-sheet" onClick={() => openLead(LEADS[0])}>
                Open sheet
              </Button>
            </>
          }
          backTo={{ label: "Launcher", to: paths.home }}
          description="The building blocks every Fieldstone screen is composed from, shown with realistic data. Resize the window, switch the theme and click around — rows, cards and buttons are live."
          eyebrow="Style guide"
          title="Shared components"
        >
          <FilterChips onChange={setGroup} options={GROUPS} value={group} />
        </PageHeader>

        {show("stats") && <StatsSection />}
        {show("lists") && <LeadsSection onOpenLead={openLead} />}
        {show("panels") && <PanelsSection />}
        {show("identity") && <IdentitySection />}
      </Page>

      <ResponsiveSheet
        className="flex flex-col gap-6"
        description={`${sheetRow.lead.title} · ${shortAddress(sheetRow.customer.address)}`}
        footer={
          <>
            <Button onClick={() => setSheetOpen(false)} variant="outline">
              Message
            </Button>
            <Button onClick={() => setSheetOpen(false)}>Create estimate</Button>
          </>
        }
        onOpenChange={setSheetOpen}
        open={sheetOpen}
        title={sheetRow.customer.name}
      >
        <LeadSheetBody row={sheetRow} />
      </ResponsiveSheet>

      <ConfirmDialog
        cancelLabel="Keep job"
        confirmLabel="Cancel job"
        description="JOB-2087 for Dana Whitfield comes off the schedule and the crew is notified. The opportunity moves to Lost in GoHighLevel."
        destructive
        onConfirm={() => notify.success("Job cancelled", "JOB-2087 was removed from the schedule.")}
        onOpenChange={setConfirming}
        open={confirming}
        title="Cancel this job?"
      />
    </div>
  );
}

/**
 * Standalone today, a route inside the app router later: bring a router only
 * when there is none, because the shared components render `<Link>`s.
 */
export default function PreviewShared(): ReactElement {
  const inRouter = useInRouterContext();
  if (inRouter) return <Gallery />;
  return (
    <MemoryRouter>
      <Gallery />
    </MemoryRouter>
  );
}

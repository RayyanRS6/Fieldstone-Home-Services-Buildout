/**
 * Dev gallery for the chart kit and the visual building blocks — open
 * /__preview/charts. Everything runs on the inline sample data below (no
 * store), so the page keeps working while seed data changes around it.
 *
 * Charts never draw their own frame: every one sits in a `SectionCard` on a
 * `Page`, exactly as it will on a real screen.
 */
import {
  ArrowUpRightIcon,
  Building2Icon,
  CalendarIcon,
  CheckIcon,
  ClipboardListIcon,
  ClockIcon,
  DropletsIcon,
  HouseIcon,
  MoonIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShuffleIcon,
  SmartphoneIcon,
  SunIcon,
  ThermometerIcon,
  UserIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { MemoryRouter, useInRouterContext } from "react-router";
import { paths } from "@/app/paths";
import {
  AreaTrend,
  BarList,
  BarSeries,
  CHART_COLORS,
  ChartLegend,
  ChartTooltipCard,
  Donut,
  Funnel,
  HeatStrip,
  ProgressRing,
  Sparkline,
} from "@/components/charts";
import { Delta } from "@/components/shared/delta";
import { MapPreview } from "@/components/shared/map-preview";
import { ModuleIcon } from "@/components/shared/module-badge";
import { NumberTicker } from "@/components/shared/number-ticker";
import { Page, PageHeader, PageSection } from "@/components/shared/page";
import { PhoneFrame } from "@/components/shared/phone-frame";
import { PhotoGrid, PhotoTile } from "@/components/shared/photo-tile";
import type { PhotoGridPhoto } from "@/components/shared/photo-tile";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { SectionCard } from "@/components/shared/section-card";
import { SpotlightCard } from "@/components/shared/spotlight-card";
import { AppointmentStatusBadge, ToneBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { MODULE_TONES } from "@/data/modules/tones";
import { money, moneyCompact, number, percent, plural } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { AppointmentStatus, ModuleId } from "@/types";

/* ── Sample data ───────────────────────────────────────────────────────── */

const MONTHLY = [
  { label: "Jan", revenue: 86400, expenses: 61200, sent: 42, accepted: 19 },
  { label: "Feb", revenue: 79800, expenses: 58900, sent: 38, accepted: 16 },
  { label: "Mar", revenue: 94200, expenses: 64800, sent: 51, accepted: 24 },
  { label: "Apr", revenue: 108600, expenses: 71500, sent: 58, accepted: 27 },
  { label: "May", revenue: 126900, expenses: 80200, sent: 66, accepted: 33 },
  { label: "Jun", revenue: 148200, expenses: 91400, sent: 74, accepted: 38 },
  { label: "Jul", revenue: 163500, expenses: 98700, sent: 81, accepted: 41 },
  { label: "Aug", revenue: 157800, expenses: 96300, sent: 77, accepted: 37 },
  { label: "Sep", revenue: 132400, expenses: 84100, sent: 63, accepted: 30 },
  { label: "Oct", revenue: 118900, expenses: 77600, sent: 57, accepted: 26 },
  { label: "Nov", revenue: 124300, expenses: 79900, sent: 60, accepted: 29 },
  { label: "Dec", revenue: 131700, expenses: 82400, sent: 64, accepted: 32 },
];

const WEEKLY_LEADS = [
  { label: "Sep 28", leads: 38 },
  { label: "Oct 5", leads: 44 },
  { label: "Oct 12", leads: 41 },
  { label: "Oct 19", leads: 52 },
  { label: "Oct 26", leads: 47 },
  { label: "Nov 2", leads: 58 },
  { label: "Nov 9", leads: 61 },
  { label: "Nov 16", leads: 49 },
  { label: "Nov 23", leads: 55 },
  { label: "Nov 30", leads: 63 },
];

const MODULE_REVENUE = [
  { label: "Jul", hvac: 78000, plumbing: 34000, electrical: 21500, roofing: 30000 },
  { label: "Aug", hvac: 74500, plumbing: 36200, electrical: 19800, roofing: 27300 },
  { label: "Sep", hvac: 58200, plumbing: 33900, electrical: 22400, roofing: 17900 },
  { label: "Oct", hvac: 46800, plumbing: 35100, electrical: 20600, roofing: 16400 },
  { label: "Nov", hvac: 52300, plumbing: 31800, electrical: 23900, roofing: 16300 },
  { label: "Dec", hvac: 61200, plumbing: 32400, electrical: 21700, roofing: 16400 },
];

const MODULE_SERIES: { key: "hvac" | "plumbing" | "electrical" | "roofing"; label: string; color: string }[] = [
  { key: "hvac", label: "HVAC", color: MODULE_TONES.hvac.color },
  { key: "plumbing", label: "Plumbing", color: MODULE_TONES.plumbing.color },
  { key: "electrical", label: "Electrical", color: MODULE_TONES.electrical.color },
  { key: "roofing", label: "Roofing", color: MODULE_TONES.roofing.color },
];

const TECHNICIANS = [
  { name: "Marcus Reyes", jobs: 46 },
  { name: "Dana Whitfield", jobs: 41 },
  { name: "Luis Ortega", jobs: 37 },
  { name: "Priya Raman", jobs: 33 },
  { name: "Christopher Vandenberg-Hale", jobs: 28 },
  { name: "Tasha Brooks", jobs: 22 },
];

const SERVICE_REVENUE = [
  { label: "AC installation", value: 148200, color: CHART_COLORS[0] },
  { label: "Furnace repair", value: 96400, color: CHART_COLORS[1] },
  { label: "Maintenance plans", value: 71800, color: CHART_COLORS[3] },
  { label: "Water heaters", value: 52300, color: CHART_COLORS[4] },
  { label: "Duct cleaning", value: 28900, color: CHART_COLORS[2] },
];

const LEAD_SOURCES = [
  { label: "Google Ads", value: 142, hint: "31% won", href: paths.app.pipeline },
  { label: "Price calculator", value: 118, hint: "44% won", href: paths.app.calculator },
  { label: "Referral", value: 86, hint: "52% won" },
  { label: "Website form", value: 74, hint: "27% won" },
  { label: "Phone call", value: 61, hint: "38% won" },
  { label: "Facebook", value: 39, hint: "18% won" },
  { label: "Repeat customer", value: 28, hint: "71% won" },
];

const FUNNEL_STEPS = [
  { label: "Leads", value: 248, hint: "Last 30 days" },
  { label: "Site visits", value: 156, hint: "Avg. 1.8 days to book" },
  { label: "Estimates", value: 98, hint: "$1.24M quoted" },
  { label: "Won", value: 41, hint: "$312K booked" },
];

interface StatSample {
  label: string;
  value: string;
  delta: number | null;
  trend: number[];
  color?: string;
  fill?: boolean;
}

const STATS: StatSample[] = [
  { label: "Revenue this month", value: money(131700), delta: 0.06, trend: [86, 80, 94, 109, 127, 148, 164, 158, 132, 119, 124, 132], fill: true },
  { label: "New leads", value: number(63), delta: 0.145, trend: [38, 44, 41, 52, 47, 58, 61, 49, 55, 63], color: CHART_COLORS[3], fill: true },
  { label: "Average ticket", value: money(3212), delta: -0.021, trend: [3410, 3380, 3290, 3340, 3260, 3180, 3240, 3212], color: CHART_COLORS[1] },
  { label: "On-time arrival", value: percent(0.94), delta: 0, trend: [94, 94, 94, 94, 94, 94], color: CHART_COLORS[4] },
  { label: "Warranty callbacks", value: "—", delta: null, trend: [] },
];

// 30 days ending today: Nov 4 … Dec 3.
const DAILY_LEADS = [3, 5, 2, 0, 4, 6, 7, 4, 3, 1, 0, 5, 8, 6, 4, 5, 2, 1, 6, 9, 7, 5, 4, 0, 2, 7, 8, 6, 9, 5].map(
  (value, index) => ({ label: index < 27 ? `Nov ${index + 4}` : `Dec ${index - 26}`, value }),
);

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const UTILISATION = [82, 91, 76, 88, 95, 40, 0, 79, 85, 93, 71, 90, 55, 0, 88, 97, 84, 92, 78, 62, 12, 90, 86, 81, 94, 89, 35, 0].map(
  (value, index) => ({ label: `${WEEKDAYS[index % 7]}, week ${Math.floor(index / 7) + 1}`, value }),
);

const INITIAL_PHOTOS: PhotoGridPhoto[] = [
  { id: "ph_1", hue: 28, kind: "before", caption: "Old condenser" },
  { id: "ph_2", hue: 205, kind: "before", caption: "Return plenum" },
  { id: "ph_3", hue: 262, kind: "progress", caption: "Pad poured" },
  { id: "ph_4", hue: 152, kind: "progress", caption: "Line set brazed" },
  { id: "ph_5", hue: 338, kind: "progress", caption: "Electrical whip" },
  { id: "ph_6", hue: 88, kind: "after", caption: "New 3-ton unit" },
  { id: "ph_7", hue: 232, kind: "after", caption: "Thermostat" },
  { id: "ph_8", hue: 48, kind: "after", caption: "Clean-up" },
  { id: "ph_9", hue: 300, kind: "after", caption: "Nameplate" },
];

const DISPATCH_PINS = [
  { x: 16, y: 28, label: "Marcus" },
  { x: 34, y: 50, label: "Luis" },
  { x: 58, y: 40, label: "Dana · on site", active: true },
  { x: 76, y: 70, label: "Priya" },
  { x: 88, y: 22, label: "Tasha" },
];

const VISITS: { time: string; title: string; customer: string; address: string; moduleId: ModuleId; status: AppointmentStatus }[] = [
  { time: "8:00", title: "AC tune-up", customer: "Dana Whitfield", address: "418 Juniper Ln", moduleId: "hvac", status: "completed" },
  { time: "9:30", title: "Furnace no-heat call", customer: "Robert Alvarez", address: "2207 Barton Hills Dr", moduleId: "hvac", status: "completed" },
  { time: "11:15", title: "Tankless water heater install", customer: "Sofia Marchetti", address: "3312 Windsor Rd", moduleId: "plumbing", status: "in_progress" },
  { time: "1:30", title: "Panel upgrade site visit", customer: "Okafor Family Dental", address: "1500 W Anderson Ln", moduleId: "electrical", status: "confirmed" },
  { time: "3:00", title: "Mini-split estimate", customer: "Tom Brennan", address: "55 Shoal Creek Blvd", moduleId: "hvac", status: "confirmed" },
  { time: "4:15", title: "Kitchen repipe walkthrough", customer: "Grace Nakamura", address: "730 Pecan Grove Rd", moduleId: "plumbing", status: "scheduled" },
  { time: "5:00", title: "EV charger final check", customer: "Jerome Banks", address: "812 Maplewood Ave", moduleId: "electrical", status: "scheduled" },
];

const SURFACES: { title: string; description: string; icon: LucideIcon; meta: string }[] = [
  {
    title: "Platform admin",
    description: "Companies, industry modules, plans and GoHighLevel connections.",
    icon: ShieldCheckIcon,
    meta: "For the operator",
  },
  {
    title: "Company workspace",
    description: "Pipeline, estimates, schedule, jobs and job costing for one company.",
    icon: Building2Icon,
    meta: "Owner · office · dispatch · sales",
  },
  {
    title: "Technician app",
    description: "Today's visits, checklists, notes and photos — built for a phone in the field.",
    icon: SmartphoneIcon,
    meta: "Installable PWA",
  },
];

const NO_MONTHS: typeof MONTHLY = [];
const REVENUE_SERIES = [{ key: "revenue", label: "Revenue" }];

const NET_PROFIT = [
  { label: "Jul", net: 18400 },
  { label: "Aug", net: 9200 },
  { label: "Sep", net: -6400 },
  { label: "Oct", net: -11800 },
  { label: "Nov", net: 4300 },
  { label: "Dec", net: 15700 },
];

const UPGRADES = [0, 1850, 3200, 5450] as const;
const DELAYS = [15, 30, 45] as const;

// Module-level so the charts get the same formatter on every render.
const jobsFormat = (value: number): string => plural(value, "job");

/* ── Gallery helpers ───────────────────────────────────────────────────── */

/**
 * A chart in the standard panel. The legend sits in the card header from `sm`
 * up and drops under the chart on phones, where the header has no room for it.
 */
function Showcase({
  title,
  description,
  action,
  legend,
  className,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  legend?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <SectionCard
      action={legend ? <div className="max-sm:hidden">{legend}</div> : action}
      className={className}
      description={description}
      title={title}
    >
      {children}
      {legend && <div className="mt-4 sm:hidden">{legend}</div>}
    </SectionCard>
  );
}

function Specimen({ label, children }: { label: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-muted-foreground text-xs">{label}</span>
      {children}
    </div>
  );
}

/** Component names under a section title, set in mono like code. Dropped on phones, where they only add noise. */
function Names({ children }: { children: string }): React.ReactElement {
  return <span className="font-mono text-xs max-sm:hidden">{children}</span>;
}

/** An inner tile (rounded-xl, hairline) in the label / value language of `StatCard`, with a full-width sparkline. */
function StatTile({ stat }: { stat: StatSample }): React.ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border p-3 sm:gap-3 sm:p-4">
      <span className="truncate font-medium text-[13px] text-muted-foreground leading-5">{stat.label}</span>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="nums font-semibold text-xl leading-none tracking-tight sm:text-2xl sm:leading-none">
          {stat.value}
        </span>
        {stat.delta !== null && <Delta value={stat.delta} />}
      </div>
      <Sparkline color={stat.color} data={stat.trend} fill={stat.fill} height={36} />
    </div>
  );
}

/** A believable slice of the technician app: sticky header, a scrolling day, a fixed tab bar, a sheet. */
function PhoneDemo(): React.ReactElement {
  const [delay, setDelay] = useState<(typeof DELAYS)[number]>(30);
  const [lateOpen, setLateOpen] = useState(false);

  return (
    <div className="min-h-full bg-canvas pb-20">
      <header className="sticky top-0 z-10 border-b bg-background/90 px-5 pt-2 pb-3 backdrop-blur">
        <p className="text-muted-foreground text-xs">Thursday, December 3</p>
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-xl tracking-tight">Today</h3>
          <Button data-testid="phone-drawer" onClick={() => setLateOpen(true)} size="sm" variant="outline">
            <ClockIcon />
            Running late
          </Button>
        </div>
      </header>
      {/* The shared sheet knows it is inside a PhoneFrame: it opens as a drawer on the phone's screen, not over the
          browser window. (A raw coss popup needs `portalProps={{ container: usePhoneFramePortal() }}` for the same.) */}
      <ResponsiveSheet
        description="We text Sofia Marchetti a new arrival window and note it on the visit."
        footer={
          <>
            <Button onClick={() => setLateOpen(false)} variant="outline">
              Cancel
            </Button>
            <Button onClick={() => setLateOpen(false)}>Send update</Button>
          </>
        }
        onOpenChange={setLateOpen}
        open={lateOpen}
        title="Running late?"
      >
        <div className="grid grid-cols-3 gap-2">
          {DELAYS.map((minutes) => (
            <Button
              aria-pressed={minutes === delay}
              className="nums"
              data-pressed={minutes === delay ? "" : undefined}
              key={minutes}
              onClick={() => setDelay(minutes)}
              size="lg"
              variant="outline"
            >
              {minutes} min
            </Button>
          ))}
        </div>
      </ResponsiveSheet>
      <ul className="flex flex-col gap-3 p-4">
        {VISITS.map((visit) => (
          <li className="flex items-start gap-3 rounded-2xl border bg-card p-4" key={visit.time}>
            <ModuleIcon moduleId={visit.moduleId} size="lg" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium text-sm">{visit.title}</span>
              <span className="truncate text-muted-foreground text-xs">
                {visit.customer} · {visit.address}
              </span>
              <span className="mt-1.5 flex items-center gap-2">
                <span className="nums font-medium text-xs">{visit.time}</span>
                <AppointmentStatusBadge status={visit.status} />
              </span>
            </span>
          </li>
        ))}
      </ul>
      {/* `fixed` on purpose: it must stay inside the phone, not jump to the browser window. */}
      <nav className="fixed inset-x-0 bottom-0 grid grid-cols-4 border-t bg-background/95 px-2 pt-2 pb-1.5 backdrop-blur">
        {[
          { label: "Today", icon: HouseIcon, current: true },
          { label: "Schedule", icon: CalendarIcon, current: false },
          { label: "Leads", icon: ClipboardListIcon, current: false },
          { label: "Profile", icon: UserIcon, current: false },
        ].map((tab) => (
          <span
            className={cn(
              "flex flex-col items-center gap-1 py-1 text-[11px]",
              tab.current ? "font-medium text-foreground" : "text-muted-foreground",
            )}
            key={tab.label}
          >
            <tab.icon aria-hidden className={cn("size-5", tab.current && "text-brand")} />
            {tab.label}
          </span>
        ))}
      </nav>
    </div>
  );
}

/* ── The gallery ───────────────────────────────────────────────────────── */

function Gallery(): React.ReactElement {
  const { resolved, toggle } = useTheme();
  const [upgrade, setUpgrade] = useState(0);
  const [photos, setPhotos] = useState(INITIAL_PHOTOS);

  const estimate = 12480 + UPGRADES[upgrade];
  const nextTheme = resolved === "dark" ? "light" : "dark";
  const yearRevenue = MONTHLY.reduce((sum, month) => sum + month.revenue, 0);
  const yearExpenses = MONTHLY.reduce((sum, month) => sum + month.expenses, 0);

  return (
    <div className="min-h-svh bg-background">
      <Page>
        <PageHeader
          actions={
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
          }
          backTo={{ label: "Launcher", to: paths.home }}
          description="The chart kit and the visual building blocks, on realistic home-services data and inside the same cards every screen uses. Hover the charts, resize the window, switch the theme."
          eyebrow="Style guide"
          title="Charts and visual blocks"
        />

        <PageSection description={<Names>AreaTrend · ChartLegend</Names>} title="Trends">
          <div className="grid gap-4 lg:grid-cols-2">
            <Showcase
              description="Last 12 months"
              legend={
                <ChartLegend
                  items={[
                    { label: "Revenue", color: CHART_COLORS[0], value: moneyCompact(yearRevenue) },
                    { label: "Expenses", color: CHART_COLORS[1], value: moneyCompact(yearExpenses) },
                  ]}
                />
              }
              title="Revenue vs expenses"
            >
              <AreaTrend
                axisFormat={moneyCompact}
                data={MONTHLY}
                format={money}
                series={[
                  { key: "revenue", label: "Revenue" },
                  { key: "expenses", label: "Expenses" },
                ]}
                xKey="label"
              />
            </Showcase>

            <Showcase
              description="Line variant, count axis"
              legend={
                <ChartLegend
                  items={[
                    { label: "Sent", color: CHART_COLORS[3] },
                    { label: "Accepted", color: CHART_COLORS[4] },
                  ]}
                />
              }
              title="Estimates sent vs accepted"
            >
              <AreaTrend
                data={MONTHLY}
                series={[
                  { key: "sent", label: "Sent", color: CHART_COLORS[3] },
                  { key: "accepted", label: "Accepted", color: CHART_COLORS[4] },
                ]}
                variant="line"
                xKey="label"
              />
            </Showcase>
          </div>
        </PageSection>

        <PageSection description={<Names>BarSeries</Names>} title="Bars">
          <div className="grid gap-4 lg:grid-cols-3">
            <Showcase description="Last 10 weeks" title="Leads by week">
              <BarSeries data={WEEKLY_LEADS} height={224} series={[{ key: "leads", label: "Leads" }]} xKey="label" />
            </Showcase>

            <Showcase description="Stacked, in the module colors" title="Revenue by industry module">
              <BarSeries
                axisFormat={moneyCompact}
                data={MODULE_REVENUE}
                format={money}
                height={208}
                series={MODULE_SERIES}
                stacked
                xKey="label"
              />
              <ChartLegend
                className="mt-4"
                items={MODULE_SERIES.map((series) => ({ label: series.label, color: series.color }))}
              />
            </Showcase>

            <Showcase description="Jobs completed this month" title="Technician performance">
              <BarSeries
                axisFormat={number}
                data={TECHNICIANS}
                format={jobsFormat}
                horizontal
                series={[{ key: "jobs", label: "Completed", color: CHART_COLORS[1] }]}
                xKey="name"
              />
            </Showcase>
          </div>
        </PageSection>

        <PageSection description={<Names>Donut · BarList · Funnel</Names>} title="Composition">
          {/* One grid for the whole section, so rows are spaced like columns (gap-4). */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Showcase description="Hover a slice or a row" title="Revenue by service">
              <Donut centerLabel="Revenue" data={SERVICE_REVENUE} format={moneyCompact} />
            </Showcase>
            <Showcase description="Leads in the last 90 days" title="Lead sources">
              <BarList items={LEAD_SOURCES} />
            </Showcase>
            <Showcase
              action={<ToneBadge tone="success">16.5% lead to won</ToneBadge>}
              className="lg:col-span-2"
              description="Leads to won, with step-to-step conversion"
              title="Sales funnel"
            >
              <Funnel steps={FUNNEL_STEPS} />
            </Showcase>
          </div>
        </PageSection>

        <PageSection
          description={<Names>Sparkline · ProgressRing · HeatStrip · NumberTicker</Names>}
          title="Small pieces"
        >
          <div className="grid gap-4 md:grid-cols-3">
            <Showcase className="md:col-span-3" description="Filled, plain, flat and empty series" title="Sparklines">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {STATS.map((stat) => (
                  <StatTile key={stat.label} stat={stat} />
                ))}
              </div>
            </Showcase>

            <Showcase description="Value 0–100, any size and color" title="Progress rings">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
                <ProgressRing size={88} strokeWidth={7} value={72}>
                  72%
                </ProgressRing>
                <ProgressRing color={CHART_COLORS[3]} size={64} value={45}>
                  45%
                </ProgressRing>
                <ProgressRing color="var(--success)" value={100}>
                  <CheckIcon aria-hidden className="size-4 text-success-foreground" />
                </ProgressRing>
                <ProgressRing color={CHART_COLORS[1]} size={44} strokeWidth={4} value={8}>
                  8
                </ProgressRing>
                <ProgressRing size={44} strokeWidth={4} value={0}>
                  0
                </ProgressRing>
              </div>
            </Showcase>

            <Showcase description="Strip: leads per day · grid: utilization" title="Heat strip">
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <HeatStrip cells={DAILY_LEADS} />
                  <div className="flex justify-between text-muted-foreground text-xs">
                    <span>Nov 4</span>
                    <span>Dec 3</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <HeatStrip
                    cells={UTILISATION}
                    className="w-40 shrink-0"
                    color={CHART_COLORS[3]}
                    columns={7}
                    format={(value) => `${value}% utilized`}
                    max={100}
                  />
                  <p className="min-w-32 flex-1 text-muted-foreground text-xs">
                    Luis Ortega, last four weeks. Darker cells are busier days; weekends stay light.
                  </p>
                </div>
              </div>
            </Showcase>

            <Showcase description="Rolls from the old value to the new one" title="Number ticker">
              <div className="flex flex-col gap-4">
                <div>
                  <p className="text-muted-foreground text-xs">Your estimate</p>
                  <NumberTicker
                    className="font-semibold text-4xl text-brand tracking-tight"
                    format={money}
                    value={estimate}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    data-testid="ticker-next"
                    onClick={() => setUpgrade((current) => (current + 1) % UPGRADES.length)}
                    size="sm"
                    variant="outline"
                  >
                    <PlusIcon />
                    Next upgrade
                  </Button>
                  <Button
                    onClick={() => setUpgrade(Math.floor(Math.random() * UPGRADES.length))}
                    size="sm"
                    variant="ghost"
                  >
                    <ShuffleIcon />
                    Shuffle
                  </Button>
                </div>
              </div>
            </Showcase>
          </div>
        </PageSection>

        <PageSection
          description={<Names>PhotoTile · PhotoGrid · MapPreview · ChartTooltipCard</Names>}
          title="Visual blocks"
        >
          <div className="grid items-start gap-4 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              <Showcase
                description="Generated placeholders — one hue always paints the same photo"
                title="Job photos"
              >
                <div className="flex flex-col gap-4">
                  <PhotoGrid
                    max={7}
                    onAdd={() =>
                      setPhotos((current) => [
                        ...current,
                        { id: `ph_${current.length + 1}`, hue: (current.length * 47) % 360, kind: "after" },
                      ])
                    }
                    photos={photos}
                  />
                  <div className="grid grid-cols-[2fr_1fr] gap-2">
                    <PhotoTile
                      aspect="video"
                      caption="Condenser pad, east side"
                      hue={205}
                      icon={ThermometerIcon}
                      kind="progress"
                    />
                    <PhotoTile aspect="portrait" caption="Shut-off" className="h-full" hue={152} icon={DropletsIcon} />
                  </div>
                </div>
              </Showcase>

              {/* Phones see this surface by tapping any chart, so the standalone specimen is desktop-only. */}
              <Showcase
                className="max-sm:hidden"
                description="The tooltip surface on its own, for hover cards outside recharts"
                title="Tooltip card"
              >
                <div className="flex flex-wrap items-start gap-4">
                  <ChartTooltipCard
                    items={[
                      { label: "Revenue", value: money(163500), color: CHART_COLORS[0] },
                      { label: "Expenses", value: money(98700), color: CHART_COLORS[1] },
                    ]}
                    label="July"
                  />
                  <ChartTooltipCard
                    footer={{ label: "Total", value: money(163500) }}
                    items={MODULE_SERIES.map((series) => ({
                      label: series.label,
                      value: money(MODULE_REVENUE[0][series.key]),
                      color: series.color,
                    }))}
                    label="July"
                  />
                </div>
              </Showcase>
            </div>

            <Showcase description="A tasteful thumbnail, not a real map" title="Map preview">
              <div className="flex flex-col gap-4">
                <MapPreview className="max-sm:aspect-video" label="418 Juniper Ln" sublabel="Austin, TX 78704 · 12 min away" />
                <MapPreview
                  className="aspect-[16/8]"
                  interactive
                  label="Dispatch overview"
                  pins={DISPATCH_PINS}
                  sublabel="5 technicians in the field"
                />
              </div>
            </Showcase>
          </div>
        </PageSection>

        <PageSection description={<Names>PhoneFrame · SpotlightCard</Names>} title="Presentation">
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <Showcase description="Scrolls inside; the tab bar is position: fixed" title="Phone frame">
              <PhoneFrame className="[--phone-offset:24rem] sm:[--phone-offset:14rem]" label="Technician app">
                <PhoneDemo />
              </PhoneFrame>
            </Showcase>

            <div className="flex min-w-0 flex-col gap-4">
              <Showcase
                description="A soft highlight follows the cursor; the border glows near it"
                title="Spotlight cards"
              >
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3" id="spotlight">
                  {SURFACES.map((surface) => (
                    <SpotlightCard
                      className="cursor-pointer flex-row items-start gap-3 p-4 sm:flex-col sm:p-5"
                      key={surface.title}
                      render={<a href="#spotlight" />}
                    >
                      <span className="flex shrink-0 items-center justify-between sm:w-full">
                        <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
                          <surface.icon aria-hidden className="size-4.5 opacity-80" />
                        </span>
                        <ArrowUpRightIcon
                          aria-hidden
                          className="size-4 text-muted-foreground transition-transform duration-200 ease-(--ease-out-quint) group-hover/spotlight:translate-x-0.5 group-hover/spotlight:-translate-y-0.5 max-sm:hidden"
                        />
                      </span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-semibold text-sm">{surface.title}</span>
                        <span className="text-muted-foreground text-sm">{surface.description}</span>
                        <span className="mt-1 text-muted-foreground text-xs sm:mt-2">{surface.meta}</span>
                      </span>
                    </SpotlightCard>
                  ))}
                </div>
              </Showcase>

              <Showcase
                description="No data, one point, stacked without axes, losses, one slice"
                title="Variants and edge states"
              >
                <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:gap-x-6">
                  <Specimen label="AreaTrend · no data">
                    <AreaTrend data={NO_MONTHS} height={124} series={REVENUE_SERIES} xKey="label" />
                  </Specimen>
                  <Specimen label="AreaTrend · one month">
                    <AreaTrend
                      axisFormat={moneyCompact}
                      data={MONTHLY.slice(-1)}
                      format={money}
                      height={124}
                      series={REVENUE_SERIES}
                      xKey="label"
                    />
                  </Specimen>
                  <Specimen label="AreaTrend · stacked, bare">
                    <AreaTrend
                      data={MODULE_REVENUE}
                      format={money}
                      height={124}
                      series={MODULE_SERIES}
                      showGrid={false}
                      showYAxis={false}
                      stacked
                      xKey="label"
                    />
                  </Specimen>
                  <Specimen label="BarSeries · profit and loss">
                    <BarSeries
                      axisFormat={moneyCompact}
                      data={NET_PROFIT}
                      format={money}
                      height={124}
                      series={[{ key: "net", label: "Net profit", color: CHART_COLORS[3] }]}
                      xKey="label"
                    />
                  </Specimen>
                  <Specimen label="Donut · one slice">
                    <Donut
                      centerLabel="HVAC only"
                      data={[{ label: "HVAC", value: 61200, color: MODULE_TONES.hvac.color }]}
                      format={moneyCompact}
                      height={124}
                      legend="none"
                    />
                  </Specimen>
                  <Specimen label="PhotoGrid · empty">
                    <PhotoGrid photos={[]} />
                  </Specimen>
                </div>
              </Showcase>
            </div>
          </div>
        </PageSection>
      </Page>
    </div>
  );
}

/**
 * Standalone today, a route inside the app router later: bring a router only
 * when there is none, because `BarList` rows with an `href` render `<Link>`s.
 */
export default function PreviewCharts(): React.ReactElement {
  const inRouter = useInRouterContext();
  if (inRouter) return <Gallery />;
  return (
    <MemoryRouter>
      <Gallery />
    </MemoryRouter>
  );
}

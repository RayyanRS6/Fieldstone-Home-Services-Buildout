/**
 * Navigation map of the office surfaces — the one list the sidebars, the
 * mobile tab bars, the command menu and the user menu all read, so a
 * destination is named and iconed the same way everywhere.
 *
 * Counts are not stored here: an item names the live count it shows with
 * `badge`, and the sidebar (or command menu) computes it from the store.
 */
import type { LucideIcon } from "lucide-react";
import {
  BlocksIcon,
  Building2Icon,
  CalculatorIcon,
  CalendarDaysIcon,
  CalendarPlusIcon,
  ChartColumnIcon,
  ContactRoundIcon,
  CreditCardIcon,
  FilePlusIcon,
  FileTextIcon,
  HardHatIcon,
  HistoryIcon,
  HouseIcon,
  InboxIcon,
  LayoutDashboardIcon,
  PlugZapIcon,
  ReceiptIcon,
  RocketIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  SquareKanbanIcon,
  StoreIcon,
  UserPlusIcon,
  UsersIcon,
  UsersRoundIcon,
  WalletIcon,
  WorkflowIcon,
  WrenchIcon,
} from "lucide-react";
import { paths } from "@/app/paths";

/** Live counts a nav item can show. The sidebar computes each one from the store. */
export type NavBadge =
  /** Workspace: unread conversations. */
  | "inbox"
  /** Workspace: leads in the "New lead" stage. */
  | "newLeads"
  /** Workspace: today's appointments not yet completed or cancelled. */
  | "todayRemaining"
  /** Admin: company accounts. */
  | "companies"
  /** Admin: GoHighLevel connections that are not "connected". */
  | "ghlAttention";

export interface NavItem {
  /** Sentence-case label: "Price calculator". */
  title: string;
  to: string;
  icon: LucideIcon;
  /** Match this path exactly (a section root that would otherwise match every page, e.g. the dashboard). */
  end?: boolean;
  /** One line for the command menu and tooltips: "Leads by stage, drag to move". */
  hint: string;
  badge?: NavBadge;
}

export interface NavGroup {
  /** Group label; the first group of a surface has none. */
  label?: string;
  items: NavItem[];
}

/* ── Company workspace (/app) ──────────────────────────────────────────── */

export const WORKSPACE_NAV: NavGroup[] = [
  {
    items: [
      { title: "Dashboard", to: paths.app.root, icon: LayoutDashboardIcon, end: true, hint: "How the business is doing today" },
      { title: "Inbox", to: paths.app.inbox, icon: InboxIcon, hint: "Customer texts and emails", badge: "inbox" },
    ],
  },
  {
    label: "Sales",
    items: [
      { title: "Pipeline", to: paths.app.pipeline, icon: SquareKanbanIcon, hint: "Leads by stage — drag to move", badge: "newLeads" },
      { title: "Customers", to: paths.app.customers, icon: UsersIcon, hint: "Contacts synced with GoHighLevel" },
      { title: "Estimates", to: paths.app.estimates, icon: FileTextIcon, hint: "Quotes, proposals and the job estimator" },
      { title: "Price calculator", to: paths.app.calculator, icon: CalculatorIcon, hint: "The questionnaire customers price their own job with" },
    ],
  },
  {
    label: "Operations",
    items: [
      { title: "Schedule", to: paths.app.schedule, icon: CalendarDaysIcon, hint: "Dispatch board and calendar", badge: "todayRemaining" },
      { title: "Jobs", to: paths.app.jobs, icon: WrenchIcon, hint: "Work in progress, crews and job costing" },
      { title: "Team", to: paths.app.team, icon: UsersRoundIcon, hint: "People, workload, roles and permissions" },
    ],
  },
  {
    label: "Business",
    items: [
      { title: "Finance", to: paths.app.finance, icon: WalletIcon, hint: "Expenses, profit and job margins" },
      { title: "Reports", to: paths.app.reports, icon: ChartColumnIcon, hint: "Leads, conversion, revenue and team performance" },
      { title: "Automations", to: paths.app.automations, icon: WorkflowIcon, hint: "GoHighLevel follow-ups and reminders" },
    ],
  },
];

/** Pinned to the bottom of the workspace sidebar, above the user menu. */
export const WORKSPACE_SETTINGS: NavItem = {
  title: "Settings",
  to: paths.app.settings,
  icon: SettingsIcon,
  hint: "Company profile, services, price book and integrations",
};

/** Phone tab bar (< md). The last slot is always "More", which opens the sidebar sheet. */
export const WORKSPACE_TABS: NavItem[] = [
  { title: "Home", to: paths.app.root, icon: HouseIcon, end: true, hint: "Dashboard" },
  { title: "Pipeline", to: paths.app.pipeline, icon: SquareKanbanIcon, hint: "Leads by stage" },
  { title: "Schedule", to: paths.app.schedule, icon: CalendarDaysIcon, hint: "Today's appointments" },
  { title: "Jobs", to: paths.app.jobs, icon: WrenchIcon, hint: "Work in progress" },
];

/** The command menu's "Quick actions" group (workspace only). */
export const WORKSPACE_QUICK_ACTIONS: NavItem[] = [
  { title: "New lead", to: paths.app.leadNew, icon: UserPlusIcon, hint: "Add a lead to the pipeline" },
  { title: "Add customer", to: paths.app.customerNew, icon: ContactRoundIcon, hint: "Create a contact in GoHighLevel" },
  { title: "New estimate", to: paths.app.estimateNew, icon: FilePlusIcon, hint: "Open the job estimator" },
  { title: "Schedule a site visit", to: paths.app.appointmentNew({ type: "site_visit" }), icon: CalendarPlusIcon, hint: "Book a visit on the dispatch board" },
  { title: "Log an expense", to: paths.app.expenseNew(), icon: ReceiptIcon, hint: "Record a cost or a receipt" },
];

/* ── Platform admin (/admin) ───────────────────────────────────────────── */

export const ADMIN_NAV: NavGroup[] = [
  {
    items: [
      { title: "Overview", to: paths.admin.root, icon: LayoutDashboardIcon, end: true, hint: "MRR, adoption and accounts that need attention" },
      { title: "Companies", to: paths.admin.companies, icon: Building2Icon, hint: "Every company account on the platform", badge: "companies" },
      { title: "Industry modules", to: paths.admin.modules, icon: BlocksIcon, hint: "The industries we sell and who uses them" },
      { title: "Plans & billing", to: paths.admin.plans, icon: CreditCardIcon, hint: "Subscription plans and add-on revenue" },
      { title: "GoHighLevel connections", to: paths.admin.integrations, icon: PlugZapIcon, hint: "Each company's sub-account and sync health", badge: "ghlAttention" },
      { title: "Activity log", to: paths.admin.activity, icon: HistoryIcon, hint: "Who changed what, across the platform" },
      { title: "Settings", to: paths.admin.settings, icon: ShieldCheckIcon, hint: "Platform defaults, staff and security" },
    ],
  },
];

/** Phone tab bar (< md). The last slot is always "More", which opens the sidebar sheet. */
export const ADMIN_TABS: NavItem[] = [
  { title: "Overview", to: paths.admin.root, icon: LayoutDashboardIcon, end: true, hint: "Platform overview" },
  { title: "Companies", to: paths.admin.companies, icon: Building2Icon, hint: "Company accounts" },
  { title: "Modules", to: paths.admin.modules, icon: BlocksIcon, hint: "Industry modules" },
  { title: "Plans", to: paths.admin.plans, icon: CreditCardIcon, hint: "Plans & billing" },
];

/* ── The four experiences (launcher, user menu, command menu) ──────────── */

/** Every surface of the prototype. The estimator link needs the slug of the company being viewed. */
export function experienceLinks(companySlug: string): NavItem[] {
  return [
    { title: "Launcher", to: paths.home, icon: RocketIcon, hint: "Pick an experience to explore" },
    { title: "Platform admin", to: paths.admin.root, icon: ShieldCheckIcon, hint: "Run the SaaS: companies, modules, plans" },
    { title: "Company workspace", to: paths.app.root, icon: StoreIcon, hint: "The office: pipeline, schedule, jobs, finance" },
    { title: "Technician app", to: paths.field.root, icon: SmartphoneIcon, hint: "The field: today's stops, visits, notes" },
    { title: "Customer estimator", to: paths.estimate(companySlug), icon: HardHatIcon, hint: "The homeowner prices their own job" },
  ];
}

/**
 * Whether `item` is the active destination for `pathname`. Section roots match
 * their detail pages (/app/jobs matches /app/jobs/job_…); items with `end`
 * match only exactly. Query strings are ignored.
 */
export function isNavActive(item: Pick<NavItem, "to" | "end">, pathname: string): boolean {
  const target = item.to.split("?")[0].replace(/\/$/, "");
  const current = pathname.replace(/\/$/, "");
  if (item.end) return current === target;
  return current === target || current.startsWith(`${target}/`);
}

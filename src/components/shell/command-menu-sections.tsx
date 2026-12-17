/**
 * What the command menu offers on each surface, built from the navigation map
 * and the live store. Every entry knows how to perform itself.
 */
import type { LucideIcon } from "lucide-react";
import { CheckIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { type NavigateFunction, useLocation, useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { ModuleIcon } from "@/components/shared/module-badge";
import { PersonAvatar } from "@/components/shared/person";
import { CompanyStatusBadge } from "@/components/shared/status-badge";
import { ESTIMATE_STATUS } from "@/data/labels";
import { STAGE_BY_ID } from "@/data/pipeline";
import { money, shortAddress } from "@/lib/format";
import { notify } from "@/lib/notify";
import { type ThemePreference, useTheme } from "@/lib/theme";
import {
  modulesFor,
  useCompanies,
  useCurrentCompany,
  useLookups,
  useSwitchCompany,
  useWorkspaceSlice,
} from "@/store";
import type { Company } from "@/types";
import type { CommandEntry, CommandSection } from "./command-menu-search";
import {
  ADMIN_NAV,
  experienceLinks,
  isNavActive,
  type NavItem,
  WORKSPACE_NAV,
  WORKSPACE_QUICK_ACTIONS,
  WORKSPACE_SETTINGS,
} from "./nav";

export type CommandSurface = "workspace" | "admin";

/** Recent records listed before anything is typed. */
const RECENT_RECORDS = 3;

const THEMES: Array<{ value: ThemePreference; label: string; icon: LucideIcon }> = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

function Current(): ReactElement {
  return <span className="text-muted-foreground text-xs">Current</span>;
}

function navEntry(
  prefix: string,
  item: NavItem,
  navigate: NavigateFunction,
  options: { pathname?: string; keywords?: string } = {},
): CommandEntry {
  const Icon = item.icon;
  return {
    id: `${prefix}:${item.to}`,
    label: item.title,
    hint: item.hint,
    keywords: options.keywords,
    icon: <Icon />,
    meta: options.pathname !== undefined && isNavActive(item, options.pathname) ? <Current /> : undefined,
    perform: () => navigate(item.to),
  };
}

function companyKeywords(company: Company): string {
  return [company.slug, company.city, company.state, ...modulesFor(company).map((m) => m.name)].join(" ");
}

/** The sections for `surface`, in display order. */
export function useCommandSections(surface: CommandSurface): CommandSection[] {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const company = useCurrentCompany();
  const companies = useCompanies();
  const switchCompany = useSwitchCompany();
  const customers = useWorkspaceSlice("customers");
  const leads = useWorkspaceSlice("leads");
  const jobs = useWorkspaceSlice("jobs");
  const estimates = useWorkspaceSlice("estimates");
  const lookups = useLookups();
  const { theme, setTheme } = useTheme();

  return useMemo(() => {
    const openWorkspace = (target: Company): void => {
      switchCompany(target.id);
      navigate(paths.app.root);
      if (target.id !== company.id) notify.info(`Now viewing ${target.name}`);
    };

    const experience: CommandSection = {
      label: "Experience",
      items: experienceLinks(company.slug).map((item) => {
        const entry = navEntry("experience", item, navigate, { keywords: "surface switch open" });
        const current = surface === "admin" ? item.to === paths.admin.root : item.to === paths.app.root;
        return { ...entry, meta: current ? <Current /> : undefined };
      }),
    };

    const themeSection: CommandSection = {
      label: "Theme",
      items: THEMES.map(({ value, label, icon: Icon }) => ({
        id: `theme:${value}`,
        label,
        hint: value === "system" ? "Follow this device" : undefined,
        keywords: "theme appearance mode color",
        icon: <Icon />,
        meta: theme === value ? <CheckIcon aria-label="Selected" className="size-4 text-foreground" /> : undefined,
        perform: () => setTheme(value),
      })),
    };

    if (surface === "admin") {
      const navItems = ADMIN_NAV.flatMap((group) => group.items);
      const sessionFirst = [...companies].sort((a, b) => Number(b.id === company.id) - Number(a.id === company.id));
      return [
        { label: "Go to", items: navItems.map((item) => navEntry("goto", item, navigate, { pathname })) },
        {
          label: "Companies",
          items: companies.map((c) => ({
            id: `company:${c.id}`,
            label: c.name,
            hint: `${c.city}, ${c.state}`,
            keywords: companyKeywords(c),
            icon: <CompanyAvatar company={c} size="sm" />,
            meta: c.status === "active" ? undefined : <CompanyStatusBadge size="sm" status={c.status} />,
            perform: () => navigate(paths.admin.company(c.id)),
          })),
        },
        {
          label: "Open a workspace",
          idle: RECENT_RECORDS,
          items: sessionFirst.map((c) => ({
            id: `workspace:${c.id}`,
            label: c.name,
            hint: "Open the company workspace",
            keywords: companyKeywords(c),
            icon: <CompanyAvatar company={c} size="sm" />,
            perform: () => openWorkspace(c),
          })),
        },
        experience,
        themeSection,
      ];
    }

    const navItems = [...WORKSPACE_NAV.flatMap((group) => group.items), WORKSPACE_SETTINGS];
    const recentCustomers = [...customers].sort((a, b) => b.lastContactAt.localeCompare(a.lastContactAt));
    const recentLeads = [...leads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return [
      { label: "Go to", items: navItems.map((item) => navEntry("goto", item, navigate, { pathname })) },
      {
        label: "Quick actions",
        items: WORKSPACE_QUICK_ACTIONS.map((item) => navEntry("action", item, navigate, { keywords: "create add new" })),
      },
      {
        label: "Customers",
        idle: RECENT_RECORDS,
        items: recentCustomers.map((customer) => ({
          id: `customer:${customer.id}`,
          label: customer.name,
          hint: shortAddress(customer.address),
          keywords: `${customer.email} ${customer.phone}`,
          icon: <PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="xs" />,
          perform: () => navigate(paths.app.customer(customer.id)),
        })),
      },
      {
        label: "Leads",
        idle: RECENT_RECORDS,
        items: recentLeads.map((lead) => {
          const customerName = lookups.customer(lead.customerId)?.name ?? "Unknown customer";
          return {
            id: `lead:${lead.id}`,
            label: lead.title,
            hint: `${customerName} · ${STAGE_BY_ID[lead.stage].name}`,
            keywords: lead.serviceCategory,
            icon: <ModuleIcon moduleId={lead.moduleId} size="sm" />,
            meta: <span className="text-muted-foreground text-xs nums">{money(lead.value)}</span>,
            perform: () => navigate(paths.app.lead(lead.id)),
          };
        }),
      },
      {
        label: "Jobs",
        idle: RECENT_RECORDS,
        items: jobs.map((job) => ({
          id: `job:${job.id}`,
          label: job.title,
          hint: lookups.customer(job.customerId)?.name ?? "Unknown customer",
          keywords: `${job.number} ${job.number.replace(/\D/g, "")} ${job.serviceCategory}`,
          icon: <ModuleIcon moduleId={job.moduleId} size="sm" />,
          meta: <span className="font-mono text-muted-foreground text-xs">{job.number}</span>,
          perform: () => navigate(paths.app.job(job.id)),
        })),
      },
      {
        // Found by title, customer or number ("EST-1049", "1049"); nothing shows until something is typed.
        label: "Estimates",
        idle: 0,
        items: estimates.map((estimate) => ({
          id: `estimate:${estimate.id}`,
          label: estimate.title,
          hint: `${lookups.customer(estimate.customerId)?.name ?? "Unknown customer"} · ${ESTIMATE_STATUS[estimate.status].label}`,
          keywords: `${estimate.number} ${estimate.number.replace(/\D/g, "")}`,
          icon: <ModuleIcon moduleId={estimate.moduleId} size="sm" />,
          meta: <span className="font-mono text-muted-foreground text-xs">{estimate.number}</span>,
          perform: () => navigate(paths.app.estimate(estimate.id)),
        })),
      },
      {
        label: "Switch workspace",
        items: companies.map((c) => ({
          id: `switch:${c.id}`,
          label: c.name,
          hint: `${c.city}, ${c.state}`,
          keywords: companyKeywords(c),
          icon: <CompanyAvatar company={c} size="sm" />,
          meta: c.id === company.id ? <Current /> : undefined,
          perform: () => openWorkspace(c),
        })),
      },
      experience,
      themeSection,
    ];
  }, [
    surface,
    navigate,
    pathname,
    company,
    companies,
    switchCompany,
    customers,
    leads,
    jobs,
    estimates,
    lookups,
    theme,
    setTheme,
  ]);
}

/**
 * Route table. Every page and every surface layout is a lazy chunk, so each
 * surface only downloads what it shows.
 *
 * Page files live in src/features/<area>/<name>-page.tsx and default-export
 * the page component. `handle.title` feeds the document title and breadcrumbs.
 */
import type { ComponentType } from "react";
import { createBrowserRouter, type RouteObject } from "react-router";
import { AppFallback, NotFound, RouteError } from "@/components/shell/route-states";

export interface RouteHandle {
  /** Page title: document title + breadcrumb label. */
  title: string;
}

type Loader = () => Promise<{ default: ComponentType }>;

const lazyComponent = (load: Loader) => async () => ({ Component: (await load()).default });

/** A lazily loaded page. */
function page(title: string, load: Loader): Pick<RouteObject, "lazy" | "handle"> {
  return { lazy: lazyComponent(load), handle: { title } satisfies RouteHandle };
}

const adminRoutes: RouteObject[] = [
  { index: true, ...page("Overview", () => import("@/features/admin/overview-page")) },
  { path: "companies", ...page("Companies", () => import("@/features/admin/companies-page")) },
  { path: "companies/:companyId", ...page("Company", () => import("@/features/admin/company-detail-page")) },
  { path: "modules", ...page("Industry modules", () => import("@/features/admin/modules-page")) },
  { path: "modules/:moduleId", ...page("Module", () => import("@/features/admin/module-detail-page")) },
  { path: "plans", ...page("Plans & billing", () => import("@/features/admin/plans-page")) },
  { path: "integrations", ...page("GoHighLevel connections", () => import("@/features/admin/integrations-page")) },
  { path: "activity", ...page("Activity log", () => import("@/features/admin/activity-page")) },
  { path: "settings", ...page("Platform settings", () => import("@/features/admin/settings-page")) },
];

const workspaceRoutes: RouteObject[] = [
  { index: true, ...page("Dashboard", () => import("@/features/dashboard/dashboard-page")) },
  { path: "inbox", ...page("Inbox", () => import("@/features/inbox/inbox-page")) },
  { path: "inbox/:conversationId", ...page("Inbox", () => import("@/features/inbox/inbox-page")) },
  { path: "pipeline", ...page("Pipeline", () => import("@/features/pipeline/pipeline-page")) },
  { path: "pipeline/:leadId", ...page("Pipeline", () => import("@/features/pipeline/pipeline-page")) },
  { path: "customers", ...page("Customers", () => import("@/features/customers/customers-page")) },
  { path: "customers/:customerId", ...page("Customer", () => import("@/features/customers/customer-page")) },
  { path: "schedule", ...page("Schedule", () => import("@/features/schedule/schedule-page")) },
  { path: "estimates", ...page("Estimates", () => import("@/features/estimates/estimates-page")) },
  { path: "estimates/new", ...page("New estimate", () => import("@/features/estimates/estimate-builder-page")) },
  { path: "estimates/:estimateId", ...page("Estimate", () => import("@/features/estimates/estimate-page")) },
  { path: "calculator", ...page("Price calculator", () => import("@/features/calculator/calculator-page")) },
  { path: "jobs", ...page("Jobs", () => import("@/features/jobs/jobs-page")) },
  { path: "jobs/:jobId", ...page("Job", () => import("@/features/jobs/job-page")) },
  { path: "team", ...page("Team", () => import("@/features/team/team-page")) },
  { path: "team/:memberId", ...page("Team member", () => import("@/features/team/member-page")) },
  { path: "finance", ...page("Finance", () => import("@/features/finance/finance-page")) },
  { path: "automations", ...page("Automations", () => import("@/features/automations/automations-page")) },
  { path: "reports", ...page("Reports", () => import("@/features/reports/reports-page")) },
  { path: "settings", ...page("Settings", () => import("@/features/settings/settings-page")) },
  { path: "settings/:tab", ...page("Settings", () => import("@/features/settings/settings-page")) },
];

const fieldRoutes: RouteObject[] = [
  { index: true, ...page("Today", () => import("@/features/field/today-page")) },
  { path: "schedule", ...page("Schedule", () => import("@/features/field/schedule-page")) },
  { path: "visits/:appointmentId", ...page("Visit", () => import("@/features/field/visit-page")) },
  { path: "jobs/:jobId", ...page("Job", () => import("@/features/field/job-page")) },
  { path: "leads", ...page("Leads", () => import("@/features/field/leads-page")) },
  { path: "leads/:leadId", ...page("Lead", () => import("@/features/field/lead-page")) },
  { path: "profile", ...page("Profile", () => import("@/features/field/profile-page")) },
];

/**
 * Dev-only component gallery / data explorer (kept as a living style guide). The dev server serves it;
 * production builds (and so the PWA precache) leave it out.
 */
const previewRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: "/__preview",
        children: [
          { path: "shared", ...page("Shared components", () => import("@/dev/preview-shared")) },
          { path: "charts", ...page("Charts", () => import("@/dev/preview-charts")) },
          { path: "forms", ...page("Form kit", () => import("@/dev/preview-forms")) },
          { path: "pickers", ...page("Pickers", () => import("@/dev/preview-pickers")) },
          { path: "shell", ...page("Shell tools", () => import("@/dev/preview-shell")) },
          { path: "data", ...page("Data explorer", () => import("@/dev/preview-data")) },
        ],
      },
    ]
  : [];

export const router = createBrowserRouter([
  {
    lazy: lazyComponent(() => import("@/components/shell/root-layout")),
    HydrateFallback: AppFallback,
    ErrorBoundary: RouteError,
    children: [
      { path: "/", ...page("Welcome", () => import("@/features/launch/launch-page")) },
      {
        path: "/admin",
        lazy: lazyComponent(() => import("@/components/shell/admin-layout")),
        children: [...adminRoutes, { path: "*", Component: NotFound }],
      },
      {
        path: "/app",
        lazy: lazyComponent(() => import("@/components/shell/workspace-layout")),
        children: [...workspaceRoutes, { path: "*", Component: NotFound }],
      },
      {
        path: "/field",
        lazy: lazyComponent(() => import("@/components/shell/field-layout")),
        children: [...fieldRoutes, { path: "*", Component: NotFound }],
      },
      {
        path: "/estimate/:companySlug",
        lazy: lazyComponent(() => import("@/components/shell/public-layout")),
        children: [{ index: true, ...page("Get an estimate", () => import("@/features/estimator/estimator-page")) }],
      },
      ...previewRoutes,
      { path: "*", Component: NotFound },
    ],
  },
]);

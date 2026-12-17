/**
 * Single source of truth for URLs. Always link with these helpers — never
 * hand-write a path string in a feature.
 *
 * Four surfaces:
 *   /admin     Platform admin console (we, the SaaS operator)
 *   /app       Company workspace (owner, office, dispatch, sales)
 *   /field     Technician mobile app (PWA)
 *   /estimate  Customer-facing interactive price calculator (public)
 */
export const paths = {
  /** Experience launcher — pick which surface to explore. */
  home: "/",

  admin: {
    root: "/admin",
    companies: "/admin/companies",
    company: (companyId: string) => `/admin/companies/${companyId}`,
    modules: "/admin/modules",
    module: (moduleId: string) => `/admin/modules/${moduleId}`,
    plans: "/admin/plans",
    integrations: "/admin/integrations",
    activity: "/admin/activity",
    settings: "/admin/settings",
  },

  app: {
    root: "/app",
    inbox: "/app/inbox",
    conversation: (conversationId: string) => `/app/inbox/${conversationId}`,
    pipeline: "/app/pipeline",
    lead: (leadId: string) => `/app/pipeline/${leadId}`,
    customers: "/app/customers",
    customer: (customerId: string) => `/app/customers/${customerId}`,
    schedule: "/app/schedule",
    estimates: "/app/estimates",
    estimateNew: "/app/estimates/new",
    estimate: (estimateId: string) => `/app/estimates/${estimateId}`,
    calculator: "/app/calculator",
    jobs: "/app/jobs",
    job: (jobId: string) => `/app/jobs/${jobId}`,
    team: "/app/team",
    /** The Team page on one of its tabs (members is the bare path). */
    teamTab: (tab: TeamTab) => (tab === "members" ? "/app/team" : withQuery("/app/team", { tab })),
    member: (memberId: string) => `/app/team/${memberId}`,
    finance: "/app/finance",
    automations: "/app/automations",
    /** Automations with one workflow's detail panel open. */
    automation: (automationId: string) => withQuery("/app/automations", { automation: automationId }),
    reports: "/app/reports",
    settings: "/app/settings",
    settingsTab: (tab: SettingsTab) => `/app/settings/${tab}`,
    /** Settings → Integrations, scrolled to a section of the GoHighLevel tab (the tab clears the hash once handled). */
    settingsIntegrations: (section?: IntegrationsSection) =>
      section ? `/app/settings/integrations#ghl-${section}` : "/app/settings/integrations",

    /*
     * Deep links between features. The target page reads these query params
     * (see `linkParams` below) and opens the right form / record.
     */
    /** Pipeline with the "New lead" sheet open. */
    leadNew: "/app/pipeline?new=lead",
    /** Customers with the "Add customer" sheet open. */
    customerNew: "/app/customers?new=customer",
    /** Estimate builder pre-filled from a lead or customer, or editing a draft. */
    estimateFor: (opts: { leadId?: string; customerId?: string; editId?: string }) =>
      withQuery("/app/estimates/new", { lead: opts.leadId, customer: opts.customerId, edit: opts.editId }),
    /** Schedule with the "New appointment" sheet open, optionally pre-filled. */
    appointmentNew: (opts: { type?: string; leadId?: string; jobId?: string; customerId?: string } = {}) =>
      withQuery("/app/schedule", {
        new: opts.type ?? "site_visit",
        lead: opts.leadId,
        job: opts.jobId,
        customer: opts.customerId,
      }),
    /** Schedule focused on one appointment (opens its detail). */
    appointment: (appointmentId: string) => withQuery("/app/schedule", { appointment: appointmentId }),
    /** Inbox on the thread with a customer (created if there is none yet). */
    inboxFor: (customerId: string) => withQuery("/app/inbox", { customer: customerId }),
    /** Finance with the "Add expense" sheet open, optionally tied to a job. */
    expenseNew: (jobId?: string) => withQuery("/app/finance", { new: "expense", job: jobId }),
  },

  field: {
    root: "/field",
    schedule: "/field/schedule",
    appointment: (appointmentId: string) => `/field/visits/${appointmentId}`,
    job: (jobId: string) => `/field/jobs/${jobId}`,
    leads: "/field/leads",
    lead: (leadId: string) => `/field/leads/${leadId}`,
    profile: "/field/profile",
  },

  /** Public estimator for one company. */
  estimate: (companySlug: string) => `/estimate/${companySlug}`,
} as const;

function withQuery(path: string, params: Record<string, string | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * Query-param names used by the deep links above. Target pages read them with
 * `useSearchParams()` and clear them once handled.
 *
 *   /app/pipeline?new=lead
 *   /app/customers?new=customer                                    (open the add-customer sheet)
 *   /app/estimates/new?lead=<leadId>&customer=<customerId>&edit=<estimateId>
 *   /app/schedule?new=<appointmentType>&lead=&job=&customer=      (open the new-appointment sheet)
 *   /app/schedule?appointment=<appointmentId>                      (open an appointment)
 *   /app/inbox?customer=<customerId>
 *   /app/finance?new=expense&job=<jobId>
 *   /app/team?tab=<workload|performance|roles>                     (the tab stays in the URL)
 *   /app/automations?automation=<automationId>                     (open a workflow's panel)
 *   /estimate/<slug>?module=<moduleId>&service=<serviceId>         (start the estimator on a service)
 */
export const linkParams = {
  new: "new",
  lead: "lead",
  customer: "customer",
  job: "job",
  edit: "edit",
  appointment: "appointment",
  module: "module",
  service: "service",
  tab: "tab",
  automation: "automation",
} as const;

export type TeamTab = "members" | "workload" | "performance" | "roles";

/** Sections of Settings → Integrations a link can scroll to (`#ghl-<section>`). */
export type IntegrationsSection = "connection" | "what-syncs" | "mapping" | "conflicts" | "sync-log";

export type SettingsTab =
  | "company"
  | "services"
  | "price-book"
  | "templates"
  | "integrations"
  | "permissions"
  | "notifications";

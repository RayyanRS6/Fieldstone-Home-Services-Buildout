/**
 * The permission catalog and the default role → permission matrix. Every
 * company starts from DEFAULT_ROLE_PERMISSIONS and can adjust it in
 * Settings → Permissions.
 */
import type { PermissionGroup, PermissionKey, RolePermissions } from "@/types";

type PermissionCopy = Omit<PermissionGroup["permissions"][number], "key">;

/** Copy for every permission. Typed as a record so a new PermissionKey without copy fails the typecheck. */
const PERMISSION_COPY: Record<PermissionKey, PermissionCopy> = {
  "leads.view": {
    label: "View leads",
    description: "See the pipeline, lead details and customer history",
  },
  "leads.edit": {
    label: "Edit leads",
    description: "Create leads, update details and move them between stages",
  },
  "leads.assign": {
    label: "Assign leads",
    description: "Set or change who owns a lead",
  },
  "estimates.view": {
    label: "View estimates",
    description: "Open estimates and see pricing, status and customer activity",
  },
  "estimates.create": {
    label: "Create and send estimates",
    description: "Build estimates from the price book and send them to customers",
  },
  "estimates.approve": {
    label: "Approve estimates",
    description: "Sign off discounts and mark estimates accepted or declined",
  },
  "jobs.view": {
    label: "View jobs",
    description: "See job details, tasks, notes and photos",
  },
  "jobs.update": {
    label: "Update jobs",
    description: "Check off tasks, add notes and photos, and change job status",
  },
  "jobs.assign": {
    label: "Assign crews",
    description: "Choose the lead technician and crew for a job",
  },
  "schedule.view": {
    label: "View schedule",
    description: "See the team calendar and upcoming visits",
  },
  "schedule.manage": {
    label: "Manage schedule",
    description: "Book, reschedule and cancel visits for anyone on the team",
  },
  "finance.view": {
    label: "View financials",
    description: "See revenue, job costs, margins and expenses",
  },
  "finance.manage": {
    label: "Manage expenses",
    description: "Log and approve expenses and edit job budgets",
  },
  "team.view": {
    label: "View team",
    description: "See the team directory, skills and availability",
  },
  "team.manage": {
    label: "Manage team",
    description: "Invite people, change roles and set pay rates",
  },
  "reports.view": {
    label: "View reports",
    description: "Open sales, revenue and team performance reports",
  },
  "settings.manage": {
    label: "Manage settings",
    description: "Edit company details, services, price book and templates",
  },
  "integrations.manage": {
    label: "Manage integrations",
    description: "Connect GoHighLevel and control what syncs",
  },
};

function group(id: string, label: string, keys: PermissionKey[]): PermissionGroup {
  return { id, label, permissions: keys.map((key) => ({ key, ...PERMISSION_COPY[key] })) };
}

/** Every permission, grouped by product area in the order the settings matrix shows them. */
export const PERMISSION_GROUPS: PermissionGroup[] = [
  group("leads", "Leads", ["leads.view", "leads.edit", "leads.assign"]),
  group("estimates", "Estimates", ["estimates.view", "estimates.create", "estimates.approve"]),
  group("jobs", "Jobs", ["jobs.view", "jobs.update", "jobs.assign"]),
  group("schedule", "Schedule", ["schedule.view", "schedule.manage"]),
  group("finance", "Finance", ["finance.view", "finance.manage"]),
  group("team", "Team", ["team.view", "team.manage"]),
  group("settings", "Reports & settings", ["reports.view", "settings.manage", "integrations.manage"]),
];

/** Every permission key, in catalog order. */
export const PERMISSION_KEYS = Object.keys(PERMISSION_COPY) as PermissionKey[];

/**
 * What each role can do out of the box.
 * - Owner: everything.
 * - Admin: everything except the GoHighLevel connection, which holds the
 *   company's integration token and stays with the owner.
 * - Dispatcher: runs the board — schedule and jobs, with read access to the
 *   leads, estimates and people they are scheduling around.
 * - Sales: works leads and estimates; approvals stay with owner / admin.
 * - Technician: their schedule, their jobs and the leads they visit.
 */
export const DEFAULT_ROLE_PERMISSIONS: RolePermissions = {
  owner: [...PERMISSION_KEYS],
  admin: PERMISSION_KEYS.filter((key) => key !== "integrations.manage"),
  dispatcher: [
    "leads.view",
    "estimates.view",
    "jobs.view",
    "jobs.update",
    "jobs.assign",
    "schedule.view",
    "schedule.manage",
    "team.view",
  ],
  sales: [
    "leads.view",
    "leads.edit",
    "leads.assign",
    "estimates.view",
    "estimates.create",
    "jobs.view",
    "schedule.view",
  ],
  technician: ["leads.view", "jobs.view", "jobs.update", "schedule.view"],
};

/**
 * The live counts behind `NavItem.badge` (see ./nav.ts), computed from the
 * store for the sidebars and the phone tab bar.
 */
import { isSameDay, parseISO } from "date-fns";
import { useMemo } from "react";
import { useCompanies, useCurrentCompany, useWorkspaceCount } from "@/store";
import type { AppointmentStatus, WorkspaceData } from "@/types";
import type { NavBadge } from "./nav";

export type NavCounts = Partial<Record<NavBadge, number>>;

/** Appointments that no longer need anyone today. */
const CLOSED: ReadonlySet<AppointmentStatus> = new Set<AppointmentStatus>(["completed", "cancelled", "no_show"]);

const unreadConversations = (ws: WorkspaceData): number => ws.conversations.filter((c) => c.unreadCount > 0).length;
const newLeads = (ws: WorkspaceData): number => ws.leads.filter((l) => l.stage === "new").length;
function todayRemaining(ws: WorkspaceData): number {
  const today = new Date();
  return ws.appointments.filter((a) => !CLOSED.has(a.status) && isSameDay(parseISO(a.start), today)).length;
}

/**
 * Unread conversations for the inbox badge. Until GoHighLevel is connected the inbox shows its connect
 * screen, so it counts nothing.
 */
export function useInboxCount(): number {
  const inboxOpen = useCurrentCompany().ghl.status !== "pending";
  const unread = useWorkspaceCount(unreadConversations);
  return inboxOpen ? unread : 0;
}

/**
 * Workspace: unread conversations, new leads and today's remaining appointments.
 * Each count is its own subscription, so the sidebar and tab bar re-render only when a number changes.
 * Read it where the counts are shown (the sidebar's menu), not in a layout: a layout re-rendered by a
 * moved lead re-renders the frame around every page.
 */
export function useWorkspaceNavCounts(): NavCounts {
  const inbox = useInboxCount();
  const fresh = useWorkspaceCount(newLeads);
  const remaining = useWorkspaceCount(todayRemaining);
  return useMemo(
    () => ({ inbox, newLeads: fresh, todayRemaining: remaining }),
    [inbox, fresh, remaining],
  );
}

/** Admin: company accounts and GoHighLevel connections that are not healthy. */
export function useAdminNavCounts(): NavCounts {
  const companies = useCompanies();
  return useMemo(
    () => ({
      companies: companies.length,
      ghlAttention: companies.filter((c) => c.ghl.status !== "connected").length,
    }),
    [companies],
  );
}

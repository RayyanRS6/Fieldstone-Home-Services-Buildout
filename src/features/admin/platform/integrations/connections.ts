/**
 * Fleet view of every tenant's GoHighLevel link: the connection record on the
 * company plus what its own sync log says.
 */
import { isQueued } from "@/features/settings/integrations/selectors";
import type { Company, GhlConnection, GhlStatus, SyncEvent, WorkspaceData } from "@/types";

export interface ConnectionRow {
  company: Company;
  ghl: GhlConnection;
  /** Latest successful sync, from the log when there is one. */
  lastSyncAt?: string;
  /** Failed events and open conflicts while sync runs — what a person has to look at. */
  needsReview: number;
  /** Changes saved while offline (disconnected, not connected yet or suspended), waiting for sync to resume. */
  queued: number;
}

/** Problems first: a broken link, then a struggling one, then tenants still to connect. */
export const STATUS_RANK: Record<GhlStatus, number> = { disconnected: 0, degraded: 1, pending: 2, connected: 3 };

/**
 * The failures someone still has to look at, as the workspace's own sync status counts them: a rejected token
 * ("· 401") older than a reconnect was fixed by that reconnect and stays in the log as history only.
 */
function openFailures(events: readonly SyncEvent[], ghl: GhlConnection): number {
  const reconnectedMs = ghl.status === "connected" && ghl.connectedAt ? Date.parse(ghl.connectedAt) : undefined;
  const superseded = (event: SyncEvent): boolean =>
    reconnectedMs !== undefined && event.detail.endsWith("· 401") && Date.parse(event.at) < reconnectedMs;
  return events.filter((event) => event.status === "failed" && !superseded(event)).length;
}

export function connectionRows(
  companies: readonly Company[],
  workspaces: Readonly<Record<string, WorkspaceData | undefined>>,
): ConnectionRow[] {
  return companies
    .map((company) => {
      const events = workspaces[company.id]?.syncEvents ?? [];
      // A suspension pauses sync whatever the token's state (as the workspace's own sync status reads it), so
      // the team's changes queue there too — "N queued", not failures "to review".
      const offline =
        company.ghl.status === "disconnected" || company.ghl.status === "pending" || company.status === "suspended";
      const failed = openFailures(events, company.ghl);
      const conflicts = events.filter((event) => event.status === "conflict" && !event.conflict?.resolved).length;
      return {
        company,
        ghl: company.ghl,
        lastSyncAt: events.find((event) => event.status === "success")?.at ?? company.ghl.lastSyncAt,
        needsReview: offline ? 0 : failed + conflicts,
        // Only the changes waiting for the connection — the failure that cut it ("Connection lost · 401") is not one.
        queued: offline ? events.filter(isQueued).length : 0,
      };
    })
    .sort(
      (a, b) =>
        STATUS_RANK[a.ghl.status] - STATUS_RANK[b.ghl.status] ||
        b.ghl.errors24h - a.ghl.errors24h ||
        a.company.name.localeCompare(b.company.name),
    );
}

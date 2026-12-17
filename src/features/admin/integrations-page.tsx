import { type ReactElement, useMemo } from "react";
import { Page, PageHeader } from "@/components/shared/page";
import { StatStrip } from "@/components/shared/stat-card";
import { number, percent, plural } from "@/lib/format";
import { useCompanies, useWorkspaceStore } from "@/store";
import type { GhlStatus } from "@/types";
import { connectionRows } from "./platform/integrations/connections";
import { ConnectionsTable } from "./platform/integrations/connections-table";
import { TenancyExplainer, TrafficCards } from "./platform/integrations/fleet-cards";

export default function AdminIntegrationsPage(): ReactElement {
  const companies = useCompanies();
  const workspaces = useWorkspaceStore((s) => s.byCompany);
  const rows = useMemo(() => connectionRows(companies, workspaces), [companies, workspaces]);

  const counts = useMemo(() => {
    const tally: Record<GhlStatus, number> = { connected: 0, degraded: 0, disconnected: 0, pending: 0 };
    for (const row of rows) tally[row.ghl.status] += 1;
    return tally;
  }, [rows]);

  const errors24h = rows.reduce((total, row) => total + row.ghl.errors24h, 0);
  // The Disconnected tile's hint counts its own rows' queues: a company suspended with a healthy token, or one
  // not connected yet, shows its queue on its row only.
  const disconnected = rows.filter((row) => row.ghl.status === "disconnected");
  const queued = disconnected.reduce((total, row) => total + row.queued, 0);
  // A suspended company's changes wait for its reactivation, not for a reconnect.
  const queuedSuspended = disconnected
    .filter((row) => row.company.status === "suspended")
    .reduce((total, row) => total + row.queued, 0);
  const total = companies.length;

  return (
    <Page>
      <PageHeader
        description="Every company syncs with its own GoHighLevel sub-account. This is the health of each link — step in when one degrades or drops."
        title="GoHighLevel connections"
      />

      <StatStrip
        items={[
          {
            label: "Connected",
            value: number(counts.connected),
            hint: total > 0 ? `${percent(counts.connected / total)} of companies` : "No companies yet",
          },
          {
            label: "Degraded",
            value: number(counts.degraded),
            hint: counts.degraded > 0 ? `${plural(errors24h, "error")} across tenants in 24 hours` : "Every link is healthy",
          },
          {
            label: "Disconnected",
            value: number(counts.disconnected),
            hint:
              counts.disconnected === 0
                ? "None offline"
                : queued === 0
                  ? "No changes queued yet"
                  : queued === queuedSuspended
                    ? `${plural(queued, "change")} queued until reactivated`
                    : `${plural(queued, "change")} queued until they reconnect`,
          },
          {
            label: "Not connected yet",
            value: number(counts.pending),
            hint: counts.pending > 0 ? "Waiting for a private integration token" : "Everyone is linked",
          },
        ]}
      />

      {/* The platform error rate leads the second chart card, above its 12-month line. */}
      <TrafficCards />
      <ConnectionsTable rows={rows} />
      <TenancyExplainer />
    </Page>
  );
}

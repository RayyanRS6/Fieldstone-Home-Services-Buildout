import {
  ActivityIcon,
  KeyRoundIcon,
  PencilIcon,
  PlugIcon,
  PlugZapIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
  UnplugIcon,
} from "lucide-react";
import { type ReactElement, useState } from "react";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { GhlChip, SyncDirectionIcon } from "@/components/shared/ghl";
import { SectionCard } from "@/components/shared/section-card";
import { GhlStatusBadge, ToneBadge } from "@/components/shared/status-badge";
import { SyncEventBadge } from "@/components/shell/sync-panel";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { GHL_SCOPES } from "@/data/companies";
import { GHL_STATUS, SYNC_ENTITY, type Tone } from "@/data/labels";
import { compact, number, percent, relativeTime, shortDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { usePlatformStore, useWorkspaceFor } from "@/store";
import type { Company, GhlConnection, GhlStatus } from "@/types";
import { possessive } from "../metrics";
import { ConnectSheet, EditConnectionSheet } from "./ghl-sheets";

/** Calls a company makes to GoHighLevel a day: a steady reconciliation load plus per-seat activity. */
function dailyCalls(company: Company): number {
  return Math.max(1, Math.round((6180 + company.seatsUsed * 1143) / 30));
}

const WEBHOOKS: Record<GhlConnection["webhooks"], { label: string; tone: Tone }> = {
  healthy: { label: "Healthy", tone: "success" },
  failing: { label: "Failing", tone: "error" },
  not_configured: { label: "Not configured", tone: "neutral" },
};

const EXPERIENCE: Record<GhlStatus, string> = {
  connected: "Everything syncs both ways within seconds; the top bar reads “Synced”.",
  degraded: "Sync keeps running but some calls fail — their top bar shows how many need review.",
  disconnected: "Changes still save and queue as “Saved — sync queued”; a banner asks them to reconnect.",
  pending: "The workspace works, nothing syncs; a banner invites them to connect GoHighLevel.",
};

/** A billing suspension pauses sync whatever the token's state, so it explains the workspace instead. */
const SUSPENDED_EXPERIENCE =
  "Sync, automations and online estimates are paused while the workspace is suspended. The team keeps working; changes queue until it's reactivated.";

function randomLast4(): string {
  return Math.random().toString(16).slice(2, 6).padEnd(4, "0");
}

/** This tenant's GoHighLevel link as we manage it: identity, token, health, recent traffic and demo switches. */
export function GhlTab({ company }: { company: Company }): ReactElement {
  const ws = useWorkspaceFor(company.id);
  const ghl = company.ghl;
  const [testing, setTesting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const live = ghl.status === "connected" || ghl.status === "degraded";
  // A suspension keeps sync paused whatever the token does, so the demo switches below stay off until it's reactivated.
  const suspended = company.status === "suspended";
  // A suspended company's pushes wait for reactivation: they read "Queued", like an outage's.
  const offline = !live || suspended;
  const events = ws?.syncEvents.slice(0, 8) ?? [];
  const calls = dailyCalls(company);

  const update = (patch: Partial<GhlConnection>): void => usePlatformStore.getState().updateGhl(company.id, patch);

  const test = (): void => {
    setTesting(true);
    window.setTimeout(() => {
      setTesting(false);
      if (suspended) {
        if (live) {
          notify.success(
            "Connection OK",
            `Token valid · ${ghl.scopes.length} scopes — sync stays paused until the company is reactivated.`,
          );
        } else {
          notify.error(
            "Can't reach GoHighLevel",
            "The token was revoked when the company was suspended. Reactivate the company, then reconnect with a new private integration token.",
          );
        }
      } else if (ghl.status === "connected") {
        notify.success("Connection OK", `Token valid · ${ghl.scopes.length} scopes · ${number(ghl.avgLatencyMs)} ms average`);
      } else if (ghl.status === "degraded") {
        notify.warning("Connected, with errors", `${number(ghl.errors24h)} calls failed in the last 24 hours — webhooks need attention.`);
      } else {
        notify.error("Can't reach GoHighLevel", "The token was revoked. Reconnect with a new private integration token.");
      }
    }, 900);
  };

  const simulate = (status: Exclude<GhlStatus, "pending">): void => {
    const now = new Date().toISOString();
    if (status === "degraded") {
      update({ status, errors24h: Math.max(ghl.errors24h, 14), webhooks: "failing", avgLatencyMs: Math.max(ghl.avgLatencyMs, 840) });
      notify.success("Marked degraded", `${possessive(company.name)} link now reports failing calls and webhooks.`);
    } else if (status === "disconnected") {
      update({ status, webhooks: "failing", avgLatencyMs: 0, errors24h: 0 });
      notify.success("Marked disconnected", `${possessive(company.name)} changes will queue until it reconnects.`);
    } else {
      update({
        status,
        errors24h: 0,
        webhooks: "healthy",
        avgLatencyMs: 236,
        lastSyncAt: now,
        connectedAt: ghl.connectedAt ?? now,
        tokenLast4: ghl.tokenLast4 || randomLast4(),
        scopes: ghl.scopes.length > 0 ? ghl.scopes : [...GHL_SCOPES],
      });
      notify.success("Reconnected", `${company.name} is syncing with GoHighLevel again.`);
    }
  };

  const rotate = (): void => {
    const last4 = randomLast4();
    update({ tokenLast4: last4 });
    notify.success("Token rotated", `The new token ends in ${last4}. The old one stops working in 10 minutes.`);
  };

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <SectionCard
          action={
            <>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label="Edit connection"
                      className="sm:hidden"
                      onClick={() => setEditing(true)}
                      size="icon-sm"
                      variant="ghost"
                    />
                  }
                >
                  <PencilIcon aria-hidden="true" />
                </TooltipTrigger>
                <TooltipPopup>Edit connection</TooltipPopup>
              </Tooltip>
              <Button className="max-sm:hidden" onClick={() => setEditing(true)} size="sm" variant="ghost">
                <PencilIcon aria-hidden="true" />
                Edit
              </Button>
              {ghl.status === "pending" ? (
                <Button disabled={suspended} onClick={() => setConnecting(true)} size="sm" variant="outline">
                  <PlugIcon aria-hidden="true" />
                  Connect
                </Button>
              ) : (
                <Button aria-label="Test connection" loading={testing} onClick={test} size="sm" variant="outline">
                  <ActivityIcon aria-hidden="true" />
                  {/* Short on phones, so the card title keeps its line. */}
                  <span className="sm:hidden">Test</span>
                  <span className="max-sm:hidden">Test connection</span>
                </Button>
              )}
            </>
          }
          contentClassName="flex flex-col gap-5"
          description={
            <span className="flex flex-wrap items-center gap-1.5">
              <GhlStatusBadge status={ghl.status} />
              {ghl.lastSyncAt && (
                <span className="nums">
                  {live ? `Synced ${relativeTime(ghl.lastSyncAt)}` : `Last sync ${shortDate(ghl.lastSyncAt)}`}
                </span>
              )}
            </span>
          }
          title={
            <span className="flex items-center gap-2 whitespace-nowrap">
              <GhlChip /> Sub-account
            </span>
          }
        >
          <DetailList columns={2}>
            <DetailItem label="Location">{ghl.locationName || company.name}</DetailItem>
            <DetailItem label="Location ID">
              {ghl.locationId ? (
                // A size smaller on phones, so a 20-character ID fits its half-width column.
                <span className="break-all font-mono text-xs sm:text-[13px]">{ghl.locationId}</span>
              ) : (
                <span className="text-muted-foreground">Not set</span>
              )}
            </DetailItem>
            <DetailItem label="Private integration token">
              {ghl.tokenLast4 ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[13px]">pit-••••••••{ghl.tokenLast4}</span>
                  {live && (
                    <Button onClick={rotate} size="xs" variant="outline">
                      <KeyRoundIcon aria-hidden="true" />
                      Rotate
                    </Button>
                  )}
                </span>
              ) : (
                <span className="text-muted-foreground">Not connected</span>
              )}
            </DetailItem>
            <DetailItem label="Scopes">
              <span className="nums">
                {ghl.scopes.length > 0 ? `${ghl.scopes.length} of ${GHL_SCOPES.length} granted` : "None yet"}
              </span>
            </DetailItem>
            <DetailItem label="Pipeline">{ghl.pipelineName}</DetailItem>
            <DetailItem label="Calendar">{ghl.calendarName}</DetailItem>
            <DetailItem label="Webhooks">
              <ToneBadge dot tone={WEBHOOKS[ghl.webhooks].tone}>
                {WEBHOOKS[ghl.webhooks].label}
              </ToneBadge>
            </DetailItem>
            <DetailItem label="Connected">
              {ghl.connectedAt ? shortDate(ghl.connectedAt) : <span className="text-muted-foreground">Not yet</span>}
            </DetailItem>
          </DetailList>

          <dl className="grid grid-cols-2 gap-3 *:rounded-xl *:border *:shadow-xs/5 sm:grid-cols-5">
            <Metric label="Contacts" value={compact(ghl.contactsSynced)} />
            <Metric label="Opportunities" value={compact(ghl.opportunitiesSynced)} />
            <Metric label="Appointments" value={compact(ghl.appointmentsSynced)} />
            <Metric
              label="Error rate, 24h"
              tone={ghl.errors24h > 5 ? "warning" : undefined}
              value={live ? percent(ghl.errors24h / calls, 1) : "—"}
            />
            <Metric className="col-span-2 sm:col-span-1" label="Avg latency" value={live && ghl.avgLatencyMs > 0 ? `${number(ghl.avgLatencyMs)} ms` : "—"} />
          </dl>
          {ghl.scopes.length > 0 && (
            <details className="group text-sm">
              <summary className="cursor-pointer text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:underline">
                Show granted scopes
              </summary>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {ghl.scopes.map((scope) => (
                  <li className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground" key={scope}>
                    {scope}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </SectionCard>

        <SectionCard description="This workspace's latest pushes and pulls" flush title="Recent sync events">
          {events.length > 0 ? (
            <ul className="flex flex-col divide-y">
              {events.map((event) => (
                <li className="flex items-start gap-3 px-4 py-3 sm:px-5" key={event.id}>
                  <SyncDirectionIcon className="mt-0.5" direction={event.direction} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm leading-5">{event.summary}</span>
                    <span className="truncate text-muted-foreground text-xs">
                      {SYNC_ENTITY[event.entity]} · <span className="font-mono">{event.detail}</span>
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <SyncEventBadge event={event} offline={offline} />
                    <span className="nums text-muted-foreground text-xs">{relativeTime(event.at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              className="py-10"
              compact
              description={
                live
                  ? "The first pushes and pulls land here within a few minutes."
                  : "Pushes and pulls show up here once GoHighLevel is connected."
              }
              icon={RefreshCwIcon}
              title={live ? "First sync on its way" : "No sync events yet"}
            />
          )}
        </SectionCard>
      </div>

      <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-20">
        <SectionCard contentClassName="flex flex-col gap-4" description="Simulate a state for the demo" title="Admin controls">
          <div className="flex flex-col gap-2">
            <Button
              className="justify-start"
              disabled={suspended || ghl.status === "degraded" || ghl.status === "pending"}
              onClick={() => simulate("degraded")}
              variant="outline"
            >
              <TriangleAlertIcon aria-hidden="true" />
              Mark degraded
            </Button>
            <Button
              className="justify-start"
              disabled={suspended || ghl.status === "disconnected" || ghl.status === "pending"}
              onClick={() => simulate("disconnected")}
              variant="outline"
            >
              <UnplugIcon aria-hidden="true" />
              Disconnect
            </Button>
            <Button
              className="justify-start"
              disabled={suspended || ghl.status === "connected"}
              onClick={() => (ghl.status === "pending" ? setConnecting(true) : simulate("connected"))}
              variant="outline"
            >
              <PlugZapIcon aria-hidden="true" />
              {ghl.status === "pending" ? "Connect" : "Reconnect"}
            </Button>
          </div>
          <div className="rounded-xl bg-muted/56 p-3 text-xs">
            <p className="font-medium">
              While it's {suspended ? "suspended" : GHL_STATUS[ghl.status].label.toLowerCase()}
            </p>
            <p className="mt-1 text-pretty text-muted-foreground">
              {suspended
                ? ghl.status === "disconnected"
                  ? `${SUSPENDED_EXPERIENCE} Its token was revoked with the suspension — reconnect here once it's reactivated (More actions → Reactivate company).`
                  : SUSPENDED_EXPERIENCE
                : EXPERIENCE[ghl.status]}
            </p>
          </div>
        </SectionCard>
        <SectionCard contentClassName="flex gap-3" title="Tenant isolation">
          <ShieldCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p className="text-pretty text-muted-foreground text-sm">
            One company, one GoHighLevel sub-account. Its token, contacts, pipeline and calendar belong to this location
            alone — nothing is shared across tenants.
          </p>
        </SectionCard>
      </aside>

      <EditConnectionSheet company={company} onOpenChange={setEditing} open={editing} />
      <ConnectSheet company={company} onOpenChange={setConnecting} open={connecting} />
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
  className,
}: {
  label: string;
  value: string;
  tone?: "warning";
  className?: string;
}): ReactElement {
  return (
    <div className={cn("flex flex-col gap-1 bg-card px-3 py-2.5", className)}>
      <dt className="truncate text-muted-foreground text-xs">{label}</dt>
      <dd className={cn("nums font-semibold text-base tracking-tight", tone === "warning" && "text-warning-foreground")}>{value}</dd>
    </div>
  );
}

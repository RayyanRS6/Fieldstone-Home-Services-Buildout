/**
 * 1 · Connection — the company's GoHighLevel sub-account, its token, scopes,
 * health and the actions that go with each state (connected, degraded,
 * disconnected, never connected).
 */
import { CircleAlertIcon, KeyRoundIcon, PlugIcon, RefreshCwIcon, TimerIcon, UnplugIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SyncedHint } from "@/components/shared/ghl";
import { GhlStatusBadge, ToneBadge } from "@/components/shared/status-badge";
import { issueBreakdown } from "@/components/shell/sync-panel";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { GHL_SCOPES } from "@/data/companies";
import { dateTime, fullDate, number, plural, relativeTime, shortDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useCurrentCompany, usePlatformStore, useSyncStatus, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import { ConnectWizard } from "./connect-wizard";
import {
  ConnectionTile,
  CopyButton,
  Explainer,
  Fact,
  FactGrid,
  ScopeChecklist,
  WebhookStatus,
} from "./connection-parts";
import { useTimers } from "./hooks";
import { RotateTokenDialog } from "./rotate-token-dialog";
import {
  checkScopes,
  isLive,
  isQueued,
  lastAuthFailure,
  type LogStatus,
  maskedToken,
  sampleLatency,
} from "./selectors";

/** Above this a round trip reads as slow. */
const SLOW_MS = 800;

export interface ConnectionSectionProps {
  /** Open the sync log filtered to one status. */
  onShowLog: (status: LogStatus) => void;
}

export function ConnectionSection({ onShowLog }: ConnectionSectionProps): ReactElement {
  const company = useCurrentCompany();
  const updateGhl = usePlatformStore((s) => s.updateGhl);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const { ghl } = company;

  return (
    <>
      {ghl.status === "pending" ? (
        <PendingConnection onConnect={() => setWizardOpen(true)} />
      ) : (
        <LiveConnection
          onDisconnect={() => setDisconnectOpen(true)}
          onReconnect={() => setWizardOpen(true)}
          onRotate={() => setRotateOpen(true)}
          onShowLog={onShowLog}
        />
      )}
      <ConnectWizard onOpenChange={setWizardOpen} open={wizardOpen} />
      <RotateTokenDialog onOpenChange={setRotateOpen} open={rotateOpen} />
      <ConfirmDialog
        confirmLabel="Disconnect"
        description={`Fieldstone stops syncing with “${ghl.locationName}”. Changes keep saving here and wait in a queue until you reconnect — nothing is deleted in GoHighLevel.`}
        destructive
        onConfirm={() => {
          updateGhl(company.id, { status: "disconnected", webhooks: "not_configured" });
          notify.info("GoHighLevel disconnected", "Changes made from now on are queued until you reconnect.");
        }}
        onOpenChange={setDisconnectOpen}
        open={disconnectOpen}
        title="Disconnect GoHighLevel?"
      />
    </>
  );
}

/* ── connected · degraded · disconnected ───────────────────────────────── */

interface LiveConnectionProps extends ConnectionSectionProps {
  onReconnect: () => void;
  onRotate: () => void;
  onDisconnect: () => void;
}

function LiveConnection({ onReconnect, onRotate, onDisconnect, onShowLog }: LiveConnectionProps): ReactElement {
  const company = useCurrentCompany();
  const { ghl } = company;
  const status = useSyncStatus();
  const syncEvents = useWorkspaceSlice("syncEvents");
  const actions = useWorkspaceActions();
  const updateGhl = usePlatformStore((s) => s.updateGhl);
  const schedule = useTimers();
  // Keeps "Last sync · 2m ago" current.
  useNow();
  const [testing, setTesting] = useState(false);
  const [registering, setRegistering] = useState(false);

  const live = isLive(ghl.status);
  const degraded = ghl.status === "degraded";
  // A billing suspension pauses sync whatever the token's health; it comes back when the account is reactivated.
  const paused = status.paused;
  const scopeChecks = useMemo(() => checkScopes(ghl.scopes), [ghl.scopes]);
  const missingScopes = scopeChecks.reduce((sum, check) => sum + check.missing.length, 0);
  const queued = useMemo(() => syncEvents.filter(isQueued).length, [syncEvents]);
  const lastFailure = useMemo(() => lastAuthFailure(syncEvents), [syncEvents]);
  const syncing = status.state === "syncing";
  const breakdown = live ? issueBreakdown(status) : "";

  const testConnection = (): void => {
    setTesting(true);
    const latency = sampleLatency(ghl.avgLatencyMs);
    schedule(
      () => {
        setTesting(false);
        if (!live) {
          notify.error(
            "Connection failed",
            "GoHighLevel answered 401 Unauthorized — the token was revoked or has expired. Reconnect with a new token.",
          );
        } else if (missingScopes > 0) {
          notify.warning(
            "Connected, with missing scopes",
            `GoHighLevel answered in ${number(latency)} ms, but the token lacks ${plural(missingScopes, "scope")}. Add them and rotate the token.`,
          );
        } else if (ghl.webhooks !== "healthy") {
          notify.warning(
            "Reachable, but webhooks are down",
            `GoHighLevel answered in ${number(latency)} ms. Re-register webhooks to get its changes the moment they happen.`,
          );
        } else {
          notify.success(
            "Connection is healthy",
            `GoHighLevel answered in ${number(latency)} ms · token valid · ${GHL_SCOPES.length} of ${GHL_SCOPES.length} scopes granted.`,
          );
        }
      },
      650 + Math.min(latency, 1200),
    );
  };

  const reRegister = (): void => {
    setRegistering(true);
    schedule(() => {
      setRegistering(false);
      // Failing webhooks are what made the connection degraded; with them back it is healthy again.
      updateGhl(company.id, { webhooks: "healthy", ...(degraded ? { status: "connected" as const } : {}) });
      notify.success(
        "Webhooks registered",
        "GoHighLevel now sends contact, opportunity and appointment changes the moment they happen.",
      );
    }, 1300);
  };

  const offlineSince = lastFailure?.at ?? ghl.lastSyncAt;
  const subline = live
    ? ghl.connectedAt
      ? `GoHighLevel sub-account · connected since ${fullDate(ghl.connectedAt)}`
      : "GoHighLevel sub-account"
    : offlineSince
      ? `GoHighLevel sub-account · offline since ${shortDate(offlineSince)}`
      : "GoHighLevel sub-account · offline";

  const reRegisterButton = (
    <Button disabled={registering} onClick={reRegister} size={degraded ? "sm" : "xs"} variant={degraded ? "default" : "outline"}>
      {registering ? <Spinner aria-hidden="true" role="presentation" /> : <RefreshCwIcon aria-hidden="true" />}
      {registering ? "Registering…" : "Re-register webhooks"}
    </Button>
  );

  return (
    <Card className="@container/conn min-w-0" data-testid="ghl-connection-card">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 pt-4 sm:px-5 sm:pt-5">
        <ConnectionTile status={ghl.status} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h4 className="min-w-0 truncate font-semibold text-base leading-6">{ghl.locationName}</h4>
            <GhlStatusBadge status={ghl.status} />
          </div>
          <p className="text-[13px] text-muted-foreground leading-5">{subline}</p>
        </div>
        <div className="flex w-full gap-2 *:flex-1 @xl/conn:w-auto @xl/conn:*:flex-none">
          <Button disabled={testing} onClick={testConnection} variant="outline">
            {testing ? <Spinner aria-hidden="true" role="presentation" /> : <TimerIcon aria-hidden="true" />}
            {testing ? "Testing…" : "Test connection"}
          </Button>
          {live ? (
            <Button
              disabled={syncing || paused}
              onClick={() => actions.syncNow()}
              variant={degraded ? "outline" : "default"}
            >
              <RefreshCwIcon aria-hidden="true" className={cn(syncing && "motion-safe:animate-spin")} />
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
          ) : (
            // While suspended the explainer below says why: reconnecting would not resume sync.
            <Button disabled={paused} onClick={onReconnect}>
              <PlugIcon aria-hidden="true" />
              Reconnect
            </Button>
          )}
        </div>
      </div>

      {(paused || degraded || !live) && (
        <div className="px-4 pt-4 sm:px-5">
          {paused ? (
            <Explainer
              actions={
                queued > 0 ? (
                  <Button onClick={() => onShowLog("queued")} size="sm" variant="outline">
                    View the queue
                  </Button>
                ) : undefined
              }
              points={[
                { label: queued > 0 ? `${plural(queued, "change")} queued` : "Nothing queued yet", state: "waiting" },
                { label: "Automations paused", state: "off" },
                { label: "Nothing is lost — every change is saved here", state: "ok" },
              ]}
              title="Sync is paused while this workspace is suspended"
              tone="warning"
            >
              {!live && lastFailure
                ? `GoHighLevel also stopped accepting this workspace’s token on ${shortDate(lastFailure.at)}. `
                : ""}
              Changes made in Fieldstone still save and wait in a queue.{" "}
              {live
                ? "They go out once the account is reactivated."
                : "Once the account is reactivated, reconnect with a new token to send them."}
            </Explainer>
          ) : degraded ? (
            <Explainer
              actions={
                <>
                  {ghl.webhooks !== "healthy" && reRegisterButton}
                  {status.failed > 0 && (
                    <Button onClick={() => onShowLog("failed")} size="sm" variant="outline">
                      Review {status.failed} failed
                    </Button>
                  )}
                </>
              }
              points={[
                { label: "Changes made here still push", state: "ok" },
                { label: "Scheduled pull every 15 minutes", state: "ok" },
                {
                  label: "Instant updates from GoHighLevel",
                  state: ghl.webhooks === "healthy" ? "ok" : "off",
                },
              ]}
              title="Sync is running with errors"
              tone="warning"
            >
              {degradedReason(ghl.errors24h, ghl.webhooks !== "healthy", ghl.avgLatencyMs)}
            </Explainer>
          ) : (
            <Explainer
              // "Reconnect" — the one primary action — sits in the card's header, right above.
              actions={
                queued > 0 ? (
                  <Button onClick={() => onShowLog("queued")} size="sm" variant="outline">
                    View the queue
                  </Button>
                ) : undefined
              }
              points={[
                { label: queued > 0 ? `${plural(queued, "change")} queued` : "Nothing queued yet", state: "waiting" },
                { label: "Nothing is lost — every change is saved here", state: "ok" },
              ]}
              title="The connection is down"
              tone="error"
            >
              {lastFailure
                ? `GoHighLevel stopped accepting this workspace’s token on ${shortDate(lastFailure.at)} — it was revoked or has expired. `
                : "Sync with GoHighLevel is switched off. "}
              Changes made in Fieldstone still save and wait in a queue; reconnect with a new token to send them.
            </Explainer>
          )}
        </div>
      )}

      <div className="px-4 py-5 sm:px-5">
        <FactGrid>
          <Fact action={<CopyButton label="Copy location ID" value={ghl.locationId} />} label="Location ID" wide>
            <span className="truncate font-mono text-[13px]" title={ghl.locationId}>
              {ghl.locationId}
            </span>
          </Fact>
          <Fact
            action={
              live ? (
                <Button onClick={onRotate} size="xs" variant="outline">
                  <KeyRoundIcon aria-hidden="true" />
                  Rotate token
                </Button>
              ) : (
                <ToneBadge size="sm" tone="error">
                  Rejected
                </ToneBadge>
              )
            }
            label="Private Integration Token"
            wide
          >
            <span className="truncate font-mono text-[13px]">{maskedToken(ghl.tokenLast4)}</span>
          </Fact>
          <Fact label="Last sync">
            {syncing ? (
              <span className="flex items-center gap-1.5">
                <Spinner aria-hidden="true" className="size-3.5 text-muted-foreground" role="presentation" />
                Syncing now…
              </span>
            ) : status.lastSyncAt ? (
              <time className="nums" dateTime={status.lastSyncAt} title={dateTime(status.lastSyncAt)}>
                {relativeTime(status.lastSyncAt)}
              </time>
            ) : (
              "Never"
            )}
          </Fact>
          <Fact label="Average latency">
            {live && ghl.avgLatencyMs > 0 ? (
              <>
                <span className="nums">{number(ghl.avgLatencyMs)} ms</span>
                {ghl.avgLatencyMs > SLOW_MS && <span className="text-warning-foreground text-xs">slower than usual</span>}
              </>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Fact>
          <Fact
            action={live && !degraded && ghl.webhooks !== "healthy" ? reRegisterButton : undefined}
            label="Webhooks"
          >
            <WebhookStatus webhooks={ghl.webhooks} />
          </Fact>
          <Fact label={live ? "Errors · last 24 hours" : "Queued changes"}>
            {live ? (
              ghl.errors24h > 0 ? (
                <span className="nums text-warning-foreground">{plural(ghl.errors24h, "failed request")}</span>
              ) : (
                <span className="text-muted-foreground">None</span>
              )
            ) : (
              <span className="nums">{number(queued)}</span>
            )}
          </Fact>
        </FactGrid>
      </div>

      <div className="flex flex-col gap-3 border-t px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-semibold text-sm">Permissions</p>
          <p className={cn("nums text-xs", missingScopes > 0 ? "text-warning-foreground" : "text-muted-foreground")}>
            {GHL_SCOPES.length - missingScopes} of {GHL_SCOPES.length} scopes granted
          </p>
        </div>
        <ScopeChecklist checks={scopeChecks} />
        {missingScopes > 0 && live && (
          <p className="text-pretty text-muted-foreground text-xs">
            Add the missing scopes to the token in GoHighLevel, then rotate it here — nothing else changes.
          </p>
        )}
      </div>

      {breakdown && (
        <div className="flex flex-col items-start gap-2 border-t px-4 py-3 sm:px-5 @lg/conn:flex-row @lg/conn:items-center @lg/conn:justify-between">
          <div className="flex items-start gap-2 text-pretty text-[13px] text-muted-foreground">
            <CircleAlertIcon
              aria-hidden="true"
              className={cn(
                "mt-0.5 size-4 shrink-0",
                status.issues > 0 ? "text-warning-foreground" : "text-muted-foreground",
              )}
            />
            <div className="flex flex-col gap-0.5">
              <p>{breakdown}</p>
              {queued > 0 && (
                <p className="text-xs">
                  {plural(queued, "change")} saved while {paused ? "sync was paused" : "GoHighLevel was disconnected"}{" "}
                  {queued === 1 ? "is" : "are"} waiting to go out.
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {/* The whole queue in one go (one toast); other failures are worth a look one by one. Not while
                suspended: the queue waits for the account to be reactivated. */}
            {queued > 0 && !paused && (
              <Button data-testid="ghl-send-queue" onClick={() => actions.retryQueued()} size="sm" variant="outline">
                <RefreshCwIcon aria-hidden="true" />
                Send {plural(queued, "queued change")}
              </Button>
            )}
            {status.failed > queued && !degraded && (
              <Button onClick={() => onShowLog("failed")} size="sm" variant="outline">
                Review in the log
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-b-[calc(var(--radius-2xl)-1px)] border-t bg-muted/72 px-4 py-2 sm:px-5">
        {live ? (
          <SyncedHint at={status.lastSyncAt} />
        ) : (
          <span className="text-muted-foreground text-xs">
            {offlineSince ? `Last synced ${relativeTime(offlineSince)}` : "Never synced"}
          </span>
        )}
        {live && (
          <Button
            className="-me-2 text-destructive-foreground hover:text-destructive-foreground"
            onClick={onDisconnect}
            size="sm"
            variant="ghost"
          >
            <UnplugIcon aria-hidden="true" />
            Disconnect
          </Button>
        )}
      </div>
    </Card>
  );
}

function degradedReason(errors24h: number, webhooksDown: boolean, latencyMs: number): string {
  const parts: string[] = [];
  if (errors24h > 0) parts.push(`${plural(errors24h, "request")} failed in the last 24 hours`);
  if (webhooksDown) parts.push("GoHighLevel’s webhooks are failing");
  if (latencyMs > SLOW_MS) parts.push(`answers take ${number(latencyMs)} ms on average`);
  const lead = parts.length > 0 ? `${capitalize(joinList(parts))}.` : "GoHighLevel is answering slowly.";
  return webhooksDown
    ? `${lead} Changes made in GoHighLevel reach Fieldstone only with the scheduled pull, so expect up to a 15-minute delay.`
    : `${lead} Failed changes retry from the sync log.`;
}

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* ── never connected ───────────────────────────────────────────────────── */

const NEEDS = [
  { title: "The Location ID", detail: "From the sub-account’s business profile" },
  { title: "A Private Integration Token", detail: "Created under Settings › Private integrations" },
  { title: "About two minutes", detail: "Test, map, and the first sync runs" },
];

function PendingConnection({ onConnect }: { onConnect: () => void }): ReactElement {
  const company = useCurrentCompany();
  const syncEvents = useWorkspaceSlice("syncEvents");
  const queued = useMemo(() => syncEvents.filter(isQueued).length, [syncEvents]);

  return (
    <Card className="@container/conn min-w-0 overflow-hidden" data-testid="ghl-connection-card">
      <div className="flex flex-col items-center px-6 pt-10 pb-8 text-center sm:pt-12">
        <ConnectionTile className="size-12 [&_svg]:size-6" status="pending" />
        <h4 className="mt-5 font-semibold text-base tracking-tight">Connect GoHighLevel</h4>
        <p className="mt-1.5 max-w-md text-pretty text-muted-foreground text-sm">
          Link {company.name} to its own GoHighLevel sub-account. Customers, leads, appointments and conversations
          then stay in step both ways — change something on either side and the other follows.
        </p>
        {queued > 0 && (
          <p className="nums mt-3 text-muted-foreground text-xs">
            {plural(queued, "change")} saved here {queued === 1 ? "is" : "are"} waiting to sync
          </p>
        )}
        <Button className="mt-5" data-testid="ghl-connect" onClick={onConnect}>
          <PlugIcon aria-hidden="true" />
          Connect GoHighLevel
        </Button>
      </div>
      <div className="border-t bg-muted/72 px-4 py-4 sm:px-5">
        <p className="mb-3 font-medium text-muted-foreground text-xs">What you’ll need</p>
        <ol className="grid gap-3 @xl/conn:grid-cols-3">
          {NEEDS.map((need, index) => (
            <li className="flex items-start gap-3" key={need.title}>
              <span className="nums flex size-6 shrink-0 items-center justify-center rounded-full border bg-background font-medium text-xs">
                {index + 1}
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-sm leading-6">{need.title}</span>
                <span className="block text-muted-foreground text-xs">{need.detail}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

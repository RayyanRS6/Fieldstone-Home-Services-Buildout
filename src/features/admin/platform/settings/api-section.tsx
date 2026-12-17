import { CopyIcon, RefreshCwIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ToneDot } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import type { Tone } from "@/data/labels";
import { notify } from "@/lib/notify";
import { SettingsCard } from "./settings-card";

const KEY_ALPHABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A made-up platform key — this prototype talks to no API. */
function newKey(): string {
  let body = "";
  for (let i = 0; i < 32; i++) body += KEY_ALPHABET[Math.floor(Math.random() * KEY_ALPHABET.length)];
  return `fs_live_${body}`;
}

interface Endpoint {
  url: string;
  events: string;
  tone: Tone;
  status: string;
}

const ENDPOINTS: Endpoint[] = [
  {
    url: "https://ops.fieldstone.app/hooks/companies",
    events: "Company created, plan changed, suspended",
    tone: "success",
    status: "Delivered 2h ago",
  },
  {
    url: "https://ops.fieldstone.app/hooks/billing",
    events: "Invoice paid, payment failed",
    tone: "success",
    status: "Delivered 4d ago",
  },
  {
    url: "https://status.fieldstone.app/hooks/ghl-health",
    events: "GoHighLevel connection degraded or lost",
    tone: "error",
    status: "3 failed deliveries · retrying",
  },
];

/** The platform's own API key and the webhooks it sends to our internal tools. */
export function ApiSection(): ReactElement {
  const [key, setKey] = useState(() => newKey());
  const [confirming, setConfirming] = useState(false);
  const masked = `fs_live_${"•".repeat(16)}${key.slice(-4)}`;

  const copy = (): void => {
    if (!navigator.clipboard) {
      notify.error("Couldn’t copy the key", "Your browser blocked clipboard access.");
      return;
    }
    navigator.clipboard.writeText(key).then(
      () => notify.success("API key copied"),
      () => notify.error("Couldn’t copy the key", "Your browser blocked clipboard access."),
    );
  };

  return (
    <>
      <SettingsCard
        description="For internal tools that read companies, plans and usage"
        testId="settings-api"
        title="API & webhooks"
      >
        <div className="flex flex-col gap-2">
          <span className="font-medium text-sm">Platform API key</span>
          <div className="flex flex-wrap items-center gap-2">
            <code
              className="min-w-0 flex-1 truncate rounded-lg border bg-muted/48 px-3 py-1.5 font-mono text-[13px]"
              data-testid="api-key"
            >
              {masked}
            </code>
            <Tooltip>
              <TooltipTrigger render={<Button aria-label="Copy API key" onClick={copy} size="icon" variant="outline" />}>
                <CopyIcon aria-hidden="true" />
              </TooltipTrigger>
              <TooltipPopup>Copy key</TooltipPopup>
            </Tooltip>
            <Button onClick={() => setConfirming(true)} variant="outline">
              <RefreshCwIcon aria-hidden="true" />
              Regenerate
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">Shown in full only when copied. Keep it out of code and chat.</p>
        </div>

        <div className="flex flex-col gap-2">
          <span className="font-medium text-sm">Webhook endpoints</span>
          <ul className="divide-y rounded-xl border">
            {ENDPOINTS.map((endpoint) => (
              <li className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-4" key={endpoint.url}>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-[13px]">{endpoint.url}</div>
                  <div className="truncate text-muted-foreground text-xs">{endpoint.events}</div>
                </div>
                <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground text-xs">
                  <ToneDot className="size-1.5" tone={endpoint.tone} />
                  {endpoint.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </SettingsCard>
      <ConfirmDialog
        confirmLabel="Regenerate key"
        description="The current key stops working immediately. Anything that uses it must be updated with the new one."
        destructive
        onConfirm={() => {
          setKey(newKey());
          notify.success("New API key created", "The old key no longer works.");
        }}
        onOpenChange={setConfirming}
        open={confirming}
        title="Regenerate the platform API key?"
      />
    </>
  );
}

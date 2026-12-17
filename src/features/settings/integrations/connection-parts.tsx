/** Building blocks of the connection card: facts, the scope checklist and the state explainers. */
import {
  ArrowLeftRightIcon,
  CheckIcon,
  CircleCheckIcon,
  ClockIcon,
  CopyIcon,
  OctagonAlertIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { type ReactElement, type ReactNode, useState } from "react";
import { ToneDot } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import type { Tone } from "@/data/labels";
import { cn } from "@/lib/utils";
import type { GhlConnection } from "@/types";
import { useTimers } from "./hooks";
import type { ScopeAreaCheck } from "./selectors";

/** The house tint recipe (8% light / 16% dark), as the status badges use it. */
const TONE_TILE: Record<Exclude<Tone, "brand" | "info">, string> = {
  success: "bg-success/8 text-success-foreground dark:bg-success/16",
  warning: "bg-warning/8 text-warning-foreground dark:bg-warning/16",
  error: "bg-destructive/8 text-destructive-foreground dark:bg-destructive/16",
  neutral: "bg-muted text-muted-foreground",
};

const STATUS_TONE: Record<GhlConnection["status"], keyof typeof TONE_TILE> = {
  connected: "success",
  degraded: "warning",
  disconnected: "error",
  pending: "neutral",
};

/** The two-way glyph in a tile tinted by the connection's state — our stand-in for a GoHighLevel logo. */
export function ConnectionTile({ status, className }: { status: GhlConnection["status"]; className?: string }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-200",
        TONE_TILE[STATUS_TONE[status]],
        className,
      )}
    >
      <ArrowLeftRightIcon className="size-5" />
    </span>
  );
}

/* ── facts ─────────────────────────────────────────────────────────────── */

/** Two columns on a phone (long values span both), three once the card is wide. */
export function FactGrid({ children }: { children: ReactNode }): ReactElement {
  return <dl className="grid grid-cols-2 gap-x-6 gap-y-4 @3xl/conn:grid-cols-3">{children}</dl>;
}

export interface FactProps {
  label: string;
  children: ReactNode;
  /** A small control after the value: copy, rotate, re-register. */
  action?: ReactNode;
  /** A long value (an id, the token): the whole row on a narrow card. */
  wide?: boolean;
  className?: string;
}

/** Label above value; the value line is as tall as a small button so rows with and without one line up. */
export function Fact({ label, children, action, wide = false, className }: FactProps): ReactElement {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wide && "col-span-2 @lg/conn:col-span-1", className)}>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="flex min-h-7 min-w-0 items-center gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-1.5">{children}</span>
        {action}
      </dd>
    </div>
  );
}

/** Copies a value and confirms in place — the icon turns into a tick for a moment. */
export function CopyButton({ value, label }: { value: string; label: string }): ReactElement {
  const [copied, setCopied] = useState(false);
  const schedule = useTimers();
  const copy = (): void => {
    void navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopied(true);
        schedule(() => setCopied(false), 1600);
      })
      .catch(() => undefined);
  };
  const text = copied ? "Copied" : label;
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button aria-label={label} className="-my-1" onClick={copy} size="icon-xs" variant="ghost" />}
      >
        {copied ? <CheckIcon className="text-success-foreground" /> : <CopyIcon />}
      </TooltipTrigger>
      <TooltipPopup>{text}</TooltipPopup>
    </Tooltip>
  );
}

const WEBHOOK_META: Record<GhlConnection["webhooks"], { label: string; tone: Tone }> = {
  healthy: { label: "Healthy", tone: "success" },
  failing: { label: "Failing", tone: "error" },
  not_configured: { label: "Not configured", tone: "neutral" },
};

export function WebhookStatus({ webhooks }: { webhooks: GhlConnection["webhooks"] }): ReactElement {
  const meta = WEBHOOK_META[webhooks];
  return (
    <>
      <ToneDot tone={meta.tone} />
      <span>{meta.label}</span>
    </>
  );
}

/* ── scopes ────────────────────────────────────────────────────────────── */

export function ScopeChecklist({ checks }: { checks: ScopeAreaCheck[] }): ReactElement {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-3 @xl/conn:grid-cols-3 @3xl/conn:grid-cols-5">
      {checks.map((check) => {
        const ok = check.missing.length === 0;
        return (
          <li className="flex min-w-0 items-start gap-2" key={check.area.id}>
            {ok ? (
              <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-foreground" />
            ) : (
              <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
            )}
            <div className="min-w-0">
              <p className="font-medium text-sm leading-5">
                {check.area.label}
                <span className="sr-only">{ok ? " — granted" : " — missing scopes"}</span>
              </p>
              {ok ? (
                <p className="text-muted-foreground text-xs leading-4">{check.access}</p>
              ) : (
                <p className="text-warning-foreground text-xs leading-4">
                  Missing <span className="break-all font-mono">{check.missing.join(", ")}</span>
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ── explainers ────────────────────────────────────────────────────────── */

/** ok: still works · off: not working right now · waiting: held until the connection is back. */
export type ExplainerPointState = "ok" | "off" | "waiting";

const POINT_ICON: Record<ExplainerPointState, { Icon: typeof CheckIcon; className: string; label: string }> = {
  ok: { Icon: CheckIcon, className: "text-success-foreground", label: "Working" },
  off: { Icon: XIcon, className: "opacity-72", label: "Not working" },
  waiting: { Icon: ClockIcon, className: "opacity-72", label: "Waiting" },
};

export interface ExplainerProps {
  tone: "warning" | "error";
  title: string;
  children: ReactNode;
  /** Short facts under the text: what still works, what doesn't, what is waiting. */
  points?: { label: string; state: ExplainerPointState }[];
  actions?: ReactNode;
}

/** A tinted note inside the connection card for the states that need a person. */
export function Explainer({ tone, title, children, points, actions }: ExplainerProps): ReactElement {
  const Icon = tone === "error" ? OctagonAlertIcon : TriangleAlertIcon;
  return (
    <div
      className={cn("flex gap-3 rounded-xl px-3.5 py-3 sm:px-4 sm:py-3.5", TONE_TILE[tone])}
      role={tone === "error" ? "alert" : "status"}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <p className="font-semibold text-sm leading-5">{title}</p>
          <div className="text-pretty text-[13px] text-foreground/80 leading-5">{children}</div>
        </div>
        {points && points.length > 0 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-foreground/80">
            {points.map((point) => {
              const { Icon, className, label } = POINT_ICON[point.state];
              return (
                <li className="flex items-center gap-1.5" key={point.label}>
                  <Icon aria-hidden="true" className={cn("size-3.5 shrink-0", className)} />
                  <span className="sr-only">{label}: </span>
                  {point.label}
                </li>
              );
            })}
          </ul>
        )}
        {actions && <div className="mt-1 flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

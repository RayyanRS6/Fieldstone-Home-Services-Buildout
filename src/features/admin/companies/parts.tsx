import type { ReactElement } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { Badge } from "@/components/ui/badge";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { PLAN_BY_ID } from "@/data/plans";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Company, PlanId } from "@/types";
import { healthMeta } from "./metrics";

const TONE_FILL = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-destructive",
  neutral: "bg-muted-foreground/48",
} as const;

/** A slim 0–100 bar with the score beside it, toned by health. */
export function HealthBar({ health, className }: { health: number; className?: string }): ReactElement {
  const meta = healthMeta(health);
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Meter
        aria-label={`Account health ${health} of 100 — ${meta.label.toLowerCase()}`}
        className="w-14 shrink-0"
        max={100}
        min={0}
        value={health}
      >
        <MeterTrack className="h-1.5 rounded-full bg-muted">
          <MeterIndicator className={cn("rounded-full", TONE_FILL[meta.tone])} />
        </MeterTrack>
      </Meter>
      <span className="nums w-6 text-end text-muted-foreground text-xs tabular-nums">{health}</span>
    </span>
  );
}

/** Seats used of the plan's allowance, with a slim meter that warns as it fills. */
export function SeatMeter({
  used,
  limit,
  className,
  showLabel = true,
}: {
  used: number;
  limit: number;
  className?: string;
  showLabel?: boolean;
}): ReactElement {
  const ratio = limit > 0 ? used / limit : 0;
  const tone = ratio > 1 ? "error" : ratio >= 0.9 ? "warning" : "neutral";
  return (
    <span className={cn("inline-flex min-w-0 flex-col gap-1", className)}>
      {showLabel && (
        <span className="nums text-sm tabular-nums">
          {number(used)}
          <span className="text-muted-foreground"> / {number(limit)}</span>
        </span>
      )}
      <Meter aria-label={`${used} of ${limit} seats used`} className="w-16" max={Math.max(limit, used, 1)} min={0} value={used}>
        <MeterTrack className="h-1 rounded-full bg-muted">
          <MeterIndicator className={cn("rounded-full", tone === "neutral" ? "bg-foreground/56" : TONE_FILL[tone])} />
        </MeterTrack>
      </Meter>
    </span>
  );
}

/** The plan as a quiet outline chip. */
export function PlanChip({ plan, className }: { plan: PlanId; className?: string }): ReactElement {
  return (
    <Badge className={cn("align-middle", className)} variant="outline">
      {PLAN_BY_ID[plan].name}
    </Badge>
  );
}

/** Avatar, name and where the company is — the first cell of every company row. */
export function CompanyCell({
  company,
  secondary,
  size = "md",
}: {
  company: Company;
  secondary?: string;
  size?: "md" | "lg";
}): ReactElement {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <CompanyAvatar company={company} size={size} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-sm leading-5">{company.name}</span>
        <span className="truncate text-muted-foreground text-xs leading-4">
          {secondary ?? `${company.city}, ${company.state}`}
        </span>
      </span>
    </span>
  );
}

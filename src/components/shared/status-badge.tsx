import { LoaderCircleIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  APPOINTMENT_STATUS,
  COMPANY_STATUS,
  ESTIMATE_STATUS,
  EXPENSE_STATUS,
  GHL_STATUS,
  JOB_STATUS,
  MEMBER_STATUS,
  PRIORITY,
  type StatusMeta,
  SYNC_STATUS,
  type Tone,
  TONE_COLOR,
} from "@/data/labels";
import { STAGE_BY_ID } from "@/data/pipeline";
import { cn } from "@/lib/utils";
import type {
  AppointmentStatus,
  CompanyStatus,
  EstimateStatus,
  Expense,
  GhlStatus,
  JobStatus,
  LeadStageId,
  MemberStatus,
  Priority,
  SyncStatus,
} from "@/types";

export type StatusBadgeSize = "sm" | "default" | "lg";

const TONE_VARIANT: Record<Tone, NonNullable<BadgeProps["variant"]>> = {
  neutral: "secondary",
  info: "info",
  success: "success",
  warning: "warning",
  error: "error",
  brand: "secondary",
};

/**
 * A badge is an inline-flex box, and its baseline moves with its first child
 * (text, dot or icon). Middle alignment puts every badge on the same line as
 * the text and avatars around it, whatever it starts with.
 */
const INLINE_ALIGN = "align-middle";

export interface ToneDotProps {
  tone: Tone;
  /** Size and placement, e.g. "size-1.5" (default is 8px). */
  className?: string;
}

/**
 * A small solid dot in the tone's colour, for presence markers, legends and
 * dense rows. Decorative: pair it with a label (or `sr-only` text).
 *
 * @example
 * <ToneDot tone={MEMBER_STATUS[member.status].tone} />
 * <ToneDot tone="success" className="size-1.5" />
 */
export function ToneDot({ tone, className }: ToneDotProps): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2 shrink-0 rounded-full", INLINE_ALIGN, className)}
      style={{ backgroundColor: TONE_COLOR[tone] }}
      data-slot="tone-dot"
    />
  );
}

export interface ToneBadgeProps {
  tone: Tone;
  children: ReactNode;
  /** Leading dot in the tone's solid colour — use it for live states (presence, connections, sync). */
  dot?: boolean;
  size?: StatusBadgeSize;
  className?: string;
}

/**
 * A badge coloured by semantic tone. Prefer the status-specific badges below;
 * reach for this when you have a `StatusMeta` from `@/data/labels` or a one-off label.
 *
 * @example
 * <ToneBadge tone="success" dot>Live</ToneBadge>
 * <ToneBadge tone="brand">Most popular</ToneBadge>
 */
export function ToneBadge({ tone, children, dot = false, size, className }: ToneBadgeProps): ReactElement {
  return (
    <Badge
      className={cn(INLINE_ALIGN, "rounded-full", tone === "brand" && "bg-brand-soft text-brand-text", className)}
      size={size}
      variant={TONE_VARIANT[tone]}
    >
      {dot && <ToneDot className="size-1.5" tone={tone} />}
      {children}
    </Badge>
  );
}

/** Options shared by every status badge. */
export interface StatusBadgeOptions {
  size?: StatusBadgeSize;
  className?: string;
}

function MetaBadge({
  meta,
  dot,
  size,
  className,
}: StatusBadgeOptions & { meta: StatusMeta; dot?: boolean }): ReactElement {
  return (
    <ToneBadge className={className} dot={dot} size={size} tone={meta.tone}>
      {meta.label}
    </ToneBadge>
  );
}

/**
 * @example
 * <JobStatusBadge status={job.status} />
 */
export function JobStatusBadge({ status, ...options }: StatusBadgeOptions & { status: JobStatus }): ReactElement {
  return <MetaBadge dot meta={JOB_STATUS[status]} {...options} />;
}

/**
 * @example
 * <AppointmentStatusBadge status={appointment.status} />
 */
export function AppointmentStatusBadge({
  status,
  ...options
}: StatusBadgeOptions & { status: AppointmentStatus }): ReactElement {
  return <MetaBadge meta={APPOINTMENT_STATUS[status]} {...options} />;
}

/**
 * @example
 * <EstimateStatusBadge status={estimate.status} />
 */
export function EstimateStatusBadge({
  status,
  ...options
}: StatusBadgeOptions & { status: EstimateStatus }): ReactElement {
  return <MetaBadge meta={ESTIMATE_STATUS[status]} {...options} />;
}

/**
 * Account status of a tenant in the admin console.
 *
 * @example
 * <CompanyStatusBadge status={company.status} />
 */
export function CompanyStatusBadge({
  status,
  ...options
}: StatusBadgeOptions & { status: CompanyStatus }): ReactElement {
  return <MetaBadge meta={COMPANY_STATUS[status]} {...options} />;
}

/**
 * Health of a company's GoHighLevel connection (dotted: it is a live state).
 *
 * @example
 * <GhlStatusBadge status={company.ghl.status} />
 */
export function GhlStatusBadge({ status, ...options }: StatusBadgeOptions & { status: GhlStatus }): ReactElement {
  return <MetaBadge dot meta={GHL_STATUS[status]} {...options} />;
}

/**
 * Outcome of one sync event. Shows a spinner while the push / pull is in flight.
 *
 * @example
 * <SyncStatusBadge status={event.status} />
 */
export function SyncStatusBadge({
  status,
  size,
  className,
}: StatusBadgeOptions & { status: SyncStatus }): ReactElement {
  const meta = SYNC_STATUS[status];
  const inFlight = status === "syncing";
  return (
    <ToneBadge className={className} dot={!inFlight} size={size} tone={meta.tone}>
      {inFlight && <LoaderCircleIcon aria-hidden="true" className="animate-spin" />}
      {meta.label}
    </ToneBadge>
  );
}

/**
 * A team member's field status (dotted: it is a live state).
 *
 * @example
 * <MemberStatusBadge status={member.status} />
 */
export function MemberStatusBadge({
  status,
  ...options
}: StatusBadgeOptions & { status: MemberStatus }): ReactElement {
  return <MetaBadge dot meta={MEMBER_STATUS[status]} {...options} />;
}

/**
 * @example
 * <PriorityBadge priority={lead.priority} />
 */
export function PriorityBadge({
  priority,
  ...options
}: StatusBadgeOptions & { priority: Priority }): ReactElement {
  return <MetaBadge meta={PRIORITY[priority]} {...options} />;
}

/**
 * @example
 * <ExpenseStatusBadge status={expense.status} />
 */
export function ExpenseStatusBadge({
  status,
  ...options
}: StatusBadgeOptions & { status: Expense["status"] }): ReactElement {
  return <MetaBadge meta={EXPENSE_STATUS[status]} {...options} />;
}

/**
 * A pipeline stage: the stage's own dot colour on a neutral outline chip.
 *
 * @example
 * <StageBadge stage={lead.stage} />
 */
export function StageBadge({ stage, size, className }: StatusBadgeOptions & { stage: LeadStageId }): ReactElement {
  const meta = STAGE_BY_ID[stage];
  return (
    <Badge className={cn(INLINE_ALIGN, "rounded-full", className)} size={size} variant="outline">
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", meta.dot)} />
      {meta.name}
    </Badge>
  );
}

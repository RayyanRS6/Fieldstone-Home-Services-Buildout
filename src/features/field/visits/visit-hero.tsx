import type { ReactElement } from "react";
import { MapPreview } from "@/components/shared/map-preview";
import { ModuleBadge } from "@/components/shared/module-badge";
import { AppointmentStatusBadge, ToneBadge } from "@/components/shared/status-badge";
import { APPOINTMENT_TYPE } from "@/data/labels";
import { HandOffTiles } from "@/features/field/jobs/hand-off-tiles";
import { APPOINTMENT_KIND_ICON } from "@/features/field/lib/appointment-kind";
import { LIVE_STATUSES } from "@/features/field/lib/appointments";
import { dayLabel, timeRange } from "@/lib/format";
import { useCurrentCompany, useEnabledModules, useFieldMember, useLookups } from "@/store";
import type { Appointment, Customer } from "@/types";
import { draftText, visitHint } from "./visit-model";

function LiveHint({ stop, now }: { stop: Appointment; now: number }): ReactElement | null {
  const hint = visitHint(stop, now);
  if (!hint) return null;
  if (hint.tone === "late") {
    return (
      <ToneBadge className="nums" tone="warning">
        {hint.label}
      </ToneBadge>
    );
  }
  const live = LIVE_STATUSES.has(stop.status);
  return (
    <span className="nums inline-flex min-w-0 items-center gap-1.5 font-semibold text-[13px] text-brand">
      <span aria-hidden="true" className="relative inline-flex size-2 shrink-0">
        {live && <span className="absolute inset-0 rounded-full bg-brand/40 motion-safe:animate-ping" />}
        <span className="relative inline-flex size-2 rounded-full bg-brand" />
      </span>
      <span className="truncate">{hint.label}</span>
    </span>
  );
}

/**
 * The top of a visit: when, its status and a live countdown, who it is for,
 * where it is, and one tap to navigate, call or text.
 */
export function VisitHero({
  stop,
  customer,
  now,
}: {
  stop: Appointment;
  customer: Customer | undefined;
  now: number;
}): ReactElement {
  const company = useCurrentCompany();
  const member = useFieldMember();
  const lookups = useLookups();
  // A one-trade company's every visit is that trade: the badge would say nothing.
  const showModule = useEnabledModules().length > 1;
  // "About this visit" names the trade with the lead or job the visit belongs to; otherwise it is said here.
  const tradeElsewhere = lookups.lead(stop.leadId) !== undefined || lookups.job(stop.jobId) !== undefined;
  const KindIcon = APPOINTMENT_KIND_ICON[stop.type];
  const { address } = stop;

  return (
    <section aria-label="Visit" className="flex animate-enter flex-col gap-4">
      <div className="flex flex-col gap-1 px-1">
        <div className="flex min-h-6 flex-wrap items-center gap-x-2.5 gap-y-1">
          <AppointmentStatusBadge status={stop.status} />
          <LiveHint now={now} stop={stop} />
          {showModule && !tradeElsewhere && <ModuleBadge className="ms-auto shrink-0" moduleId={stop.moduleId} />}
        </div>
        <p className="nums mt-1.5 font-medium text-[15px] leading-6">
          {dayLabel(stop.start)} · {timeRange(stop.start, stop.end)}
        </p>
        <h2 className="text-balance font-semibold text-[1.625rem] leading-8 tracking-tight">
          {customer?.name ?? "Customer"}
        </h2>
        <p className="mt-0.5 flex min-w-0 gap-1.5 text-[15px] text-muted-foreground leading-6">
          <KindIcon aria-hidden="true" className="mt-1 size-4 shrink-0" />
          <span className="text-pretty">
            {APPOINTMENT_TYPE[stop.type].label} · {stop.title.replaceAll(" — ", " — ")}
          </span>
        </p>
      </div>

      <MapPreview
        className="aspect-auto h-36"
        label={address.line1}
        sublabel={`${address.line2 ? `${address.line2} · ` : ""}${address.city}, ${address.state} ${address.zip}`}
      />

      <HandOffTiles
        address={address}
        phone={customer?.phone}
        smsBody={draftText(stop, customer?.name ?? "", member.name, company.name)}
      />
    </section>
  );
}

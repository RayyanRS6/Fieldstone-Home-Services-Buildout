/**
 * 2 · What syncs — Fieldstone on the left, GoHighLevel on the right, one row
 * per kind of record with its direction, a live count and a switch.
 */
import { ArrowLeftRightIcon, ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, PauseIcon, ShieldCheckIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { GhlChip } from "@/components/shared/ghl";
import { NumberTicker } from "@/components/shared/number-ticker";
import { SectionCard } from "@/components/shared/section-card";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BRAND } from "@/config/brand";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useWorkspaceSlice } from "@/store";
import { SYNC_MODE_LABEL, SYNC_OBJECTS, type SyncMode, type SyncObject, type SyncObjectId } from "./constants";
import { isLive } from "./selectors";

interface ObjectCount {
  value: number;
  unit: string;
}

const DEFAULT_MODES: Record<SyncObjectId, SyncMode> = Object.fromEntries(
  SYNC_OBJECTS.map((object) => [object.id, object.twoWay ? "two_way" : "push"]),
) as Record<SyncObjectId, SyncMode>;

export function WhatSyncsSection(): ReactElement {
  const company = useCurrentCompany();
  const conversations = useWorkspaceSlice("conversations");
  const jobs = useWorkspaceSlice("jobs");
  const automations = useWorkspaceSlice("automations");
  const estimates = useWorkspaceSlice("estimates");
  const { ghl } = company;
  // A preference for this demo session: which way each kind of record flows.
  const [modes, setModes] = useState(DEFAULT_MODES);
  // A suspended workspace pauses sync whatever the token's health: changes queue until it's reactivated.
  const suspended = company.status === "suspended";
  const live = isLive(ghl.status) && !suspended;
  const pending = ghl.status === "pending";

  const counts = useMemo((): Record<SyncObjectId, ObjectCount> => {
    const notes = jobs.reduce((sum, job) => sum + job.notes.length + job.photos.length, 0);
    const runs = automations.reduce((sum, automation) => sum + automation.runs30d, 0);
    return {
      contacts: { value: ghl.contactsSynced, unit: "synced" },
      opportunities: { value: ghl.opportunitiesSynced, unit: "synced" },
      appointments: { value: ghl.appointmentsSynced, unit: "synced" },
      conversations: { value: conversations.length, unit: conversations.length === 1 ? "thread" : "threads" },
      notes: { value: notes, unit: "on jobs" },
      workflows: { value: runs, unit: "runs · 30 days" },
      estimates: { value: estimates.length, unit: "in the workspace" },
    };
  }, [ghl.contactsSynced, ghl.opportunitiesSynced, ghl.appointmentsSynced, conversations, jobs, automations, estimates]);

  return (
    <SectionCard
      contentClassName="@container/syncs"
      flush
      footer={
        <p className="flex items-start gap-2 text-pretty">
          <ShieldCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-foreground" />
          <span>
            This workspace syncs only with its own GoHighLevel sub-account
            {ghl.locationName ? ` (“${ghl.locationName}”)` : ""} — no other company’s data is ever shared.
          </span>
        </p>
      }
    >
      <div className="flex items-center gap-x-3 px-4 pt-4 pb-3 sm:px-5 @xl/syncs:grid @xl/syncs:grid-cols-[minmax(0,1fr)_minmax(5.5rem,8.5rem)_minmax(0,0.8fr)_8.5rem] @xl/syncs:gap-x-4">
        <p className="flex items-center gap-2 font-medium text-sm">
          <BrandMark className="size-5" />
          {BRAND.name}
        </p>
        <span aria-hidden="true" className="@max-xl/syncs:hidden" />
        <p className="flex items-center gap-2 font-medium text-sm">
          <GhlChip>GoHighLevel</GhlChip>
        </p>
        <p className="text-muted-foreground text-xs @max-xl/syncs:hidden">Direction</p>
      </div>
      {!live && (
        <p className="border-t bg-muted/40 px-4 py-2.5 text-[13px] text-muted-foreground sm:px-5">
          {suspended
            ? "Paused while the workspace is suspended. Changes made here queue up and go out once it’s reactivated."
            : pending
              ? "Nothing moves until GoHighLevel is connected — these choices apply from the first sync."
              : "Paused while GoHighLevel is disconnected. Changes made here queue up and go out once it’s back."}
        </p>
      )}
      <ul className="divide-y border-t">
        {SYNC_OBJECTS.map((object) => (
          <SyncObjectRow
            count={counts[object.id]}
            key={object.id}
            mode={modes[object.id]}
            object={object}
            onModeChange={(mode) => setModes((current) => ({ ...current, [object.id]: mode }))}
            state={pending ? "pending" : live ? "live" : "offline"}
          />
        ))}
      </ul>
    </SectionCard>
  );
}

interface SyncObjectRowProps {
  object: SyncObject;
  mode: SyncMode;
  count: ObjectCount;
  state: "live" | "offline" | "pending";
  onModeChange: (mode: SyncMode) => void;
}

function SyncObjectRow({ object, mode, count, state, onModeChange }: SyncObjectRowProps): ReactElement {
  const paused = mode === "paused";
  const flowing = state === "live" && !paused;
  const options: SyncMode[] = object.twoWay ? ["two_way", "push", "paused"] : ["push", "paused"];
  const MobileIcon = paused ? PauseIcon : mode === "two_way" ? ArrowLeftRightIcon : ArrowRightIcon;
  const countLabel =
    state === "pending" ? (
      "Not synced yet"
    ) : (
      <>
        <NumberTicker className="nums font-medium text-foreground" format={number} value={count.value} /> {count.unit}
      </>
    );

  return (
    <li
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 sm:px-5 @xl/syncs:grid-cols-[minmax(0,1fr)_minmax(5.5rem,8.5rem)_minmax(0,0.8fr)_8.5rem] @xl/syncs:gap-y-1"
      data-testid={`sync-object-${object.id}`}
    >
      <div className={cn("min-w-0 transition-opacity duration-200", paused && "opacity-64")}>
        <p className="font-medium text-sm leading-5">{object.label}</p>
        <p className="text-pretty text-muted-foreground text-xs leading-4">{object.detail}</p>
      </div>

      {/* The diagram line: arrowheads show the direction, dashes mean nothing moves. */}
      <div aria-hidden="true" className="relative flex items-center @max-xl/syncs:hidden">
        <ChevronLeftIcon
          className={cn(
            "-me-2 size-4 shrink-0 text-muted-foreground transition-opacity duration-200",
            flowing && mode === "two_way" ? "opacity-100" : "opacity-0",
          )}
        />
        <span
          className={cn(
            "h-0 flex-1 border-t transition-colors duration-200",
            flowing ? "border-muted-foreground/48" : "border-dashed border-muted-foreground/32",
          )}
        />
        <ChevronRightIcon
          className={cn(
            "-ms-2 size-4 shrink-0 text-muted-foreground transition-opacity duration-200",
            flowing ? "opacity-100" : "opacity-0",
          )}
        />
        <span className="-translate-x-1/2 -translate-y-1/2 absolute top-1/2 left-1/2 whitespace-nowrap rounded-full border bg-card px-2 py-0.5 text-[11px] text-muted-foreground leading-4">
          {paused ? "Paused" : state === "offline" ? "Queued" : SYNC_MODE_LABEL[mode]}
        </span>
      </div>

      <div className="col-span-2 col-start-1 row-start-2 flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs @xl/syncs:col-span-1 @xl/syncs:col-start-auto @xl/syncs:row-start-auto @xl/syncs:flex-col @xl/syncs:items-start @xl/syncs:gap-0">
        <MobileIcon aria-hidden="true" className="size-3.5 shrink-0 @xl/syncs:hidden" />
        <span className="truncate text-foreground @max-xl/syncs:text-muted-foreground @xl/syncs:font-medium @xl/syncs:text-sm @xl/syncs:leading-5">
          {object.ghlLabel}
        </span>
        <span aria-hidden="true" className="@xl/syncs:hidden">
          ·
        </span>
        <span className="truncate leading-4">{countLabel}</span>
      </div>

      <div className="col-start-2 row-start-1 @xl/syncs:col-start-auto @xl/syncs:row-start-auto">
        <Select<SyncMode> onValueChange={(next) => next !== null && onModeChange(next)} value={mode}>
          <SelectTrigger aria-label={`${object.label}: sync direction`} className="w-34 min-w-0 @xl/syncs:w-full" size="sm">
            <SelectValue>{() => SYNC_MODE_LABEL[mode]}</SelectValue>
          </SelectTrigger>
          <SelectPopup>
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {SYNC_MODE_LABEL[option]}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>
    </li>
  );
}

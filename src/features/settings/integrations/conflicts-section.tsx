/**
 * 4 · Conflicts — "When both sides change the same thing": the resolution
 * policy, the clashes waiting for a person (side by side) and the ones
 * already settled.
 */
import {
  CalendarClockIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  ContactRoundIcon,
  FileTextIcon,
  type LucideIcon,
  MessageSquareIcon,
  NotebookPenIcon,
  SquareKanbanIcon,
  WorkflowIcon,
} from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { type ReactElement, useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { SYNC_ENTITY } from "@/data/labels";
import { dateTime, plural, relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { SyncEntity } from "@/types";
import { type ConflictEvent, newerSide, openConflicts, resolvedConflicts } from "./selectors";

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

type Policy = "recent" | "app" | "ghl" | "ask";

const POLICIES: { value: Policy; label: string; description: string }[] = [
  {
    value: "recent",
    label: "Most recent change wins",
    description:
      "Whichever side changed last is kept, except phone numbers, appointment times, opportunity values and pipeline stages, which wait for you.",
  },
  {
    value: "app",
    label: "Fieldstone wins",
    description: "The office’s version is pushed back to GoHighLevel every time.",
  },
  {
    value: "ghl",
    label: "GoHighLevel wins",
    description: "Edits made in GoHighLevel always overwrite Fieldstone.",
  },
  {
    value: "ask",
    label: "Always ask me",
    description: "Every clash waits here until someone picks a side.",
  },
];

/** The record a sync event is about, with the icons the app's navigation uses for it. */
const ENTITY_ICON: Record<SyncEntity, LucideIcon> = {
  contact: ContactRoundIcon,
  opportunity: SquareKanbanIcon,
  appointment: CalendarClockIcon,
  conversation: MessageSquareIcon,
  workflow: WorkflowIcon,
  note: NotebookPenIcon,
  estimate: FileTextIcon,
};

export function ConflictsSection(): ReactElement {
  const { ghl } = useCurrentCompany();
  const syncEvents = useWorkspaceSlice("syncEvents");
  const [policy, setPolicy] = useState<Policy>("recent");
  const open = useMemo(() => openConflicts(syncEvents), [syncEvents]);
  const resolved = useMemo(() => resolvedConflicts(syncEvents), [syncEvents]);
  const pending = ghl.status === "pending";

  return (
    <div className="@container/conflicts flex min-w-0 flex-col gap-4">
      <SectionCard
        description="How Fieldstone settles a field that changed in both places between two syncs."
        title="Resolution policy"
      >
        <RadioGroup
          aria-label="Conflict resolution policy"
          className="grid gap-2 @xl/conflicts:grid-cols-2"
          onValueChange={(value) => setPolicy(value as Policy)}
          value={policy}
        >
          {POLICIES.map((option) => (
            <label
              className="flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors duration-150 hover:bg-accent/60 has-[[data-checked]]:border-foreground/24 has-[[data-checked]]:bg-accent/48 has-focus-visible:ring-2 has-focus-visible:ring-ring"
              key={option.value}
            >
              <Radio className="mt-0.5" value={option.value} />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2 font-medium text-sm leading-5">
                  {option.label}
                  {option.value === "recent" && (
                    <Badge size="sm" variant="outline">
                      Recommended
                    </Badge>
                  )}
                </span>
                <span className="text-pretty text-muted-foreground text-xs leading-4">{option.description}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </SectionCard>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h4 className="flex items-center gap-2 font-semibold text-sm">
            Waiting for a decision
            {open.length > 0 && (
              <ToneBadge size="sm" tone="warning">
                {open.length}
              </ToneBadge>
            )}
          </h4>
          {open.length > 0 && (
            <p className="text-muted-foreground text-xs max-sm:hidden">Same field, changed on both sides</p>
          )}
        </div>

        <MotionConfig reducedMotion="user">
          {/* Relative: a resolved card pops out of the flow while the ones below slide up. */}
          <ul className="relative flex flex-col gap-3 empty:hidden" data-testid="ghl-conflicts">
            <AnimatePresence initial={false} mode="popLayout">
              {open.map((event) => (
                <motion.li
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.18, ease: EASE_OUT_QUINT } }}
                  initial={{ opacity: 0, scale: 0.98 }}
                  key={event.id}
                  layout
                  transition={{ duration: 0.24, ease: EASE_OUT_QUINT }}
                >
                  <ConflictCard event={event} policy={policy} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {open.length === 0 && (
            <motion.div animate={{ opacity: 1 }} initial={{ opacity: 0 }} transition={{ duration: 0.2, delay: 0.12 }}>
              <Card>
                <EmptyState
                  compact
                  description={
                    pending
                      ? "Conflicts can only happen once GoHighLevel is connected. The policy above applies from the first sync."
                      : "When the same field changes in Fieldstone and in GoHighLevel before the next sync, it waits here for you."
                  }
                  icon={CircleCheckIcon}
                  title="No conflicts"
                />
              </Card>
            </motion.div>
          )}
        </MotionConfig>
      </div>

      {resolved.length > 0 && <ResolvedList events={resolved} />}
    </div>
  );
}

/* ── one clash ─────────────────────────────────────────────────────────── */

function ConflictCard({ event, policy }: { event: ConflictEvent; policy: Policy }): ReactElement {
  const actions = useWorkspaceActions();
  const { conflict } = event;
  const newer = newerSide(conflict);
  const Icon = ENTITY_ICON[event.entity];
  // The side the policy would pick gets the primary button.
  const suggested: "app" | "ghl" | undefined =
    policy === "app" ? "app" : policy === "ghl" ? "ghl" : policy === "recent" && newer !== "same" ? newer : undefined;

  return (
    <Card className="min-w-0 gap-0 p-4 sm:p-5" data-testid="ghl-conflict">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning/8 text-warning-foreground dark:bg-warning/16"
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <p className="font-semibold text-sm leading-5">
              {conflict.field} changed on both sides
            </p>
            <p className="nums text-muted-foreground text-xs">
              {SYNC_ENTITY[event.entity]} · <time dateTime={event.at} title={dateTime(event.at)}>{relativeTime(event.at)}</time>
            </p>
          </div>
          <p className="mt-0.5 text-pretty text-[13px] text-muted-foreground leading-5">{event.summary}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-2 @lg/conflicts:grid-cols-2">
        <ConflictSide at={conflict.appUpdatedAt} label="In Fieldstone" newer={newer === "app"} value={conflict.appValue} />
        <ConflictSide at={conflict.ghlUpdatedAt} label="In GoHighLevel" newer={newer === "ghl"} value={conflict.ghlValue} />
      </div>

      <div className="mt-4 flex flex-col-reverse gap-2 @lg/conflicts:flex-row @lg/conflicts:justify-end">
        <Button
          data-testid="ghl-keep-ghl"
          onClick={() => actions.resolveConflict(event.id, "ghl")}
          size="sm"
          variant={suggested === "ghl" ? "default" : "outline"}
        >
          Keep GoHighLevel
        </Button>
        <Button
          data-testid="ghl-keep-app"
          onClick={() => actions.resolveConflict(event.id, "app")}
          size="sm"
          variant={suggested === "app" ? "default" : "outline"}
        >
          Keep Fieldstone
        </Button>
      </div>
    </Card>
  );
}

function ConflictSide({
  label,
  value,
  at,
  newer,
}: {
  label: string;
  value: string;
  at: string;
  newer: boolean;
}): ReactElement {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-xl px-3.5 py-3",
        newer ? "bg-info/8 ring-1 ring-info/24 ring-inset dark:bg-info/16" : "bg-muted/72",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">{label}</span>
        {newer && (
          <ToneBadge size="sm" tone="info">
            Newer
          </ToneBadge>
        )}
      </div>
      <p className="nums break-words font-semibold text-base leading-6">{value}</p>
      <p className="nums text-muted-foreground text-xs">
        Changed · <time dateTime={at}>{dateTime(at)}</time>
      </p>
    </div>
  );
}

/* ── settled ───────────────────────────────────────────────────────────── */

function ResolvedList({ events }: { events: ConflictEvent[] }): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible onOpenChange={setOpen} open={open}>
      <CollapsibleTrigger
        render={<Button className="-ms-2.5 text-muted-foreground hover:text-foreground" size="sm" variant="ghost" />}
      >
        <ChevronDownIcon
          aria-hidden="true"
          className={cn("transition-transform duration-200 ease-(--ease-out-quint)", open ? "rotate-0" : "-rotate-90")}
        />
        Recently resolved · {plural(events.length, "conflict")}
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <ul className="mt-2 flex flex-col divide-y rounded-2xl border bg-card" data-testid="ghl-resolved">
          {events.map((event) => {
            const kept = event.conflict.resolved === "app" ? "Fieldstone" : "GoHighLevel";
            const value = event.conflict.resolved === "app" ? event.conflict.appValue : event.conflict.ghlValue;
            const Icon = ENTITY_ICON[event.entity];
            return (
              <li className="flex items-center gap-3 px-4 py-2.5 sm:px-5" key={event.id}>
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm leading-5">
                    {event.conflict.field} · kept {kept}’s <span className="font-medium">{value}</span>
                  </p>
                  <p className="truncate text-muted-foreground text-xs leading-4">{event.summary}</p>
                </div>
                <span className="nums shrink-0 text-muted-foreground text-xs">{relativeTime(event.at)}</span>
              </li>
            );
          })}
        </ul>
      </CollapsiblePanel>
    </Collapsible>
  );
}

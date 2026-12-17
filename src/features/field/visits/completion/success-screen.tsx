import { CalendarDaysIcon, CheckIcon, ChevronRightIcon, HouseIcon, NavigationIcon, TriangleAlertIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { type CSSProperties, type ReactElement, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { FieldActionBar, FieldScreen } from "@/components/shell/field-screen";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { stopPath } from "@/features/field/lib/appointments";
import { useMyDay } from "@/features/field/lib/use-my-stops";
import { time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLookups, useWorkspaceSlice } from "@/store";

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;
/** When the first line ticks in, and the beat between lines (ms). */
const FIRST_TICK = 650;
const TICK = 420;

/** What submitting the visit did — captured at the moment it was submitted. */
export interface VisitReceipt {
  /** ISO time just before `completeVisit` ran: its sync events are at or after it. */
  submittedAt: string;
  customerName: string;
  /**
   * connected: the change synced and workflows fired · paused: the workspace is suspended, so it is queued until it's
   * reactivated · otherwise it is queued until GoHighLevel is (re)connected.
   */
  ghl: "connected" | "paused" | "pending" | "disconnected";
  /** GoHighLevel workflows that listen for a completed site visit (only when connected). */
  workflows: string[];
  /** "next action: Send estimate" — or "next step: …" when the visit has no lead. */
  officeLine: string;
}

type RowState = "done" | "pending" | "queued";

interface Row {
  id: string;
  label: string;
  state: RowState;
}

/** How many of `count` lines have ticked in — all of them at once under reduced motion. */
function useTickIn(count: number): number {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduceMotion) return;
    const timers = Array.from({ length: count }, (_, index) =>
      window.setTimeout(() => setShown((current) => Math.max(current, index + 1)), FIRST_TICK + index * TICK),
    );
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [count, reduceMotion]);
  return reduceMotion ? count : shown;
}

function BigCheck(): ReactElement {
  const reduceMotion = useReducedMotion();
  const draw = (delay: number, duration: number) =>
    reduceMotion ? {} : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { delay, duration, ease: EASE_OUT_QUINT } };
  return (
    <motion.span
      animate={{ opacity: 1, scale: 1 }}
      className="flex size-20 items-center justify-center rounded-full bg-success/8 text-success-foreground dark:bg-success/16"
      initial={reduceMotion ? false : { opacity: 0, scale: 0.88 }}
      transition={{ duration: 0.25, ease: EASE_OUT_QUINT }}
    >
      <svg aria-hidden="true" className="size-12" fill="none" viewBox="0 0 48 48">
        <motion.circle
          cx="24"
          cy="24"
          r="21"
          stroke="currentColor"
          strokeLinecap="round"
          strokeOpacity={0.32}
          strokeWidth={2.5}
          {...draw(0.05, 0.45)}
        />
        <motion.path
          d="M15 24.5 21.5 31 33.5 18"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={3.5}
          {...draw(0.3, 0.3)}
        />
      </svg>
    </motion.span>
  );
}

function RowIcon({ state, shown }: { state: RowState; shown: boolean }): ReactElement {
  if (shown && state === "queued") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-warning/8 text-warning-foreground dark:bg-warning/16">
        <TriangleAlertIcon aria-hidden="true" className="size-3.5" />
      </span>
    );
  }
  if (!shown || state === "pending") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Spinner className="size-3.5" />
      </span>
    );
  }
  return (
    <motion.span
      animate={{ scale: 1 }}
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/8 text-success-foreground dark:bg-success/16"
      initial={{ scale: 0.6 }}
      transition={{ duration: 0.2, ease: EASE_OUT_QUINT }}
    >
      <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />
    </motion.span>
  );
}

/**
 * The moment after "Submit visit": an animated check and, line by line, what
 * just happened — saved, synced to GoHighLevel (live from the sync log),
 * workflows started, the office told — then the way to the next stop.
 */
export function VisitSuccess({ receipt }: { receipt: VisitReceipt }): ReactElement {
  const now = useNow();
  const { next } = useMyDay(now);
  const lookups = useLookups();
  const syncEvents = useWorkspaceSlice("syncEvents");
  const nextCustomer = lookups.customer(next?.customerId);
  // The submit button this screen replaced had the focus: hand it to the heading.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // The visit's own push, as the sync log has it right now ("syncing" settles to "success" within a second).
  const push = syncEvents.find(
    (event) => event.entity === "appointment" && event.action === "Visit completed" && event.at >= receipt.submittedAt,
  );
  const syncState: RowState = receipt.ghl !== "connected" ? "queued" : push?.status === "syncing" ? "pending" : "done";
  const syncLabel =
    receipt.ghl === "paused"
      ? "Sync queued — paused while the workspace is suspended"
      : receipt.ghl === "pending"
        ? "Sync queued until the office connects GoHighLevel"
        : receipt.ghl === "disconnected"
          ? "Sync queued until the GoHighLevel connection is restored"
          : syncState === "pending"
            ? "Syncing to GoHighLevel…"
            : "Synced to GoHighLevel";

  const rows: Row[] = [
    { id: "saved", label: `Saved to ${receipt.customerName}'s record`, state: "done" },
    { id: "sync", label: syncLabel, state: syncState },
    ...receipt.workflows.map((name) => ({ id: `workflow-${name}`, label: `Workflow ‘${name}’ started`, state: "done" as const })),
    { id: "office", label: `Office notified · ${receipt.officeLine}`, state: "done" },
  ];
  const shown = useTickIn(rows.length);

  return (
    <FieldScreen
      className="min-h-full justify-center"
      footer={
        <FieldActionBar>
          {next ? (
            <>
              <Button render={<Link to={paths.field.root} />} variant="outline">
                <HouseIcon aria-hidden="true" />
                Back to today
              </Button>
              <Button render={<Link to={stopPath(next)} />}>
                <NavigationIcon aria-hidden="true" />
                Next stop
              </Button>
            </>
          ) : (
            <>
              <Button render={<Link to={paths.field.schedule} />} variant="outline">
                <CalendarDaysIcon aria-hidden="true" />
                Schedule
              </Button>
              <Button render={<Link to={paths.field.root} />}>
                <HouseIcon aria-hidden="true" />
                Back to today
              </Button>
            </>
          )}
        </FieldActionBar>
      }
    >
      <div className="flex flex-col items-center gap-4 pt-6 text-center">
        <BigCheck />
        <div className="flex flex-col gap-1">
          <h1 className="font-semibold text-2xl leading-8 tracking-tight outline-none" ref={headingRef} tabIndex={-1}>
            Visit completed
          </h1>
          <p className="nums text-[15px] text-muted-foreground leading-6">
            {receipt.customerName} · {time(receipt.submittedAt)}
          </p>
        </div>
      </div>

      <ul
        aria-label="What happened"
        className="flex animate-enter flex-col rounded-2xl border bg-card text-card-foreground shadow-xs/5"
        style={{ "--i": 3 } as CSSProperties}
      >
        {rows.map((row, index) => {
          const ticked = index < shown;
          return (
            <li className="flex min-h-13 items-start gap-3 border-t px-4 py-3 first:border-t-0" key={row.id}>
              <RowIcon shown={ticked} state={row.state} />
              <span
                className={cn(
                  "min-w-0 flex-1 text-pretty text-[15px] leading-6 transition-colors duration-200 ease-(--ease-out-quint)",
                  !ticked && "text-muted-foreground",
                )}
              >
                {row.label}
              </span>
            </li>
          );
        })}
      </ul>

      {next && (
        <Link
          className="flex animate-enter items-center gap-3 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5 outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.985] active:bg-accent/60"
          style={{ animationDelay: `${FIRST_TICK + rows.length * TICK}ms` }}
          to={stopPath(next)}
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="nums font-medium text-[13px] text-brand leading-5">Up next · {time(next.start)}</span>
            <span className="truncate font-medium text-base leading-6">{nextCustomer?.name ?? next.title}</span>
            <span className="truncate text-[13px] text-muted-foreground leading-5">{next.title}</span>
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground/64" />
        </Link>
      )}
    </FieldScreen>
  );
}

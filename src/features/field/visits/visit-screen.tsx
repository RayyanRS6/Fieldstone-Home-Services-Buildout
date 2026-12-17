import { motion, useReducedMotion } from "motion/react";
import { type ReactElement, useState } from "react";
import { useFieldActions } from "@/components/shell/field-screen";
import { useNow } from "@/components/shell/sync-clock";
import { isOpenStop } from "@/features/field/lib/appointments";
import { notify } from "@/lib/notify";
import { useCurrentCompany, useFieldMember, useLookups, useSyncStatus, useWorkspaceSlice } from "@/store";
import type { Appointment } from "@/types";
import { CompletionFlow } from "./completion/completion-flow";
import {
  buildOutcome,
  emptyDraft,
  leadNextAction,
  nextStepChoice,
  STORE_LEAD_ACTION,
  type StepId,
  type VisitDraft,
} from "./completion/flow-model";
import { type VisitReceipt, VisitSuccess } from "./completion/success-screen";
import { VisitDetails } from "./visit-details";

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

type Mode = "details" | "flow";

/**
 * One visit, three faces: the details screen, the "Complete visit" flow and,
 * right after submitting, the success screen. The completion draft lives
 * here, so it survives stepping back and closing the flow. Key it by the
 * appointment id so another visit starts clean.
 */
export function VisitScreen({ stop }: { stop: Appointment }): ReactElement {
  const lookups = useLookups();
  const actions = useFieldActions();
  const member = useFieldMember();
  const company = useCurrentCompany();
  // A suspended workspace pauses GoHighLevel whatever the token's health: nothing syncs, no workflow fires.
  const { paused } = useSyncStatus();
  const automations = useWorkspaceSlice("automations");
  const now = useNow(15_000);
  const reduceMotion = useReducedMotion();
  const customer = lookups.customer(stop.customerId);
  const customerName = customer?.name ?? "the customer";

  const [mode, setMode] = useState<Mode>("details");
  const [draft, setDraft] = useState<VisitDraft>(() => emptyDraft(stop));
  const [step, setStep] = useState<StepId>("checklist");
  const [started, setStarted] = useState(false);
  // Faces only animate once something switched them; the first one arrives with the route's own slide.
  const [switched, setSwitched] = useState(false);
  const [receipt, setReceipt] = useState<VisitReceipt | undefined>(undefined);

  const show = (next: Mode): void => {
    setMode(next);
    setSwitched(true);
    if (next === "flow") setStarted(true);
  };

  const submit = (): void => {
    const submittedAt = new Date().toISOString();
    const { status } = company.ghl;
    // The store only fires workflows while GoHighLevel is reachable and the workspace isn't suspended; otherwise it
    // queues the change.
    const connected = !paused && (status === "connected" || status === "degraded");
    const workflows = connected
      ? automations
          .filter(
            (automation) =>
              automation.enabled &&
              automation.trigger.type === "site_visit_completed" &&
              automation.trigger.stage === undefined &&
              automation.trigger.jobStatus === undefined,
          )
          .map((automation) => automation.ghlWorkflowName)
      : [];
    const choice = nextStepChoice(draft.nextStep);
    const lead = lookups.lead(stop.leadId);

    // The office's next action follows the technician's call; the checklist keeps the ticks as they are.
    actions.completeVisit(stop.id, buildOutcome(draft), {
      nextAction: choice ? leadNextAction(choice, new Date()) : undefined,
    });
    if (member.status === "en_route" || member.status === "on_job") actions.updateMember(member.id, { status: "available" });
    // The receipt below says what synced and which workflows started; the shared toast would repeat it.
    notify.dismissSync();

    setReceipt({
      submittedAt,
      customerName,
      ghl: paused ? "paused" : connected ? "connected" : status === "pending" ? "pending" : "disconnected",
      workflows,
      officeLine: lead
        ? `next action: ${choice?.leadAction ?? STORE_LEAD_ACTION}`
        : `next step: ${choice?.label ?? "see the visit summary"}`,
    });
    setSwitched(true);
  };

  const face = receipt ? "done" : mode === "flow" && isOpenStop(stop) ? "flow" : "details";

  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="h-full"
      initial={reduceMotion || !switched ? false : { opacity: 0, y: 12 }}
      key={face}
      transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
    >
      {face === "done" && receipt ? (
        <VisitSuccess receipt={receipt} />
      ) : face === "flow" ? (
        <CompletionFlow
          customerName={customerName}
          draft={draft}
          onClose={() => show("details")}
          onDraftChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
          onStepChange={setStep}
          onSubmit={submit}
          step={step}
          stop={stop}
        />
      ) : (
        <VisitDetails customer={customer} now={now} onComplete={() => show("flow")} resuming={started} stop={stop} />
      )}
    </motion.div>
  );
}

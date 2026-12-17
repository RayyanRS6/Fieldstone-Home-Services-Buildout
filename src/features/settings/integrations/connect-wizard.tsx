/**
 * Connect / reconnect GoHighLevel: sub-account → token → test → map → done.
 * On finish the company's connection is written to the platform store and the
 * first sync runs.
 */
import { CheckIcon } from "lucide-react";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { GHL_SCOPES } from "@/data/companies";
import { cn } from "@/lib/utils";
import { useCurrentCompany, usePlatformStore, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import { CALENDAR_CHOICES, CONNECTION_CHECKS, PIPELINE_CHOICES } from "./constants";
import { useCheckRun } from "./hooks";
import { isPlausibleLocationId, isPlausibleToken, tokenTail } from "./selectors";
import { DoneStep, MapStep, SubAccountStep, TestStep, TokenStep } from "./wizard-steps";

const STEPS = [
  { label: "Sub-account", description: "Which GoHighLevel sub-account belongs to this company" },
  { label: "Token", description: "A Private Integration Token from that sub-account" },
  { label: "Test", description: "Checking the token can reach everything Fieldstone syncs" },
  { label: "Map", description: "Where leads and appointments go in GoHighLevel" },
  { label: "Done", description: "Review and turn on the sync" },
] as const;

const LAST_STEP = STEPS.length - 1;

/** The company's own names first, then the usual ones — no duplicates. */
function choicesWith(current: string, defaults: string[]): string[] {
  return [...new Set([current, ...defaults].filter(Boolean))];
}

export interface ConnectWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ConnectWizard({ open, onOpenChange }: ConnectWizardProps): ReactElement {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup className="sm:max-w-xl">
        {/* Mounted only while open, so every visit starts from step one. */}
        <WizardBody onClose={() => onOpenChange(false)} />
      </DialogPopup>
    </Dialog>
  );
}

function WizardBody({ onClose }: { onClose: () => void }): ReactElement {
  const company = useCurrentCompany();
  const { ghl } = company;
  const customers = useWorkspaceSlice("customers");
  const leads = useWorkspaceSlice("leads");
  const appointments = useWorkspaceSlice("appointments");
  const actions = useWorkspaceActions();
  const updateGhl = usePlatformStore((s) => s.updateGhl);
  const reconnect = ghl.status !== "pending";

  const [step, setStep] = useState(0);
  const [locationId, setLocationId] = useState(ghl.locationId);
  const [token, setToken] = useState("");
  const [pipeline, setPipeline] = useState(ghl.pipelineName || PIPELINE_CHOICES[0]);
  const [calendar, setCalendar] = useState(ghl.calendarName || CALENDAR_CHOICES[0]);
  const [showErrors, setShowErrors] = useState(false);
  const run = useCheckRun(CONNECTION_CHECKS.length, ghl.avgLatencyMs);
  const { state: runState, start: startRun, reset: resetRun } = run;

  const pipelines = useMemo(() => choicesWith(ghl.pipelineName, PIPELINE_CHOICES), [ghl.pipelineName]);
  const calendars = useMemo(() => choicesWith(ghl.calendarName, CALENDAR_CHOICES), [ghl.calendarName]);
  const locationName = ghl.locationName || company.name;

  const locationError = isPlausibleLocationId(locationId)
    ? undefined
    : locationId.trim()
      ? "Location IDs are 10–40 letters and numbers, with no spaces."
      : "Paste the sub-account’s Location ID.";
  const tokenError = isPlausibleToken(token)
    ? undefined
    : token.trim()
      ? "That doesn’t look like a whole token — copy it again from GoHighLevel."
      : "Paste the Private Integration Token.";

  // The test runs as soon as its step opens.
  useEffect(() => {
    if (step === 2 && runState === "idle") startRun();
  }, [step, runState, startRun]);

  const blocked = (step === 0 && locationError) || (step === 1 && tokenError);

  const next = (): void => {
    if (blocked) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    setStep((current) => Math.min(current + 1, LAST_STEP));
  };

  const back = (): void => {
    setShowErrors(false);
    // Changing the sub-account or token means testing again.
    if (step <= 3) resetRun();
    setStep((current) => Math.max(current - 1, 0));
  };

  const finish = (): void => {
    const now = new Date().toISOString();
    updateGhl(company.id, {
      status: "connected",
      locationId: locationId.trim(),
      locationName,
      tokenLast4: tokenTail(token),
      scopes: [...GHL_SCOPES],
      connectedAt: now,
      lastSyncAt: now,
      webhooks: "healthy",
      errors24h: 0,
      avgLatencyMs: run.latencyMs ?? ghl.avgLatencyMs,
      pipelineName: pipeline,
      calendarName: calendar,
      // A first connection starts counting with what the first full sync brings across.
      ...(reconnect
        ? {}
        : {
            contactsSynced: customers.length,
            opportunitiesSynced: leads.length,
            appointmentsSynced: appointments.length,
          }),
    });
    actions.syncNow();
    onClose();
  };

  const current = STEPS[step];

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (step === LAST_STEP) finish();
        else if (step !== 2 || runState === "passed") next();
      }}
    >
      <DialogHeader className="gap-4">
        <div className="flex flex-col gap-1.5">
          <DialogTitle className="font-semibold text-lg leading-6">
            {reconnect ? "Reconnect GoHighLevel" : "Connect GoHighLevel"}
          </DialogTitle>
          <DialogDescription>
            Step {step + 1} of {STEPS.length} · {current.description}
          </DialogDescription>
        </div>
        <Stepper current={step} />
      </DialogHeader>
      <DialogPanel>
        <div className="motion-safe:animate-fade-in" key={step}>
          {step === 0 && (
            <SubAccountStep
              companyName={company.name}
              error={showErrors ? locationError : undefined}
              locationId={locationId}
              onChange={setLocationId}
            />
          )}
          {step === 1 && (
            <TokenStep
              error={showErrors ? tokenError : undefined}
              onChange={(value) => {
                setToken(value);
                resetRun();
              }}
              token={token}
            />
          )}
          {step === 2 && <TestStep locationName={locationName} run={run} />}
          {step === 3 && (
            <MapStep
              calendar={calendar}
              calendars={calendars}
              onCalendar={setCalendar}
              onPipeline={setPipeline}
              pipeline={pipeline}
              pipelines={pipelines}
            />
          )}
          {step === LAST_STEP && (
            <DoneStep
              reconnect={reconnect}
              summary={{
                locationName,
                locationId: locationId.trim(),
                tokenLast4: tokenTail(token),
                pipeline,
                calendar,
                latencyMs: run.latencyMs,
              }}
            />
          )}
        </div>
      </DialogPanel>
      <DialogFooter>
        <Button onClick={step === 0 ? onClose : back} type="button" variant="ghost">
          {step === 0 ? "Cancel" : "Back"}
        </Button>
        {step === LAST_STEP ? (
          <Button data-testid="ghl-wizard-finish" type="submit">
            {reconnect ? "Reconnect and sync" : "Connect and sync"}
          </Button>
        ) : (
          <Button data-testid="ghl-wizard-next" disabled={step === 2 && runState !== "passed"} type="submit">
            {step === 2 && runState !== "passed" ? "Testing…" : "Continue"}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}

/** Five numbered dots; labels from `sm` (the description line names the step on phones). */
function Stepper({ current }: { current: number }): ReactElement {
  return (
    <ol aria-label="Steps" className="flex items-center gap-2">
      {STEPS.map((step, index) => {
        const state = index < current ? "done" : index === current ? "current" : "upcoming";
        return (
          <li
            aria-current={state === "current" ? "step" : undefined}
            className="flex flex-auto items-center gap-2 last:flex-none"
            key={step.label}
          >
            <span
              className={cn(
                "nums flex size-6 shrink-0 items-center justify-center rounded-full font-medium text-xs transition-colors duration-200 ease-(--ease-out-quint)",
                state === "done" && "bg-success/12 text-success-foreground dark:bg-success/20",
                state === "current" && "bg-primary text-primary-foreground",
                state === "upcoming" && "border text-muted-foreground",
              )}
            >
              {state === "done" ? <CheckIcon aria-hidden="true" className="size-3.5" /> : index + 1}
              <span className="sr-only">
                {" "}
                {step.label}
                {state === "done" ? " (done)" : ""}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "whitespace-nowrap font-medium text-xs max-sm:hidden",
                state === "upcoming" ? "text-muted-foreground" : "text-foreground",
              )}
            >
              {step.label}
            </span>
            {index < LAST_STEP && (
              <span
                aria-hidden="true"
                className={cn(
                  "h-px min-w-2 flex-1 transition-colors duration-200",
                  index < current ? "bg-success-foreground/40" : "bg-border",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from "lucide-react";
import { type ReactElement, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MODULE_BY_ID } from "@/data/modules";
import { PLAN_BY_ID } from "@/data/plans";
import { money } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useCompanies, usePlatformStore } from "@/store";
import { companyTabHref } from "../metrics";
import {
  buildCompany,
  type CompanyDraft,
  type DraftErrors,
  emptyDraft,
  type GhlTestState,
  ghlChecks,
  ghlFailure,
  STEPS,
  type StepId,
  sampleCredentials,
  validateStep,
} from "./draft";
import { StepCompany } from "./step-company";
import { StepGhl } from "./step-ghl";
import { StepIndustries } from "./step-industries";
import { StepPlan } from "./step-plan";
import { StepReview } from "./step-review";
import { StepProgress, Stepper } from "./stepper";
import { MrrTotal, WizardSummary } from "./summary";

export interface NewCompanyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The new-company flow: five steps in a large dialog (a full-height sheet on
 * phones) with the steps on the left and a live summary on the right. Creating
 * registers the account, builds its empty workspace and opens its detail page.
 */
export function NewCompanyDialog({ open, onOpenChange }: NewCompanyDialogProps): ReactElement {
  const firstField = useRef<HTMLInputElement>(null);
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup
        className="sm:h-[min(48rem,calc(100dvh-2rem))] sm:max-w-3xl lg:max-w-5xl xl:max-w-6xl max-sm:h-[calc(100dvh-3rem)]"
        initialFocus={firstField}
      >
        <Wizard firstField={firstField} onDone={() => onOpenChange(false)} />
      </DialogPopup>
    </Dialog>
  );
}

const TEST_STEP_MS = 520;

function Wizard({ firstField, onDone }: { firstField: RefObject<HTMLInputElement | null>; onDone: () => void }): ReactElement {
  const companies = useCompanies();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<CompanyDraft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [attempted, setAttempted] = useState<Partial<Record<StepId, boolean>>>({});
  const [test, setTest] = useState<GhlTestState>({ status: "idle" });
  const timers = useRef<number[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const clearTimers = (): void => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  // Each new step is announced and keyboard users continue from its heading.
  useEffect(() => {
    if (moved.current) heading.current?.focus({ preventScroll: true });
  }, [step]);

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;
  const errors: DraftErrors = attempted[current.id] ? validateStep(current.id, draft, test) : {};

  const update = (patch: Partial<CompanyDraft>): void => {
    setDraft((previous) => ({ ...previous, ...patch }));
    if ("locationId" in patch || "token" in patch || "ghlMode" in patch) {
      clearTimers();
      setTest({ status: "idle" });
    }
  };

  /** Move to a step; going forward validates every step on the way and stops at the first problem. */
  const goTo = (target: number): void => {
    moved.current = true;
    if (target <= step) {
      setStep(target);
      return;
    }
    for (let index = step; index < target; index += 1) {
      const id = STEPS[index].id;
      if (Object.keys(validateStep(id, draft, test)).length > 0) {
        setAttempted((previous) => ({ ...previous, [id]: true }));
        setStep(index);
        return;
      }
    }
    setStep(target);
    setReached((previous) => Math.max(previous, target));
  };

  const runTest = (): void => {
    clearTimers();
    const failure = ghlFailure(draft);
    const total = ghlChecks(draft).length;
    setTest({ status: "testing", passed: 0 });
    for (let index = 0; index < total; index += 1) {
      const fails = failure?.at === index;
      timers.current.push(
        window.setTimeout(() => {
          if (fails && failure) setTest({ status: "failed", passed: index, error: failure.error });
          else if (index === total - 1) setTest({ status: "passed" });
          else setTest({ status: "testing", passed: index + 1 });
        }, TEST_STEP_MS * (index + 1)),
      );
      if (fails) break;
    }
  };

  const create = (): void => {
    for (let index = 0; index < STEPS.length; index += 1) {
      const id = STEPS[index].id;
      if (Object.keys(validateStep(id, draft, test)).length > 0) {
        setAttempted((previous) => ({ ...previous, [id]: true }));
        setStep(index);
        return;
      }
    }
    const company = buildCompany(draft, companies, test, new Date());
    usePlatformStore.getState().addCompany(company);
    notify.success(
      `${company.name} is ready`,
      company.ghl.status === "connected"
        ? "Workspace created and linked to GoHighLevel. Invite the team next."
        : "Workspace created. Connect GoHighLevel and invite the team next.",
    );
    onDone();
    void navigate(companyTabHref(company.id));
  };

  const hints = useMemo<Record<StepId, string>>(() => {
    const plan = PLAN_BY_ID[draft.plan];
    return {
      company: draft.name.trim() || "Name, owner, brand",
      plan: `${plan.name} · ${money(plan.priceMonthly)}/mo`,
      industries:
        draft.modules.length > 0 ? draft.modules.map((id) => MODULE_BY_ID[id].name).join(", ") : "At least one",
      ghl: draft.ghlMode === "later" ? "Connect later" : test.status === "passed" ? "Connected" : "Location and token",
      review: "Create the workspace",
    };
  }, [draft, test.status]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-60 shrink-0 flex-col gap-4 border-e bg-muted/40 p-4 md:flex">
          <div className="px-2.5 pt-1.5">
            <p className="font-semibold text-sm">New company</p>
            <p className="text-muted-foreground text-xs">Five steps · about two minutes</p>
          </div>
          <Stepper current={step} hints={hints} onSelect={goTo} reached={reached} />
        </aside>

        <div className="@container flex min-w-0 flex-1 flex-col">
          <header className="flex flex-col gap-1 px-4 pt-5 pb-4 sm:px-6 sm:pt-6 md:pe-14 lg:pe-6">
            <DialogTitle className="font-medium font-sans text-muted-foreground text-xs leading-4">
              New company
              <span className="md:hidden"> · Step {step + 1} of {STEPS.length}</span>
            </DialogTitle>
            <h3 className="font-semibold text-lg tracking-tight outline-none" ref={heading} tabIndex={-1}>
              {current.heading}
            </h3>
            <DialogDescription className="text-pretty">{current.description}</DialogDescription>
            <div className="pt-2 md:hidden">
              <StepProgress current={step} />
            </div>
          </header>
          <ScrollArea className="min-h-0 flex-1" key={current.id} scrollFade>
            <div className="px-4 pb-6 sm:px-6">
              {current.id === "company" && <StepCompany draft={draft} errors={errors} nameRef={firstField} update={update} />}
              {current.id === "plan" && <StepPlan draft={draft} update={update} />}
              {current.id === "industries" && <StepIndustries draft={draft} errors={errors} update={update} />}
              {current.id === "ghl" && (
                <StepGhl
                  draft={draft}
                  errors={errors}
                  onSample={() => update(sampleCredentials())}
                  onTest={runTest}
                  test={test}
                  update={update}
                />
              )}
              {current.id === "review" && (
                <StepReview
                  draft={draft}
                  onEdit={(id) => goTo(STEPS.findIndex((s) => s.id === id))}
                  test={test}
                />
              )}
            </div>
          </ScrollArea>
        </div>

        <aside className="hidden w-72 shrink-0 border-s bg-muted/40 p-5 pt-14 lg:block">
          <WizardSummary draft={draft} test={test} />
        </aside>
      </div>

      <footer className="flex items-center gap-3 border-t bg-muted/72 px-4 py-3 pb-safe sm:rounded-b-[calc(var(--radius-2xl)-1px)] sm:px-6 sm:py-4">
        <div className="flex min-w-0 flex-col lg:hidden">
          <span className="text-muted-foreground text-xs">Monthly total</span>
          <MrrTotal className="text-base" draft={draft} />
        </div>
        <div className="ms-auto flex items-center gap-2">
          {step > 0 && (
            <Button onClick={() => goTo(step - 1)} variant="outline">
              <ArrowLeftIcon aria-hidden="true" />
              Back
            </Button>
          )}
          {isLast ? (
            <Button onClick={create}>
              <CheckIcon aria-hidden="true" />
              Create company
            </Button>
          ) : (
            <Button onClick={() => goTo(step + 1)}>
              Continue
              <ArrowRightIcon aria-hidden="true" />
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

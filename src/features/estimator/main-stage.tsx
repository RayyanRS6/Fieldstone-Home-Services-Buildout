import { ArrowRightIcon } from "lucide-react";
import { AnimatePresence } from "motion/react";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ContactStep, RecapPanel } from "./contact-step";
import { EstimatePanel } from "./estimate-panel";
import { useEstimatorContext } from "./estimator-context";
import { NARROW_BAR_HIDDEN } from "./estimator-lib";
import { PriceBar } from "./price-bar";
import { QuestionStep } from "./question-step";
import { StepSlide } from "./step-chrome";
import { SendPanel, SummaryStep } from "./summary-step";
import type { EstimatorFlowModel } from "./use-estimator-flow";
import type { PriceFlash } from "./use-price-flash";
import type { ContactDetails } from "./use-submit-estimate";

/**
 * Questions, summary and contact: the screen on the left, the estimate on the
 * right (wide containers) or pinned to the bottom (narrow ones).
 */
export function MainStage({
  flow,
  flash,
  onSend,
}: {
  flow: EstimatorFlowModel;
  flash: PriceFlash | undefined;
  onSend: (contact: ContactDetails) => void;
}): ReactElement | null {
  const { embedded } = useEstimatorContext();
  const { step, service, result, live, shown } = flow;
  if (!service || !result || !live) return null;

  return (
    <div
      className={cn(
        "flex flex-1 flex-col",
        // On the public page: at least one screen tall under the company header, so the phone price bar starts at
        // the bottom edge. (The start and done screens let the footer follow their content.)
        !embedded &&
          "min-h-[calc(100svh-5.5rem-env(safe-area-inset-top,0px))] sm:min-h-[calc(100svh-6.5rem-env(safe-area-inset-top,0px))]",
      )}
    >
      <div className="grid flex-1 items-start gap-8 @4xl/estimator:grid-cols-[minmax(0,1fr)_20rem] @4xl/estimator:gap-10 @5xl/estimator:grid-cols-[minmax(0,1fr)_22rem] @5xl/estimator:gap-14">
        <div className="@container/step relative min-w-0">
          <AnimatePresence custom={flow.direction} initial={false} mode="popLayout">
            <StepSlide direction={flow.direction} key={step}>
              {step === "questions" && <QuestionStep flow={flow} />}
              {step === "summary" && <SummaryStep flow={flow} />}
              {step === "contact" && <ContactStep flow={flow} onSend={onSend} />}
            </StepSlide>
          </AnimatePresence>
        </div>

        <aside
          aria-label="Your estimate"
          className={cn("sticky hidden @4xl/estimator:block", embedded ? "top-4" : "top-24")}
        >
          {step === "questions" && <EstimatePanel flash={flash} result={live} service={service} shown={shown} />}
          {step === "summary" && <SendPanel onSend={flow.toContact} result={result} />}
          {step === "contact" && (
            <RecapPanel
              answeredCount={flow.answered.length}
              onReview={flow.back}
              result={result}
              service={service}
            />
          )}
        </aside>
      </div>

      {step !== "contact" && (
        <PriceBar
          action={
            step === "summary" ? (
              <Button className="shrink-0" onClick={flow.toContact}>
                Send estimate
                <ArrowRightIcon aria-hidden="true" className={NARROW_BAR_HIDDEN} />
              </Button>
            ) : undefined
          }
          className="@4xl/estimator:hidden"
          embedded={embedded}
          flash={flash}
          result={live}
          service={service}
          shown={shown}
        />
      )}
    </div>
  );
}

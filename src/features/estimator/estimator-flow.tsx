/**
 * The customer-facing estimator flow: pick a service, answer one question at
 * a time, watch the price build, review it, send it to the company.
 *
 *   <EstimatorFlow company calculators initialModuleId? initialServiceId? embedded? onSubmitted? />
 *
 * - `calculators`: the configs to run, one per industry (each carries its moduleId). The public page
 *   passes the company's published in-scope calculators; the calculator builder passes its draft, and
 *   the flow re-prices live as the draft changes.
 * - `initialModuleId` / `initialServiceId`: where to open (deep links, the builder's selected service).
 *   Changing them restarts the flow there.
 * - `embedded`: inside the builder's live preview — nothing is recorded (the last step just shows the
 *   success state), compact paddings, sized by its container: give it a parent with a definite height
 *   (e.g. straight inside a PhoneFrame) and the price bar pins to that parent's bottom.
 *
 * Layout answers to the flow's own width (container queries), never the window: below ~56rem the
 * estimate is a bar pinned to the bottom with a details drawer, above it a sticky card on the right.
 */
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useMemo } from "react";
import { firstName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCatalogFor } from "@/store";
import type { CalculatorConfig, Company, ModuleId } from "@/types";
import { DoneStep } from "./done-step";
import { EstimatorContext, tenantStyle } from "./estimator-context";
import { EASE_OUT_QUINT } from "./estimator-lib";
import { EstimatorUnavailable } from "./estimator-unavailable";
import { MainStage } from "./main-stage";
import { StartStep } from "./start-step";
import { useEstimatorFlow } from "./use-estimator-flow";
import { usePriceFlash } from "./use-price-flash";
import { type ContactDetails, useSubmitEstimate } from "./use-submit-estimate";

export interface EstimatorFlowProps {
  company: Company;
  calculators: CalculatorConfig[];
  initialModuleId?: ModuleId;
  initialServiceId?: string;
  embedded?: boolean;
  onSubmitted?: (result: { leadId: string; estimateId: string }) => void;
}

export function EstimatorFlow({
  company,
  calculators,
  initialModuleId,
  initialServiceId,
  embedded = false,
  onSubmitted,
}: EstimatorFlowProps): React.ReactElement {
  const flow = useEstimatorFlow({ calculators, initialModuleId, initialServiceId });
  const catalog = useCatalogFor(company.id);
  const submit = useSubmitEstimate(company);
  const flash = usePriceFlash(
    flow.live?.total ?? 0,
    flow.service?.id ?? "",
    flow.question?.id ?? flow.step,
    flow.shown ? `${flow.shown.low}-${flow.shown.high}` : "",
  );
  const context = useMemo(() => ({ company, embedded }), [company, embedded]);

  const send = (contact: ContactDetails): void => {
    const { config, service, result } = flow;
    if (!config || !service || !result) return;
    const receipt = {
      firstName: firstName(contact.name) || undefined,
      serviceName: service.name,
      low: result.low,
      high: result.high,
    };
    if (embedded) {
      flow.submitted(receipt);
      return;
    }
    const records = submit({ config, service, answers: flow.answers, result, contact });
    flow.submitted({ ...receipt, reference: records.reference });
    onSubmitted?.({ leadId: records.leadId, estimateId: records.estimateId });
  };

  const stage = flow.step === "start" ? "start" : flow.step === "done" ? "done" : "main";

  return (
    <EstimatorContext value={context}>
      <MotionConfig reducedMotion="user">
        <div
          className={cn("@container/estimator relative flex w-full min-w-0 flex-col", embedded && "min-h-full px-4 pt-5")}
          data-slot="estimator"
          style={tenantStyle(company)}
        >
          {flow.configs.length === 0 ? (
            <EstimatorUnavailable company={company} embedded={embedded} />
          ) : (
            <AnimatePresence initial={false} mode="wait">
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-1 flex-col"
                exit={{ opacity: 0, y: -6 }}
                initial={{ opacity: 0, y: 10 }}
                key={stage}
                transition={{ duration: 0.2, ease: EASE_OUT_QUINT }}
              >
                {stage === "start" && <StartStep catalog={catalog} flow={flow} />}
                {stage === "main" && <MainStage flash={flash} flow={flow} onSend={send} />}
                {stage === "done" && flow.receipt && (
                  <DoneStep nav={flow.nav} onRestart={flow.restart} receipt={flow.receipt} />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </MotionConfig>
    </EstimatorContext>
  );
}

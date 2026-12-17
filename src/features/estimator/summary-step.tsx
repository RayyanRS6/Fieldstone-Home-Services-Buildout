import { ArrowRightIcon, CheckIcon, CircleCheckIcon, InfoIcon } from "lucide-react";
import type { ReactElement } from "react";
import { NumberTicker } from "@/components/shared/number-ticker";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { questionLabel } from "@/lib/calculator";
import { money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalcResult } from "@/types";
import { EstimateLines, PriceRange } from "./estimate-parts";
import { scrollMarginClass, useEstimatorContext } from "./estimator-context";
import { NextSteps } from "./next-steps";
import { useFocusHeading, useRevealOnMove } from "./focus";
import { BackButton, STEP_HEADING } from "./step-chrome";
import type { EstimatorFlowModel } from "./use-estimator-flow";

/** "Your price range $6,150 – $7,520 · Most likely around $6,840" */
function RangeBlock({ result, size = "lg" }: { result: CalcResult; size?: "md" | "lg" }): ReactElement {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-muted-foreground text-sm">Your price range</p>
      <PriceRange
        className={cn(
          "font-semibold tracking-tight",
          size === "lg" ? "text-[2rem] leading-10 @lg/step:text-4xl @lg/step:leading-[2.75rem]" : "text-[1.75rem] leading-9",
        )}
        high={result.high}
        low={result.low}
      />
      <p className="text-muted-foreground text-sm">
        Most likely around <NumberTicker className="font-medium text-foreground" format={money} value={result.total} />
      </p>
    </div>
  );
}

/** Beside the summary on wide screens: the range and the one thing to do next. */
export function SendPanel({ result, onSend }: { result: CalcResult; onSend: () => void }): ReactElement {
  const { company } = useEstimatorContext();
  const promises = ["Free and no obligation", "A reply within one business day", `Your details stay with ${company.name}`];
  return (
    <Card className="animate-enter gap-5 p-5">
      <RangeBlock result={result} size="md" />
      {/* One line, like the bar's "Send estimate": the promise below names who receives it. */}
      <Button className="w-full" onClick={onSend} size="lg">
        Send my estimate
        <ArrowRightIcon aria-hidden="true" />
      </Button>
      <ul className="flex flex-col gap-2 text-muted-foreground text-sm">
        {promises.map((promise) => (
          <li className="flex items-start gap-2" key={promise}>
            <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-tenant" />
            {promise}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * "Your estimate": the range, the itemised breakdown, what the customer chose
 * (each with an Edit link back to its question), what happens next and the
 * company's disclaimer.
 */
export function SummaryStep({ flow }: { flow: EstimatorFlowModel }): ReactElement | null {
  const { company, embedded } = useEstimatorContext();
  const rootRef = useRevealOnMove(flow.nav);
  const headingRef = useFocusHeading(flow.nav);
  const { service, config, result, answered } = flow;
  if (!service || !config || !result) return null;

  return (
    <div className={cn("flex flex-col gap-6", scrollMarginClass(embedded))} ref={rootRef}>
      <div className="flex flex-col gap-3">
        <BackButton onClick={flow.back} />
        <p className="inline-flex items-center gap-2 font-medium text-muted-foreground text-sm">
          <CircleCheckIcon aria-hidden="true" className="size-4 text-tenant" />
          Your estimate is ready
        </p>
        <div className="flex flex-col gap-1.5">
          <h2 className={STEP_HEADING} ref={headingRef} tabIndex={-1}>
            {service.name}
          </h2>
          <p className="text-[15px] text-muted-foreground leading-6">
            Built from {plural(answered.length, "answer")} · typical job takes {service.duration}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-muted/60 p-5 @4xl/estimator:hidden dark:bg-input/24">
        <RangeBlock result={result} />
      </div>

      <SectionCard description="Each line comes from one of your answers" title="Price breakdown">
        <EstimateLines className="-mt-1" lines={result.lines} />
        <div className="mt-1 flex items-baseline justify-between gap-4 border-t pt-3">
          <span className="font-medium text-sm">Estimated total</span>
          <span className="nums font-semibold text-base">{money(result.total)}</span>
        </div>
      </SectionCard>

      {answered.length > 0 && (
        <SectionCard description="Change anything — the price updates as you go" flush title="What you chose">
          <ul className="divide-y">
            {answered.map(({ question, answer }) => (
              <li className="flex items-center gap-4 px-4 py-3 sm:px-5" key={question.id}>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-muted-foreground text-xs leading-4">{questionLabel(question)}</span>
                  <span className="text-pretty font-medium text-sm leading-5">{answer}</span>
                </div>
                <Button
                  aria-label={`Edit ${questionLabel(question).toLowerCase()}`}
                  className="-me-2 shrink-0"
                  onClick={() => flow.goTo(question.id, { fromSummary: true })}
                  size="sm"
                  variant="ghost"
                >
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <SectionCard title="What happens next">
        <NextSteps companyName={company.name} />
      </SectionCard>

      <p className="flex gap-2 text-pretty text-muted-foreground text-xs leading-5">
        <InfoIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {config.disclaimer}
      </p>
    </div>
  );
}

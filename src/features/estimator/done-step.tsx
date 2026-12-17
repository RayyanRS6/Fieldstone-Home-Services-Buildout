import { DownloadIcon, RotateCcwIcon } from "lucide-react";
import { motion } from "motion/react";
import type { ReactElement } from "react";
import { paths } from "@/app/paths";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useSwitchCompany } from "@/store";
import type { Company } from "@/types";
import { PriceRange } from "./estimate-parts";
import { scrollMarginClass, useEstimatorContext } from "./estimator-context";
import { EASE_OUT_QUINT } from "./estimator-lib";
import { useFocusHeading, useRevealOnMove } from "./focus";
import { NextSteps } from "./next-steps";
import { PrototypeNote, PrototypeNoteLink } from "./prototype-note";
import type { Receipt } from "./use-estimator-flow";

const EASE_SPRING: [number, number, number, number] = [0.34, 1.36, 0.64, 1];

/** "Summit Home Services’" · "Luxe Bath & Remodel’s" */
function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}’` : `${name}’s`;
}

/** A check that pops in and draws itself, once. */
function SuccessMark(): ReactElement {
  return (
    <motion.span
      animate={{ opacity: 1, scale: 1 }}
      aria-hidden="true"
      className="grid size-16 place-items-center rounded-full bg-tenant text-white shadow-lg/10 ring-8 ring-tenant/10"
      initial={{ opacity: 0, scale: 0.6 }}
      transition={{ duration: 0.4, ease: EASE_SPRING }}
    >
      <svg className="size-8" fill="none" viewBox="0 0 24 24">
        <motion.path
          animate={{ pathLength: 1 }}
          d="M5.5 12.5l4.25 4.25L18.5 8"
          initial={{ pathLength: 0 }}
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.5}
          transition={{ delay: 0.18, duration: 0.36, ease: EASE_OUT_QUINT }}
        />
      </svg>
    </motion.span>
  );
}

/** Where this request went in the office app. */
function PipelineNote({ company }: { company: Company }): ReactElement {
  const switchCompany = useSwitchCompany();
  const offline = company.ghl.status === "pending" || company.ghl.status === "disconnected";
  return (
    <PrototypeNote>
      In the product this lead is now in {possessive(company.name)} pipeline and{" "}
      {offline ? "queued to sync with GoHighLevel" : "synced to GoHighLevel"}.{" "}
      <PrototypeNoteLink onClick={() => switchCompany(company.id)} to={paths.app.pipeline}>
        Open the pipeline
      </PrototypeNoteLink>
    </PrototypeNote>
  );
}

/** The calm finish: thanks, the reference number, the range again and what happens next. */
export function DoneStep({
  receipt,
  nav,
  onRestart,
}: {
  receipt: Receipt;
  nav: number;
  onRestart: () => void;
}): ReactElement {
  const { company, embedded } = useEstimatorContext();
  const rootRef = useRevealOnMove(nav);
  const headingRef = useFocusHeading(nav);

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-xl flex-col items-center gap-8 text-center",
        embedded ? "pt-2 pb-6" : "pt-4 pb-10",
        scrollMarginClass(embedded),
      )}
      ref={rootRef}
    >
      <SuccessMark />
      <div className="flex flex-col gap-3">
        <h2
          className="text-balance font-semibold text-2xl leading-8 tracking-tight outline-none @2xl/estimator:text-3xl @2xl/estimator:leading-10"
          ref={headingRef}
          tabIndex={-1}
        >
          Thanks{receipt.firstName ? `, ${receipt.firstName}` : ""} — your estimate is on its way to {company.name}
        </h2>
        <p className="text-pretty text-base text-muted-foreground leading-7">
          {embedded
            ? "This is a preview of what your customers see. Nothing was sent."
            : "We'll be in touch within one business day to confirm the details. A copy is on its way to your inbox."}
        </p>
      </div>

      <div className="grid w-full gap-3 text-left">
        <dl className="grid grid-cols-1 gap-3 *:rounded-2xl *:border *:bg-card *:shadow-xs/5 @md/estimator:grid-cols-[auto_1fr]">
          <div className="flex flex-col gap-1 px-5 py-4">
            <dt className="text-muted-foreground text-xs">Reference</dt>
            <dd className={cn("font-medium text-sm leading-7", receipt.reference && "font-mono")}>
              {receipt.reference ?? "Not sent"}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1 px-5 py-4">
            <dt className="truncate text-muted-foreground text-xs">{receipt.serviceName}</dt>
            <dd>
              <PriceRange className="font-semibold text-lg leading-7 tracking-tight" high={receipt.high} low={receipt.low} />
            </dd>
          </div>
        </dl>
        <Card className="gap-4 p-5">
          <p className="font-semibold text-sm">What happens next</p>
          <NextSteps companyName={company.name} />
        </Card>
      </div>

      <div className="flex w-full flex-col-reverse gap-2 @md/estimator:w-auto @md/estimator:flex-row">
        {!embedded && (
          <Button onClick={() => window.print()} size="lg" variant="outline">
            <DownloadIcon aria-hidden="true" />
            Save a copy
          </Button>
        )}
        <Button onClick={onRestart} size="lg">
          <RotateCcwIcon aria-hidden="true" />
          Start another estimate
        </Button>
      </div>

      {!embedded && <PipelineNote company={company} />}
    </div>
  );
}

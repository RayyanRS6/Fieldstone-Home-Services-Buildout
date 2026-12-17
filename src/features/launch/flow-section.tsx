import type { LucideIcon } from "lucide-react";
import {
  CalculatorIcon,
  CalendarClockIcon,
  ChartNoAxesColumnIncreasingIcon,
  FileCheckIcon,
  SquareKanbanIcon,
  SmartphoneIcon,
} from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { type ReactElement, useRef } from "react";
import { GhlChip } from "@/components/shared/ghl";
import { LAUNCH_CONTAINER, SectionHeading } from "./section-heading";

interface FlowStep {
  icon: LucideIcon;
  title: string;
  detail: string;
}

const STEPS: FlowStep[] = [
  {
    icon: CalculatorIcon,
    title: "Customer builds an estimate",
    detail: "A few questions on the company's website, a price range at the end.",
  },
  {
    icon: SquareKanbanIcon,
    title: "Lead lands in the pipeline",
    detail: "With the answers and the estimate attached, ready for a call.",
  },
  {
    icon: SmartphoneIcon,
    title: "Site visit completed on the tech's phone",
    detail: "Checklist, notes and photos, straight from the driveway.",
  },
  {
    icon: FileCheckIcon,
    title: "Estimate sent & accepted",
    detail: "Built from the price book, approved online.",
  },
  {
    icon: CalendarClockIcon,
    title: "Job scheduled and tracked",
    detail: "Crew, tasks and progress on one board.",
  },
  {
    icon: ChartNoAxesColumnIncreasingIcon,
    title: "Profit measured",
    detail: "Every cost against the price, job by job.",
  },
];

/**
 * The line behind the row of steps, with a soft light travelling along it —
 * one record moving through the product. Still under reduced motion.
 */
function FlowLine(): ReactElement {
  const lineRef = useRef<HTMLSpanElement>(null);
  const onScreen = useInView(lineRef);
  const reduceMotion = useReducedMotion();
  return (
    <span
      aria-hidden="true"
      className="absolute top-5 right-[calc(100%/12)] left-[calc(100%/12)] hidden h-px overflow-hidden bg-border lg:block"
      ref={lineRef}
    >
      {onScreen && !reduceMotion && (
        <motion.span
          animate={{ transform: ["translateX(-100%)", "translateX(500%)"] }}
          className="absolute inset-y-0 left-0 w-1/5 bg-linear-to-r from-transparent via-brand to-transparent will-change-transform"
          initial={{ transform: "translateX(-100%)" }}
          transition={{ duration: 4.5, ease: "easeInOut", repeat: Number.POSITIVE_INFINITY, repeatDelay: 1.5 }}
        />
      )}
    </span>
  );
}

/** "How it flows": the lifecycle of one job across the four experiences, and the GoHighLevel sync under all of it. */
export function FlowSection(): ReactElement {
  return (
    <section aria-labelledby="flow-title" className="border-y bg-canvas py-16 sm:py-24">
      <div className={LAUNCH_CONTAINER}>
        <SectionHeading
          description="One record travels from the homeowner's first click to the final margin, and nobody types anything twice."
          eyebrow="How it flows"
          id="flow-title"
          index="02"
          title="From a quote request to a measured profit"
        />
        <ol className="relative mt-12 grid gap-x-4 gap-y-8 md:grid-cols-3 md:gap-y-10 lg:grid-cols-6">
          <FlowLine />
          {STEPS.map(({ icon: Icon, title, detail }, index) => (
            <li className="relative flex gap-4 md:flex-col md:gap-0 lg:items-center lg:text-center" key={title}>
              {index < STEPS.length - 1 && (
                <span aria-hidden="true" className="absolute top-12 -bottom-6 left-5 w-px bg-border md:hidden" />
              )}
              <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border bg-background shadow-xs/5">
                <Icon aria-hidden="true" className="size-4.5" />
              </span>
              <div className="min-w-0 pt-0.5 md:mt-4 md:pt-0">
                <p className="font-mono text-[0.6875rem] text-muted-foreground nums">{String(index + 1).padStart(2, "0")}</p>
                <p className="mt-1 text-balance font-semibold text-sm">{title}</p>
                <p className="mt-1 text-pretty text-muted-foreground text-xs leading-relaxed">{detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-14 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-xl bg-background/70 px-4 py-3 text-center text-muted-foreground text-sm ring-1 ring-border">
          <GhlChip />
          <span>
            Every step syncs both ways with GoHighLevel:{" "}
            <span className="text-foreground">contacts, opportunities, appointments, workflows.</span>
          </span>
        </p>
      </div>
    </section>
  );
}

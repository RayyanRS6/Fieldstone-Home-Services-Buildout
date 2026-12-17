import { motion, useInView, useReducedMotion, type Variants } from "motion/react";
import { type CSSProperties, Fragment, type ReactElement, useRef } from "react";
import { GhlChip } from "@/components/shared/ghl";
import { cn } from "@/lib/utils";
import { LAUNCH_CONTAINER } from "./section-heading";

const HEADLINE = "One platform to run every home services business.";
const WORDS = HEADLINE.split(" ");

const EASE_OUT_QUINT: [number, number, number, number] = [0.22, 1, 0.36, 1];

const STAGGER: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } },
};

/**
 * Each piece of the hero rises out of a soft blur — the words of the headline
 * one after another. Whole `transform` strings (not x / y) so the browser can
 * run the animation off the main thread.
 */
const RISE: Variants = {
  hidden: { opacity: 0, transform: "translateY(14px)", filter: "blur(6px)" },
  show: {
    opacity: 1,
    transform: "translateY(0px)",
    filter: "blur(0px)",
    transition: { duration: 0.7, ease: EASE_OUT_QUINT },
    // No filter or transform stays on the text once it has landed.
    transitionEnd: { transform: "none", filter: "none" },
  },
};

/** A brand-tinted light that drifts slowly behind the headline. Gradient only — the loop moves a layer, nothing repaints. */
const GLOW: CSSProperties = {
  background: "radial-gradient(closest-side, color-mix(in oklab, var(--brand) 15%, transparent), transparent)",
};
const GLOW_CLASS =
  "absolute top-20 left-1/2 h-[min(40rem,110vw)] w-[min(64rem,170vw)] -translate-x-1/2 -translate-y-1/2 rounded-full will-change-transform dark:opacity-80";
const GLOW_DRIFT = ["translate3d(-10%, -4%, 0) scale(1)", "translate3d(10%, 6%, 0) scale(1.12)"];

function HeroBackdrop({ still }: { still: boolean }): ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);
  // The light only drifts while the hero is on screen; scrolled away, it rests on its first frame.
  const onScreen = useInView(rootRef);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" ref={rootRef}>
      {still || !onScreen ? (
        <div className={GLOW_CLASS} style={{ ...GLOW, transform: GLOW_DRIFT[0] }} />
      ) : (
        <motion.div
          animate={{ transform: GLOW_DRIFT }}
          className={GLOW_CLASS}
          style={GLOW}
          transition={{ duration: 14, ease: "easeInOut", repeat: Number.POSITIVE_INFINITY, repeatType: "mirror" }}
        />
      )}
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_75%_80%_at_50%_0%,#000_25%,transparent_72%)]" />
    </div>
  );
}

/** Headline, the GoHighLevel eyebrow and the two-line pitch, over a faint grid. */
export function Hero(): ReactElement {
  const reduceMotion = useReducedMotion() ?? false;
  return (
    <section aria-labelledby="launch-title" className="relative isolate -mt-14 pt-14">
      <HeroBackdrop still={reduceMotion} />
      <motion.div
        animate="show"
        className={cn(LAUNCH_CONTAINER, "flex flex-col items-center pt-14 pb-12 text-center sm:pt-20 sm:pb-14")}
        initial={reduceMotion ? false : "hidden"}
        variants={STAGGER}
      >
        <motion.p variants={RISE}>
          <span className="inline-flex items-center gap-2 rounded-full border bg-background py-1 ps-1 pe-3 text-muted-foreground text-xs shadow-xs/5 sm:text-sm">
            <GhlChip className="rounded-full" />
            Powered by GoHighLevel
          </span>
        </motion.p>
        <h1
          className="mt-6 max-w-4xl font-semibold text-[2.5rem] leading-[1.05] tracking-[-0.035em] sm:text-6xl sm:leading-[1.02] lg:text-[4.25rem]"
          id="launch-title"
        >
          {WORDS.map((word, i) => (
            <Fragment key={`${word}-${i}`}>
              <motion.span className="inline-block" variants={RISE}>
                {word}
              </motion.span>
              {i < WORDS.length - 1 && " "}
            </Fragment>
          ))}
        </h1>
        <motion.p
          className="mt-6 max-w-2xl text-pretty text-base text-muted-foreground leading-relaxed sm:text-lg"
          variants={RISE}
        >
          {/* The no-break space keeps the dash at a line's end, never at the start of the next. */}
          Leads, interactive estimates, scheduling, field teams and job costing in one mobile-first app{" "}— sold
          per industry, to every company on your platform.
        </motion.p>
      </motion.div>
    </section>
  );
}

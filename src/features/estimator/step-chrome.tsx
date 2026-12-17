/**
 * Shared chrome of the estimator's screens: the Back button and the slide
 * between screens. (Focus and scroll behaviour lives in ./focus.)
 */
import { ArrowLeftIcon } from "lucide-react";
import { motion, useIsPresent } from "motion/react";
import type { ReactElement, ReactNode, Ref } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EASE_OUT_QUINT } from "./estimator-lib";

export function BackButton({ onClick, children = "Back" }: { onClick: () => void; children?: ReactNode }): ReactElement {
  return (
    <Button className="-ms-2.5 self-start text-muted-foreground hover:text-foreground" onClick={onClick} variant="ghost">
      <ArrowLeftIcon aria-hidden="true" />
      {children}
    </Button>
  );
}

/** Heading classes shared by every screen: big, tight, balanced. Focusable (tabIndex −1) for screen readers. */
export const STEP_HEADING =
  "text-balance font-semibold text-2xl leading-8 tracking-tight outline-none @lg/step:text-[1.75rem] @lg/step:leading-9";

const SLIDE = 28;

/**
 * One screen of the flow, sliding in from the side it comes from. While it
 * slides out it is inert, so a late tap cannot answer a question that is
 * already leaving.
 */
export function StepSlide({
  direction,
  children,
  className,
  ref,
}: {
  direction: 1 | -1;
  children: ReactNode;
  className?: string;
  /** AnimatePresence's popLayout measures the leaving screen through this. */
  ref?: Ref<HTMLDivElement>;
}): ReactElement {
  const present = useIsPresent();
  return (
    <motion.div
      animate={{ opacity: 1, x: 0 }}
      className={cn("w-full", className)}
      custom={direction}
      exit="exit"
      inert={!present}
      initial="enter"
      ref={ref}
      transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
      variants={{
        enter: (dir: 1 | -1) => ({ opacity: 0, x: dir * SLIDE }),
        exit: (dir: 1 | -1) => ({ opacity: 0, x: dir * -SLIDE }),
      }}
    >
      {children}
    </motion.div>
  );
}

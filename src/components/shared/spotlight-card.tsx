import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/* Both layers read the pointer position from --spot-x / --spot-y on the card. */
const SPOTLIGHT =
  "radial-gradient(16rem circle at var(--spot-x, 50%) var(--spot-y, 0%), color-mix(in oklab, var(--brand) 11%, transparent), transparent 70%)";
const BORDER_GLOW =
  "radial-gradient(13rem circle at var(--spot-x, 50%) var(--spot-y, 0%), color-mix(in oklab, var(--brand) 62%, transparent), transparent 72%)";

const LAYER =
  "pointer-events-none absolute -z-10 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/spotlight:opacity-100 motion-reduce:hidden pointer-coarse:hidden";

/**
 * A card surface with a soft highlight that follows the cursor and a gentle
 * border glow on hover — for the launcher tiles. The position is written to
 * CSS variables once per frame, so moving the pointer never re-renders React.
 * Inert on touch devices and under reduced motion.
 *
 * @example
 * <SpotlightCard className="p-6" render={<Link to={paths.app.root} />}>
 *   <h3 className="font-semibold text-sm">Company workspace</h3>
 * </SpotlightCard>
 */
export function SpotlightCard({
  className,
  render,
  children,
  ...props
}: useRender.ComponentProps<"div">): React.ReactElement {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return undefined;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let x = 0;
    let y = 0;

    const paint = (): void => {
      frame = 0;
      const box = node.getBoundingClientRect();
      node.style.setProperty("--spot-x", `${Math.round(x - box.left)}px`);
      node.style.setProperty("--spot-y", `${Math.round(y - box.top)}px`);
    };
    const track = (event: PointerEvent): void => {
      if (event.pointerType === "touch" || reducedMotion.matches) return;
      x = event.clientX;
      y = event.clientY;
      // One write per frame, however fast the pointer moves.
      if (frame === 0) frame = requestAnimationFrame(paint);
    };

    node.addEventListener("pointermove", track, { passive: true });
    return () => {
      node.removeEventListener("pointermove", track);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, []);

  const defaultProps = {
    children: (
      <>
        <span aria-hidden className={cn(LAYER, "inset-0")} style={{ background: SPOTLIGHT }} />
        {/* Masked down to a 1px ring that sits exactly on the card's border. */}
        <span
          aria-hidden
          className={cn(
            LAYER,
            "-inset-px p-px [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]",
          )}
          style={{ background: BORDER_GLOW }}
        />
        {children}
      </>
    ),
    className: cn(
      "group/spotlight relative isolate flex flex-col rounded-2xl border bg-card not-dark:bg-clip-padding text-card-foreground shadow-xs/5 outline-none before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-2xl)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:before:shadow-[0_-1px_--theme(--color-white/6%)]",
      className,
    ),
    "data-slot": "spotlight-card",
  };

  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(defaultProps, props),
    ref: rootRef,
    render,
  });
}

import { BatteryFullIcon, SignalIcon, WifiIcon } from "lucide-react";
import { createContext, useContext, useState } from "react";
import { useNow } from "@/components/shell/sync-clock";
import { cn } from "@/lib/utils";

export interface PhoneFrameProps {
  /** The app to show. It gets a 390 px wide, phone-height viewport that scrolls. */
  children: React.ReactNode;
  className?: string;
  /** Caption under the device, e.g. "Technician app". */
  label?: string;
}

/** Outer device size in px: a 390 × 844 screen inside a 10 px bezel. */
const DEVICE = { height: 864, width: 410 } as const;

/* Scale factor, in CSS only. `tan(atan2(a, b))` divides two lengths into a plain
   number, so the phone shrinks to fit its column (100cqw) and the viewport
   height, never grows past 1:1 and never collapses below 40%. Raise
   --phone-offset on pages with more chrome above or below the device. */
const SCALE = `max(0.4, min(1, tan(atan2(100cqw, ${DEVICE.width}px)), tan(atan2(100dvh - var(--phone-offset, 8rem), ${DEVICE.height}px))))`;

/* `undefined` outside a frame, `null` until the frame has mounted, then the element —
   the same three states a Base UI portal `container` understands. */
const PhonePortalContext = createContext<HTMLElement | null | undefined>(undefined);

/**
 * Where overlays should portal to stay inside the nearest `PhoneFrame`. Pass it
 * straight to a coss popup: outside a frame it is `undefined`, which means the
 * usual `document.body`.
 *
 * @example
 * const container = usePhoneFramePortal();
 * <DrawerPopup portalProps={{ container }}>…</DrawerPopup>
 */
// oxlint-disable-next-line react/only-export-components -- the hook belongs next to the frame that provides it
export function usePhoneFramePortal(): HTMLElement | null | undefined {
  return useContext(PhonePortalContext);
}

/**
 * A minimal phone bezel for presenting the technician app and the customer
 * estimator on desktop. Children render in a real phone-sized viewport:
 *
 * - it scrolls on its own, and `position: fixed` children (bottom bars, FABs)
 *   stay pinned inside the screen instead of the browser window;
 * - drawers, dialogs and menus stay inside too when they portal into
 *   `usePhoneFramePortal()`;
 * - viewport units and `sm:` / `md:` breakpoints still see the browser window.
 *   Size full-height layouts with `h-full` / `min-h-full` (or `100cqh`), and
 *   branch on the screen with container variants — it is a size container
 *   named `phone` (`@md/phone:`);
 * - the whole device scales down to fit short or narrow viewports.
 *
 * @example
 * <PhoneFrame label="Technician app">
 *   <FieldApp />
 * </PhoneFrame>
 */
export function PhoneFrame({ children, className, label }: PhoneFrameProps): React.ReactElement {
  const [portal, setPortal] = useState<HTMLElement | null>(null);

  return (
    <figure
      className={cn("m-0 flex w-full min-w-0 flex-col items-center gap-4 [container-type:inline-size]", className)}
      data-slot="phone-frame"
      style={{ "--phone-scale": SCALE } as React.CSSProperties}
    >
      {/* Layout box at the scaled size, so the shrunken device leaves no dead space around it. */}
      <div
        className="relative shrink-0"
        style={{
          height: `calc(${DEVICE.height}px * var(--phone-scale))`,
          width: `calc(${DEVICE.width}px * var(--phone-scale))`,
        }}
      >
        <div
          className="absolute top-0 left-0 origin-top-left rounded-[3.5rem] bg-linear-to-br from-neutral-600 via-neutral-900 to-neutral-950 p-[10px] shadow-[0_0_0_1px_rgb(0_0_0/0.55),0_32px_64px_-24px_rgb(0_0_0/0.4),0_14px_28px_-14px_rgb(0_0_0/0.3)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.14),0_32px_64px_-24px_rgb(0_0_0/0.7)]"
          style={{ height: DEVICE.height, transform: "scale(var(--phone-scale))", width: DEVICE.width }}
        >
          {/* Inner rim: the thin highlight where glass meets the frame */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-[3px] rounded-[3.3rem] border border-white/12"
          />

          <div className="relative flex size-full flex-col overflow-hidden rounded-[2.9rem] bg-background text-foreground">
            <div
              aria-hidden
              className="flex h-[50px] shrink-0 items-end justify-between px-8 pb-2 font-semibold text-[15px] leading-5"
            >
              <StatusClock />
              <span className="flex items-center gap-1.5">
                <SignalIcon className="size-4" strokeWidth={2.5} />
                <WifiIcon className="size-4" strokeWidth={2.5} />
                <BatteryFullIcon className="size-[22px]" strokeWidth={2} />
              </span>
            </div>

            {/* The app viewport. Containment + transform make it the containing block for
                fixed children; the scroller lives one level in, so they do not scroll away. */}
            {/* overflow-clip makes this a clipping ancestor for Floating UI, so every popup inside the phone stays in the app area. */}
            <div className="relative min-h-0 flex-1 overflow-clip [contain:layout_paint] [container-name:phone] [container-type:size] [transform:translateZ(0)]">
              <PhonePortalContext value={portal}>
                <div className="no-scrollbar size-full overflow-y-auto overflow-x-hidden">{children}</div>
              </PhonePortalContext>
              {/* Overlays portal here: their fixed backdrops and popups then cover the screen, not the window. */}
              <div data-slot="phone-frame-portal" ref={setPortal} />
            </div>

            <div aria-hidden className="flex h-[22px] shrink-0 items-center justify-center">
              <span className="h-[5px] w-[134px] rounded-full bg-foreground/85" />
            </div>
          </div>

          {/* Dynamic island */}
          <span
            aria-hidden
            className="pointer-events-none absolute top-[21px] left-1/2 h-[30px] w-[108px] -translate-x-1/2 rounded-full bg-black"
          />
        </div>
      </div>
      {label && <figcaption className="text-center text-muted-foreground text-xs">{label}</figcaption>}
    </figure>
  );
}

/** The status bar's clock: the same time the app inside runs on, the way a phone prints it ("10:30", no AM/PM). */
function StatusClock(): React.ReactElement {
  const now = new Date(useNow(15_000));
  return <span className="nums">{`${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`}</span>;
}

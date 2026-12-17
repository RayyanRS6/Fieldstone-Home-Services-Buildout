import { type ReactElement, useLayoutEffect, useRef } from "react";
import { ModuleDot } from "@/components/shared/module-badge";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import type { ModuleCatalog } from "@/lib/catalog";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ModuleId } from "@/types";
import { centreInStrip } from "../shared/centre-in-strip";

interface IndustrySwitchProps {
  modules: ModuleCatalog[];
  value: ModuleId;
  onChange: (moduleId: ModuleId) => void;
  /** What is counted per industry. */
  count: (entry: ModuleCatalog) => number;
}

/** Up to this many industries share a phone's width (names only); more scroll sideways. */
const FIT_ON_PHONE = 3;

/** Picks the industry a catalog view shows. Only rendered when the company has more than one. */
export function IndustrySwitch({ modules, value, onChange, count }: IndustrySwitchProps): ReactElement {
  const fits = modules.length <= FIT_ON_PHONE;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);

  // A strip that scrolls keeps the open industry in the middle: at once on mount, smoothly after a pick.
  useLayoutEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    const strip = scrollerRef.current;
    const item = strip?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (fits || !strip || !item) return;
    const smooth = !first && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    centreInStrip(strip, item, smooth ? "smooth" : "instant");
    if (!first) return;
    // On a cold load the strip is measured before Inter swaps in; the wider names would leave it short of centre.
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled) centreInStrip(strip, item);
    });
    return () => {
      cancelled = true;
    };
  }, [fits, value]);

  return (
    // The padding (cancelled by the margin) keeps the focus ring clear of the scroll edge; a phone's strip runs to
    // the screen edges, so its fade falls on the page padding.
    <div
      className={cn(
        "-m-1 min-w-0 p-1",
        !fits && "no-scrollbar overflow-x-auto max-sm:mask-fade-x max-sm:-mx-4 max-sm:px-4",
      )}
      ref={scrollerRef}
    >
      <SegmentedControl aria-label="Industry" className={cn(fits && "max-sm:w-full")} role="group">
        {modules.map((entry) => {
          const active = entry.module.id === value;
          return (
            <SegmentedControlItem
              aria-pressed={active}
              // Each segment sized to its name, the spare width shared out: "Renovation" needs more than "HVAC".
              className={cn(fits && "max-sm:min-w-0 max-sm:flex-auto")}
              data-pressed={active ? "" : undefined}
              data-testid="industry-switch-item"
              key={entry.module.id}
              onClick={() => onChange(entry.module.id)}
            >
              <span aria-hidden="true" className="inline-flex">
                <ModuleDot moduleId={entry.module.id} />
              </span>
              <span className="truncate">{entry.module.name}</span>
              <span className={cn("nums font-normal text-muted-foreground text-xs", fits && "max-sm:hidden")}>
                {number(count(entry))}
              </span>
            </SegmentedControlItem>
          );
        })}
      </SegmentedControl>
    </div>
  );
}

import { RotateCcwIcon } from "lucide-react";
import { type CSSProperties, type ReactElement, useMemo, useState } from "react";
import { PhoneFrame } from "@/components/shared/phone-frame";
import { Button } from "@/components/ui/button";
import { EstimatorFlow } from "@/features/estimator/estimator-flow";
import { cn } from "@/lib/utils";
import type { CalculatorConfig, Company } from "@/types";

export interface LivePreviewProps {
  company: Company;
  /** The industry's calculator, narrowed to the services the builder shows. */
  config: CalculatorConfig;
  serviceId: string | undefined;
  /**
   * column: the sticky right-hand pane on wide screens · sheet: inside the "Preview" side sheet ·
   * screen: phones, where the flow fills a framed panel instead of a drawn device.
   */
  variant: "column" | "sheet" | "screen";
  className?: string;
}

/**
 * The customer estimator itself, embedded and running on the builder's config:
 * a price edited here re-prices the step on screen at once. It restarts on the
 * selected service whenever that changes, or on "Restart".
 */
export function LivePreview({ company, config, serviceId, variant, className }: LivePreviewProps): ReactElement {
  const [run, setRun] = useState(0);
  const calculators = useMemo(() => [config], [config]);
  const flow = (
    <EstimatorFlow
      calculators={calculators}
      company={company}
      embedded
      initialModuleId={config.moduleId}
      initialServiceId={serviceId}
      key={`${config.moduleId}:${serviceId ?? ""}:${run}`}
    />
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 text-pretty text-muted-foreground text-xs leading-5">
          {/* The sheet already says "Live preview" in its title. */}
          {variant === "sheet" ? (
            "Uses your latest prices instantly"
          ) : (
            <>
              <span className="font-medium text-foreground">Live preview</span> — uses your latest prices instantly
            </>
          )}
          {!config.published && ". Only you can see it until you publish."}
        </p>
        <Button className="-me-1 shrink-0" onClick={() => setRun((count) => count + 1)} size="xs" variant="ghost">
          <RotateCcwIcon aria-hidden="true" />
          Restart
        </Button>
      </div>
      {variant === "screen" ? (
        <div className="h-[min(46rem,calc(100svh-13rem))] overflow-y-auto overflow-x-hidden rounded-2xl border bg-background shadow-xs/5">
          {flow}
        </div>
      ) : (
        // Room left above and below the device: the top bar, any shell banner and this caption (column), or the sheet's header.
        <div
          style={
            {
              "--phone-offset": variant === "column" ? "calc(8.5rem + var(--shell-banner, 0px))" : "12rem",
            } as CSSProperties
          }
        >
          <PhoneFrame>{flow}</PhoneFrame>
        </div>
      )}
    </div>
  );
}

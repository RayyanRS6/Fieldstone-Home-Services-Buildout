import { ArrowUpRightIcon, CheckIcon } from "lucide-react";
import { type ReactElement, useId, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { usePlatformStore } from "@/store";
import type { Company } from "@/types";
import { SavedIndicator } from "../shared/saved-indicator";
import { useSavedFlash } from "../shared/use-saved-flash";

interface Swatch {
  name: string;
  value: string;
}

/**
 * Brand colours that keep white initials and white button text readable. The
 * company's colour is data shown on its own logo tile and estimator, not chrome.
 */
const SWATCHES: Swatch[] = [
  { name: "Confident blue", value: "oklch(0.55 0.18 258)" },
  { name: "Clear azure", value: "oklch(0.62 0.13 235)" },
  { name: "Icy teal", value: "oklch(0.62 0.1 205)" },
  { name: "Evergreen", value: "oklch(0.55 0.12 160)" },
  { name: "Coastal sage", value: "oklch(0.6 0.11 122)" },
  { name: "Amber", value: "oklch(0.65 0.15 72)" },
  { name: "Oxide red", value: "oklch(0.56 0.15 28)" },
  { name: "Warm plum", value: "oklch(0.54 0.14 345)" },
  { name: "Dusk violet", value: "oklch(0.55 0.16 292)" },
  { name: "Graphite", value: "oklch(0.42 0.02 260)" },
];

const sameColor = (a: string, b: string): boolean => a.replace(/\s+/g, "") === b.replace(/\s+/g, "");

/** The palette, led by the company's own colour when it is not one of ours (set by the platform admin, say). */
function swatchesFor(current: string): Swatch[] {
  return SWATCHES.some((swatch) => sameColor(swatch.value, current))
    ? SWATCHES
    : [{ name: "Current color", value: current }, ...SWATCHES];
}

/** A miniature of the estimator's header, so the colour is seen where homeowners see it. */
function EstimatorPreview({ company }: { company: Company }): ReactElement {
  return (
    <div
      aria-hidden="true"
      className="flex w-full shrink-0 flex-col gap-3 rounded-xl border bg-muted/40 p-4 @lg:w-60"
      data-testid="brand-preview"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <CompanyAvatar company={company} size="lg" />
        <div className="min-w-0">
          <div className="truncate font-semibold text-sm">{company.name}</div>
          <div className="truncate text-muted-foreground text-xs">Instant estimate</div>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
          <div
            className="h-full w-2/5 rounded-full transition-colors duration-200"
            style={{ backgroundColor: company.brandColor }}
          />
        </div>
        <span className="text-[11px] text-muted-foreground">Step 2 of 5</span>
      </div>
      <span
        className="inline-flex h-8 items-center justify-center rounded-lg font-medium text-sm text-white transition-colors duration-200"
        style={{ backgroundColor: company.brandColor }}
      >
        See my price
      </span>
    </div>
  );
}

interface BrandColorPickerProps {
  value: string;
  onChoose: (color: string) => void;
  estimatorPath: string;
}

function BrandColorPicker({ value, onChoose, estimatorPath }: BrandColorPickerProps): ReactElement {
  const labelId = useId();
  const swatches = useMemo(() => swatchesFor(value), [value]);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="font-medium text-sm" id={labelId}>
        Brand color
      </div>
      <div aria-labelledby={labelId} className="flex flex-wrap gap-2.5" role="group">
        {swatches.map((swatch) => {
          const selected = sameColor(swatch.value, value);
          return (
            <Tooltip key={swatch.value}>
              <TooltipTrigger
                render={
                  <button
                    aria-label={swatch.name}
                    aria-pressed={selected}
                    className={cn(
                      "relative inline-flex size-8 items-center justify-center rounded-full outline-none inset-ring inset-ring-black/10 transition-[scale,box-shadow] duration-150 ease-(--ease-out-quint) hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100",
                      "pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5",
                      selected && "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                    )}
                    data-testid="brand-swatch"
                    onClick={() => onChoose(swatch.value)}
                    style={{ backgroundColor: swatch.value }}
                    type="button"
                  />
                }
              >
                {selected && <CheckIcon aria-hidden="true" className="size-4 text-white" strokeWidth={2.5} />}
              </TooltipTrigger>
              <TooltipPopup>{swatch.name}</TooltipPopup>
            </Tooltip>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button data-testid="preview-estimator" render={<Link to={estimatorPath} />} size="sm" variant="outline">
          Preview estimator
          <ArrowUpRightIcon aria-hidden="true" />
        </Button>
        <span className="text-muted-foreground text-xs">Opens your public estimator page</span>
      </div>
    </div>
  );
}

export function BrandCard({ company }: { company: Company }): ReactElement {
  const updateCompany = usePlatformStore((s) => s.updateCompany);
  const { saved, markSaved } = useSavedFlash();

  const choose = (color: string): void => {
    if (sameColor(color, company.brandColor)) return;
    updateCompany(company.id, { brandColor: color });
    markSaved();
  };

  return (
    <SectionCard
      action={<SavedIndicator corner saved={saved} />}
      description="Your color tints your logo tile and the estimator homeowners use on your website."
      title="Brand"
    >
      <div className="@container min-w-0">
        <div className="flex min-w-0 flex-col gap-5 @lg:flex-row @lg:items-center @lg:gap-6">
          <EstimatorPreview company={company} />
          <BrandColorPicker
            estimatorPath={paths.estimate(company.slug)}
            onChoose={choose}
            value={company.brandColor}
          />
        </div>
      </div>
    </SectionCard>
  );
}

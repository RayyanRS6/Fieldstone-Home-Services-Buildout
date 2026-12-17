import { CalculatorIcon, ExternalLinkIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link } from "react-router";
import { linkParams, paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { MoneyRange } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { calculatorStats, priceBounds } from "@/lib/calculator";
import { calcServiceInScope, scopeOf } from "@/lib/catalog";
import { money, number, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCompanies, useWorkspaceStore } from "@/store";
import type { CalcService, CalculatorConfig, Company, IndustryModule } from "@/types";
import { CalculatorOutline } from "./calculator-outline";
import { buildFlow } from "./flow";

/**
 * The company whose public estimator best shows a service: one that sells it
 * and is not suspended — published calculators first, then the whole module
 * over a narrowed one, then active accounts.
 */
function usePreviewCompany(mod: IndustryModule, service: CalcService | undefined): Company | undefined {
  const companies = useCompanies();
  const workspaces = useWorkspaceStore((s) => s.byCompany);
  return useMemo(() => {
    if (!service) return undefined;
    const score = (company: Company): number =>
      (workspaces[company.id]?.calculators[mod.id]?.published ? 4 : 0) +
      (scopeOf(company, mod.id) ? 0 : 2) +
      (company.status === "active" ? 1 : 0);
    return companies
      .filter(
        (company) =>
          company.modules.includes(mod.id) &&
          company.status !== "suspended" &&
          calcServiceInScope(company, mod.id, service),
      )
      .sort((a, b) => score(b) - score(a))[0];
  }, [companies, workspaces, mod.id, service]);
}

/** Short on phones, so the card header's description keeps room to read as a sentence beside it. */
function PreviewLabel(): ReactElement {
  return (
    <>
      <span className="sm:hidden">Preview</span>
      <span className="max-sm:hidden">Preview as a customer</span>
    </>
  );
}

function PreviewButton({ mod, service }: { mod: IndustryModule; service: CalcService | undefined }): ReactElement {
  const company = usePreviewCompany(mod, service);
  if (!company) {
    return (
      <Tooltip>
        {/* A disabled button gets no pointer events, so the tooltip hangs on a wrapper. */}
        <TooltipTrigger render={<span className="inline-flex" tabIndex={0} />}>
          <Button disabled size="sm" variant="outline">
            <ExternalLinkIcon aria-hidden="true" />
            <PreviewLabel />
          </Button>
        </TooltipTrigger>
        <TooltipPopup>No company sells this service yet</TooltipPopup>
      </Tooltip>
    );
  }
  const query = new URLSearchParams({ [linkParams.module]: mod.id });
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            data-testid="calculator-preview"
            render={<Link to={`${paths.estimate(company.slug)}?${query.toString()}`} />}
            size="sm"
            variant="outline"
          />
        }
      >
        <ExternalLinkIcon aria-hidden="true" />
        <PreviewLabel />
      </TooltipTrigger>
      <TooltipPopup>Opens {company.name}’s estimator</TooltipPopup>
    </Tooltip>
  );
}

function ServicePicker({
  config,
  selectedId,
  onSelect,
}: {
  config: CalculatorConfig;
  selectedId: string;
  onSelect: (serviceId: string) => void;
}): ReactElement {
  const bounds = useMemo(
    () => new Map(config.services.map((service) => [service.id, priceBounds(service, config.rangePct)])),
    [config],
  );
  return (
    <div
      aria-label="Calculator services"
      className={cn(
        // Phones: one swipeable row, so the question flow stays near the top. Wider: a grid.
        "no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1",
        "sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0",
        config.services.length >= 5 ? "lg:grid-cols-3 xl:grid-cols-5" : "xl:grid-cols-4",
      )}
      role="radiogroup"
    >
      {config.services.map((service) => {
        const selected = service.id === selectedId;
        const range = bounds.get(service.id);
        const Icon = service.icon;
        return (
          <button
            aria-checked={selected}
            className={cn(
              "flex w-60 min-w-0 shrink-0 snap-start flex-col gap-3 rounded-2xl border bg-card p-4 text-start shadow-xs/5 outline-none transition-[border-color,background-color,box-shadow] duration-200 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:w-auto",
              selected && "border-foreground/64 ring-1 ring-foreground/64 hover:bg-card",
            )}
            data-testid="calculator-service"
            key={service.id}
            onClick={() => onSelect(service.id)}
            role="radio"
            type="button"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              {service.popular && (
                <Badge className="font-normal" size="sm" variant="outline">
                  Most popular
                </Badge>
              )}
            </span>
            <span className="min-w-0">
              <span className="block text-pretty font-medium text-sm">{service.name}</span>
              {/* The one "from" figure: where finished estimates start, as on the public estimator (`priceBounds`). */}
              {range && <MoneyRange className="mt-0.5 block text-muted-foreground text-xs" high={range.max} low={range.min} />}
            </span>
            <span className="nums mt-auto text-muted-foreground text-xs">
              {plural(service.questions.length, "question")} · {service.duration}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The module's default customer calculator, read-only but explorable: pick a service to read its question flow. */
export function CalculatorTab({ module: mod }: { module: IndustryModule }): ReactElement {
  const config = mod.calculator;
  const [selectedId, setSelectedId] = useState(() => config?.services[0]?.id ?? "");
  const service = config?.services.find((item) => item.id === selectedId) ?? config?.services[0];
  const stats = useMemo(() => (config ? calculatorStats(config) : undefined), [config]);
  const flow = useMemo(() => (service ? buildFlow(service) : undefined), [service]);

  if (!config || !stats || !service || !flow) {
    return (
      <SectionCard>
        <EmptyState
          description={`${mod.name} has no customer calculator yet.`}
          icon={CalculatorIcon}
          title="No calculator"
        />
      </SectionCard>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionCard
        action={<PreviewButton mod={mod} service={service} />}
        contentClassName="flex flex-col gap-3"
        description="What homeowners see on a company’s public estimator page"
        title="Customer calculator"
      >
        <div>
          <p className="font-medium text-sm">{config.headline}</p>
          <p className="mt-0.5 max-w-[72ch] text-pretty text-muted-foreground text-sm">{config.intro}</p>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div>
            <dt className="text-muted-foreground text-xs">Services</dt>
            <dd className="nums font-medium">{number(stats.services)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Questions</dt>
            <dd className="nums font-medium">{number(stats.questions)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Estimates span</dt>
            <dd>
              <MoneyRange className="font-medium" high={stats.upTo} low={stats.from} />
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Shown as a range</dt>
            <dd className="nums font-medium">±{percent(config.rangePct)}</dd>
          </div>
        </dl>
        <p className="text-pretty text-muted-foreground text-xs">{config.disclaimer}</p>
      </SectionCard>

      <ServicePicker config={config} onSelect={setSelectedId} selectedId={service.id} />

      <SectionCard
        description={`${plural(service.questions.length, "question")} · base line: ${service.baseLabel}, ${money(service.basePrice)} · ${service.duration}`}
        title={service.name}
      >
        <div className="max-w-3xl">
          <CalculatorOutline flow={flow} />
        </div>
      </SectionCard>
    </div>
  );
}

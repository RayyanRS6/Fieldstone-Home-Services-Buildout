import { ArrowLeftIcon, ArrowRightIcon, BadgeCheckIcon, ClockIcon, ShieldCheckIcon } from "lucide-react";
import { type CSSProperties, type ReactElement, useId, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { priceBounds } from "@/lib/calculator";
import type { Catalog } from "@/lib/catalog";
import { money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalcService, CalculatorConfig, ModuleId } from "@/types";
import { scrollMarginClass, useEstimatorContext } from "./estimator-context";
import { industryName, MINUTES_TO_COMPLETE } from "./estimator-lib";
import { OptionTag } from "./option-card";
import { useFocusHeading, useRevealOnMove } from "./focus";
import type { EstimatorFlowModel } from "./use-estimator-flow";

const CARD =
  "group relative flex w-full cursor-pointer rounded-2xl border bg-card text-left shadow-xs/5 outline-none transition-[border-color,box-shadow,scale] duration-200 ease-(--ease-out-quint) hover:border-foreground/20 hover:shadow-md/5 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-tenant focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const HEADLINE =
  "text-balance font-semibold text-[1.75rem] leading-9 tracking-tight outline-none @2xl/estimator:text-4xl @2xl/estimator:leading-[2.75rem]";

function IconTile({ icon: Icon, size = "md" }: { icon: CalcService["icon"]; size?: "md" | "lg" }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-xl bg-tenant/10 text-tenant dark:bg-tenant/20",
        size === "lg" ? "size-14 [&_svg]:size-7" : "size-11 [&_svg]:size-5.5",
      )}
    >
      <Icon />
    </span>
  );
}

function Reassurance(): ReactElement {
  const items = [
    { icon: BadgeCheckIcon, label: "Free estimate" },
    { icon: ShieldCheckIcon, label: "No obligation" },
    { icon: ClockIcon, label: `Takes about ${MINUTES_TO_COMPLETE} minutes` },
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground text-sm">
      {items.map(({ icon: Icon, label }) => (
        <li className="inline-flex items-center gap-1.5" key={label}>
          <Icon aria-hidden="true" className="size-4 text-tenant" />
          {label}
        </li>
      ))}
    </ul>
  );
}

function ServiceMeta({ from, duration }: { from: number; duration: string }): ReactElement {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span>
        <span className="text-muted-foreground">From </span>
        <span className="nums font-semibold">{money(from)}</span>
      </span>
      <span aria-hidden="true" className="size-1 rounded-full bg-border" />
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <ClockIcon aria-hidden="true" className="size-3.5" />
        {duration}
      </span>
    </span>
  );
}

function ServiceCard({
  service,
  from,
  index,
  onChoose,
}: {
  service: CalcService;
  from: number;
  index: number;
  onChoose: () => void;
}): ReactElement {
  return (
    <button
      // Phones: icon beside the text, compact. Wide: a tall card with the price on a footer line.
      className={cn(CARD, "animate-enter items-start gap-4 p-4 @2xl/estimator:flex-col @2xl/estimator:p-5")}
      onClick={onChoose}
      style={{ "--i": index } as CSSProperties}
      type="button"
    >
      <span className="flex shrink-0 items-start justify-between gap-3 @2xl/estimator:w-full">
        <IconTile icon={service.icon} />
        {service.popular && (
          <span className="hidden @2xl/estimator:inline-flex">
            <OptionTag>Most popular</OptionTag>
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 self-stretch">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-base leading-6">{service.name}</span>
          {service.popular && (
            <span className="inline-flex @2xl/estimator:hidden">
              <OptionTag>Most popular</OptionTag>
            </span>
          )}
        </span>
        <span className="text-pretty text-muted-foreground text-sm leading-5">{service.description}</span>
        <span className="mt-2 flex items-center justify-between gap-3 @2xl/estimator:mt-auto @2xl/estimator:border-t @2xl/estimator:pt-4">
          <ServiceMeta duration={service.duration} from={from} />
          <ArrowRightIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-(--ease-out-quint) group-hover:translate-x-0.5 group-hover:text-foreground"
          />
        </span>
      </span>
    </button>
  );
}

/** One service on offer: a confident single card instead of a list of one. */
function HeroService({
  service,
  from,
  onChoose,
}: {
  service: CalcService;
  from: number;
  onChoose: () => void;
}): ReactElement {
  return (
    <Card className="animate-enter flex-col gap-6 p-6 @2xl/estimator:flex-row @2xl/estimator:items-center @2xl/estimator:p-8">
      <div className="flex min-w-0 flex-1 gap-4">
        <IconTile icon={service.icon} size="lg" />
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="font-semibold text-xl leading-7 tracking-tight">{service.name}</h3>
          <p className="text-pretty text-muted-foreground text-sm leading-5">{service.description}</p>
          <ServiceMeta duration={service.duration} from={from} />
        </div>
      </div>
      <Button className="w-full @2xl/estimator:w-auto" onClick={onChoose} size="xl">
        Start my estimate
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    </Card>
  );
}

/** The services of one industry, each with its "from" price. */
function ServiceList({ config, onChoose }: { config: CalculatorConfig; onChoose: (service: CalcService) => void }): ReactElement {
  const fromPrices = useMemo(
    () => new Map(config.services.map((service) => [service.id, priceBounds(service, config.rangePct).min])),
    [config],
  );
  const [only] = config.services;
  if (config.services.length === 1 && only) {
    return <HeroService from={fromPrices.get(only.id) ?? 0} onChoose={() => onChoose(only)} service={only} />;
  }
  return (
    <div className="grid gap-4 @2xl/estimator:grid-cols-2">
      {config.services.map((service, index) => (
        <ServiceCard
          from={fromPrices.get(service.id) ?? 0}
          index={index}
          key={service.id}
          onChoose={() => onChoose(service)}
          service={service}
        />
      ))}
    </div>
  );
}

/** Companies with several trades: pick the trade first. */
function IndustryList({
  configs,
  catalog,
  onChoose,
}: {
  configs: CalculatorConfig[];
  catalog: Catalog | undefined;
  onChoose: (moduleId: ModuleId) => void;
}): ReactElement {
  const tiles = useMemo(
    () =>
      configs.map((config) => {
        const entry = catalog?.byModule[config.moduleId];
        return {
          config,
          name: industryName(config.moduleId, entry),
          icon: entry?.module.icon ?? config.services[0]?.icon,
          from: Math.min(...config.services.map((service) => priceBounds(service, config.rangePct).min)),
        };
      }),
    [configs, catalog],
  );
  return (
    <div className={cn("grid gap-4", tiles.length >= 3 ? "@2xl/estimator:grid-cols-3" : "@2xl/estimator:grid-cols-2")}>
      {tiles.map(({ config, name, icon, from }, index) => (
        <button
          className={cn(CARD, "animate-enter items-center gap-4 p-5 @2xl/estimator:flex-col @2xl/estimator:items-stretch")}
          key={config.moduleId}
          onClick={() => onChoose(config.moduleId)}
          style={{ "--i": index } as CSSProperties}
          type="button"
        >
          <span className="flex min-w-0 flex-1 items-center gap-4 @2xl/estimator:flex-none @2xl/estimator:flex-col @2xl/estimator:items-start">
            {icon && <IconTile icon={icon} />}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-semibold text-base leading-6">{name}</span>
              <span className="text-muted-foreground text-sm">
                {plural(config.services.length, "service")} · from <span className="nums">{money(from)}</span>
              </span>
            </span>
          </span>
          {/* What is inside, where there is room for it. */}
          <ul className="hidden flex-col gap-1.5 border-t pt-4 text-muted-foreground text-sm @2xl/estimator:flex">
            {config.services.map((service) => (
              <li className="truncate" key={service.id}>
                {service.name}
              </li>
            ))}
          </ul>
          <ArrowRightIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-(--ease-out-quint) group-hover:translate-x-0.5 group-hover:text-foreground @2xl/estimator:absolute @2xl/estimator:top-6 @2xl/estimator:right-5"
          />
        </button>
      ))}
    </div>
  );
}

/**
 * The first screen: a warm headline, "What can we help with?", and the
 * company's trades (when it has several) or the services of its one trade.
 */
export function StartStep({ flow, catalog }: { flow: EstimatorFlowModel; catalog: Catalog | undefined }): ReactElement {
  const { embedded } = useEstimatorContext();
  const rootRef = useRevealOnMove(flow.nav);
  const headingRef = useFocusHeading(flow.nav);
  const titleId = useId();
  const config = flow.startConfig;
  const several = flow.configs.length > 1;

  const headline = config?.headline ?? "Get a real price for your project";
  const intro =
    config?.intro ??
    "Pick what you need, answer a few quick questions and watch your price build as you go. No phone call needed — we confirm everything with a free visit.";

  return (
    <div className={cn("flex flex-col gap-10", embedded ? "pb-6" : "pb-4", scrollMarginClass(embedded))} ref={rootRef}>
      <div className="flex max-w-2xl flex-col gap-4">
        {several && config && (
          <Button
            className="-ms-2.5 self-start text-muted-foreground hover:text-foreground"
            onClick={() => flow.chooseModule(undefined)}
            variant="ghost"
          >
            <ArrowLeftIcon aria-hidden="true" />
            All services
          </Button>
        )}
        <p className="inline-flex items-center gap-2 font-medium text-muted-foreground text-sm">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-tenant" />
          Free online estimate
        </p>
        <h1 className={HEADLINE} ref={headingRef} tabIndex={-1}>
          {headline}
        </h1>
        <p className="text-pretty text-base text-muted-foreground leading-7">{intro}</p>
        <Reassurance />
      </div>

      <section aria-labelledby={titleId} className="flex flex-col gap-4">
        <h2 className="font-semibold text-lg leading-7 tracking-tight" id={titleId}>
          What can we help with?
        </h2>
        {config ? (
          <ServiceList config={config} onChoose={(service) => flow.chooseService(config, service)} />
        ) : (
          <IndustryList catalog={catalog} configs={flow.configs} onChoose={(moduleId) => flow.chooseModule(moduleId)} />
        )}
      </section>
    </div>
  );
}

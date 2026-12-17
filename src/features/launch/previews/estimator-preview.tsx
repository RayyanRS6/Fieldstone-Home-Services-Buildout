import { CheckIcon } from "lucide-react";
import { useInView, useReducedMotion } from "motion/react";
import { type CSSProperties, type ReactElement, useEffect, useMemo, useRef, useState } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { NumberTicker } from "@/components/shared/number-ticker";
import { describeEffect, evaluateCalculator } from "@/lib/calculator";
import type { Catalog } from "@/lib/catalog";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useCatalog, useCurrentCompany } from "@/store";
import type { CalcService, CalcSingleQuestion, CalculatorConfig } from "@/types";
import { PreviewWindow } from "./preview-window";

const MAX_OPTIONS = 3;
/** How long each answer stays picked while the preview plays itself. */
const CYCLE_MS = 2600;

interface EstimatorDemo {
  calculator: CalculatorConfig;
  service: CalcService;
  question: CalcSingleQuestion;
}

/**
 * The opening question of a service on the company's public page — published
 * calculators only, popular services first, preferring one whose first two
 * answers price differently, so the price moves on the preview's first step
 * (Peak's leak repair opens with two "Included" answers; its bathroom remodel
 * does not). Only a first question counts, so the running price really is the
 * price after that one answer.
 */
function pickDemo(catalog: Catalog): EstimatorDemo | undefined {
  let fallback: EstimatorDemo | undefined;
  for (const calculator of catalog.calculators.filter((config) => config.published)) {
    const services = [...calculator.services].sort((a, b) => Number(b.popular ?? false) - Number(a.popular ?? false));
    for (const service of services) {
      const first = service.questions.find((question) => question.id === service.firstQuestionId);
      if (first?.type !== "single" || first.options.length < 2) continue;
      const demo = { calculator, service, question: first };
      const [a, b] = first.options
        .slice(0, 2)
        .map((option) => evaluateCalculator(service, { [first.id]: option.id }, 0).total);
      if (a !== b) return demo;
      fallback ??= demo;
    }
  }
  return fallback;
}

const formatPrice = (value: number): string => money(value);

/**
 * The customer estimator in the company's own colours: one option-card
 * question and the running price. While it is on screen it answers itself,
 * one option after another, so the price visibly builds.
 */
export function EstimatorPreview(): ReactElement {
  const company = useCurrentCompany();
  const catalog = useCatalog();
  // A suspended account's page takes no requests (see the estimator page), so there is nothing to play.
  const suspended = company.status === "suspended";
  const demo = useMemo(() => (suspended ? undefined : pickDemo(catalog)), [catalog, suspended]);

  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { amount: 0.6 });
  const reduceMotion = useReducedMotion();
  const [turn, setTurn] = useState(0);

  const options = useMemo(() => demo?.question.options.slice(0, MAX_OPTIONS) ?? [], [demo]);
  const playing = inView && !reduceMotion && options.length > 1;

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => setTurn((value) => value + 1), CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [playing]);

  const selected = options.length > 0 ? options[turn % options.length] : undefined;
  const total =
    demo && selected
      ? evaluateCalculator(demo.service, { [demo.question.id]: selected.id }, demo.calculator.rangePct).total
      : 0;

  return (
    <PreviewWindow
      meta="Get an estimate"
      style={{ "--tenant": company.brandColor } as CSSProperties}
      title={
        <span className="flex items-center gap-1.5">
          <CompanyAvatar className="size-4 rounded-[0.3rem] text-[0.4375rem]" company={company} size="sm" />
          <span className="truncate">{company.name}</span>
        </span>
      }
    >
      <div className="flex flex-col gap-2.5 p-3" ref={rootRef}>
        {demo && selected ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[0.625rem] text-muted-foreground">{demo.service.name}</p>
                <p className="mt-0.5 line-clamp-2 font-medium text-xs leading-snug">{demo.question.title}</p>
              </div>
              <div className="shrink-0 text-end">
                <p className="text-[0.625rem] text-muted-foreground">Your estimate</p>
                <NumberTicker
                  className="font-semibold text-base text-tenant tracking-tight"
                  format={formatPrice}
                  value={total}
                />
              </div>
            </div>
            <ul className="flex flex-col gap-1.5">
              {options.map((option) => {
                const active = option.id === selected.id;
                return (
                  <li
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[0.6875rem] transition-[background-color,border-color] duration-300 ease-(--ease-out-quint)",
                      active ? "border-tenant bg-tenant/8 dark:bg-tenant/16" : "bg-card",
                    )}
                    key={option.id}
                  >
                    <span
                      className={cn(
                        "flex size-3 shrink-0 items-center justify-center rounded-full border transition-colors duration-300",
                        active && "border-tenant bg-tenant text-white",
                      )}
                    >
                      {active && <CheckIcon className="size-2" strokeWidth={3.5} />}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{option.label}</span>
                    <span className="shrink-0 text-muted-foreground nums">
                      {option.price ? describeEffect(option.price, demo.service) : "Included"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="text-pretty py-6 text-center text-muted-foreground text-xs">
            {suspended
              ? "Online estimates are paused while this account is suspended."
              : "Publish a price calculator to preview it here."}
          </p>
        )}
      </div>
    </PreviewWindow>
  );
}

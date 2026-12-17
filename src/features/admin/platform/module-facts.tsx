import type { ReactElement } from "react";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ModuleNumbers } from "./selectors";

interface Fact {
  key: keyof ModuleNumbers;
  label: string;
}

const FACTS: Fact[] = [
  { key: "categories", label: "Service categories" },
  { key: "jobTypes", label: "Job types" },
  { key: "templates", label: "Estimate templates" },
  { key: "calculatorServices", label: "Calculator services" },
  { key: "workflowStages", label: "Workflow stages" },
];

const MORE_FACTS: Fact[] = [
  { key: "priceBookItems", label: "Price-book items" },
  { key: "checklistItems", label: "Technician checklist steps" },
];

/**
 * A module's catalog in numbers: a quiet label / value list. What a
 * coming-soon module does not have yet reads "—", never 0.
 */
export function ModuleFacts({
  numbers,
  extended = false,
  className,
}: {
  numbers: ModuleNumbers;
  /** Add the price book and checklist counts. */
  extended?: boolean;
  className?: string;
}): ReactElement {
  const facts = extended ? [...FACTS, ...MORE_FACTS] : FACTS;
  return (
    <dl className={cn("flex flex-col gap-1.5 text-sm", className)}>
      {facts.map((fact) => {
        const value = numbers[fact.key];
        return (
          <div className="flex items-baseline justify-between gap-3" key={fact.key}>
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className={cn("nums font-medium", value === 0 && "text-muted-foreground")}>
              {value === 0 ? "—" : number(value)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

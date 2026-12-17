import { CornerDownRightIcon, CornerRightDownIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Badge } from "@/components/ui/badge";
import { questionLabel } from "@/lib/calculator";
import { cn } from "@/lib/utils";
import { answerKind, type FlowOption, type FlowPath, type FlowStep } from "./flow";

function Effect({ effect }: { effect?: string }): ReactElement {
  return effect ? (
    <span className="nums shrink-0 font-medium text-sm">{effect}</span>
  ) : (
    <span className="shrink-0 text-muted-foreground text-xs">No change</span>
  );
}

function OptionRow({ item }: { item: FlowOption }): ReactElement {
  const { option, effect, branch } = item;
  return (
    <li className="flex flex-col">
      <div className="flex items-baseline justify-between gap-4 py-1">
        <span className="min-w-0 text-pretty text-sm">
          {option.label}
          {option.badge && (
            <Badge className="ms-2 align-middle font-normal" size="sm" variant="outline">
              {option.badge}
            </Badge>
          )}
        </span>
        <Effect effect={effect} />
      </div>
      {branch && (
        <div className="mt-1 mb-2 ms-1 flex flex-col gap-3 border-s-2 border-dashed ps-4" data-testid="flow-branch">
          <p className="flex items-center gap-1.5 font-medium text-muted-foreground text-xs">
            <CornerDownRightIcon aria-hidden="true" className="size-3.5" />
            If “{option.label}”
            {branch.steps.length === 0 && branch.rejoins && <> → skips to “{questionLabel(branch.rejoins)}”</>}
          </p>
          {branch.steps.length > 0 && <PathList nested path={branch} />}
        </div>
      )}
    </li>
  );
}

function StepItem({ step, index, nested }: { step: FlowStep; index: number; nested: boolean }): ReactElement {
  const { question, rate, options } = step;
  return (
    <li className="flex gap-3">
      <span
        className={cn(
          "nums flex shrink-0 items-center justify-center rounded-full font-medium text-xs",
          nested ? "size-5 bg-muted text-muted-foreground" : "size-6 border bg-card",
        )}
      >
        {nested ? String.fromCharCode(97 + index) : index + 1}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <h4 className="font-medium text-sm">{questionLabel(question)}</h4>
          <span className="text-muted-foreground text-xs">{answerKind(question)}</span>
        </div>
        <p className="-mt-1 text-pretty text-muted-foreground text-xs">{question.title}</p>
        {question.type === "number" ? (
          <div className="flex items-baseline justify-between gap-4 py-1 text-sm">
            <span className="text-muted-foreground">
              Starts at {question.defaultValue.toLocaleString("en-US")} {question.unit}
            </span>
            <Effect effect={rate} />
          </div>
        ) : (
          <ul className="flex flex-col">
            {options.map((item) => (
              <OptionRow item={item} key={item.option.id} />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

function PathList({ path, nested = false }: { path: FlowPath; nested?: boolean }): ReactElement {
  return (
    <>
      <ol className={cn("flex flex-col", nested ? "gap-4" : "gap-6")}>
        {path.steps.map((step, index) => (
          <StepItem index={index} key={step.question.id} nested={nested} step={step} />
        ))}
      </ol>
      {nested && path.rejoins && (
        <p className="flex items-center gap-1.5 text-muted-foreground text-xs">
          <CornerRightDownIcon aria-hidden="true" className="size-3.5" />
          Then continues at “{questionLabel(path.rejoins)}”
        </p>
      )}
    </>
  );
}

/** The question flow read-only: every question, its options and their price effects, with branches indented. */
export function CalculatorOutline({ flow }: { flow: FlowPath }): ReactElement {
  return <PathList path={flow} />;
}

import type { ReactElement } from "react";
import { cn } from "@/lib/utils";

/** What happens after the customer sends their estimate — the same three steps everywhere. */
function nextSteps(companyName: string): { title: string; body: string }[] {
  return [
    {
      title: "We review your estimate",
      body: `Someone at ${companyName} looks over your answers, usually within one business day.`,
    },
    {
      title: "A quick call or a free visit",
      body: "We confirm the details by phone or on site — whichever suits you. No cost, no pressure.",
    },
    {
      title: "Your firm quote",
      body: "You get a written, fixed price before any work starts. No surprises on the bill.",
    },
  ];
}

/** The three steps as a numbered list with a hairline running through the numbers. */
export function NextSteps({ companyName, className }: { companyName: string; className?: string }): ReactElement {
  const steps = nextSteps(companyName);
  return (
    <ol className={cn("flex flex-col", className)}>
      {steps.map((step, index) => (
        <li className="relative flex gap-3.5 pb-5 last:pb-0" key={step.title}>
          {index < steps.length - 1 && (
            <span aria-hidden="true" className="absolute top-8 bottom-1 left-3.5 w-px -translate-x-1/2 bg-border" />
          )}
          <span
            aria-hidden="true"
            className="nums grid size-7 shrink-0 place-items-center rounded-full border bg-background font-semibold text-xs dark:bg-input/32"
          >
            {index + 1}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5 pt-0.5">
            <p className="font-medium text-sm leading-5">{step.title}</p>
            <p className="text-pretty text-muted-foreground text-sm leading-5">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

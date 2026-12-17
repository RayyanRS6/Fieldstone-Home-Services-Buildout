import { CircleDotIcon, HashIcon, ListChecksIcon, type LucideIcon, ReceiptTextIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ExampleLine } from "./lib/examples";
import type { QuestionType } from "./lib/ops";

export const QUESTION_TYPES: Record<QuestionType, { label: string; icon: LucideIcon; hint: string }> = {
  single: { label: "Single choice", icon: CircleDotIcon, hint: "Pick one answer — answers can branch" },
  multi: { label: "Multiple choice", icon: ListChecksIcon, hint: "Pick any number — add-ons and extras" },
  number: { label: "Number", icon: HashIcon, hint: "A quantity — square feet, rooms, fixtures" },
};

export const QUESTION_TYPE_ORDER: QuestionType[] = ["single", "multi", "number"];

/** "1", "2", "1a" — a question's place in the flow. Branch steps read lighter. */
export function StepBadge({ step, className }: { step: string | undefined; className?: string }): ReactElement {
  const branch = step !== undefined && /[a-z]/.test(step);
  return (
    <span
      className={cn(
        "nums inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md px-1 font-semibold text-xs",
        step === undefined
          ? "bg-warning/8 text-warning-foreground dark:bg-warning/16"
          : branch
            ? "border border-dashed bg-background text-muted-foreground"
            : "bg-foreground text-background",
        className,
      )}
    >
      {step ?? "–"}
    </span>
  );
}

/** How an answer will read once listed: the "On the estimate" example beside the fields that decide it. */
export function LineExample({ line, caption = "On the estimate", className }: { line: ExampleLine | undefined; caption?: ReactNode; className?: string }): ReactElement {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 rounded-lg bg-muted/64 px-3 py-2 dark:bg-muted/40", className)}>
      <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
        <ReceiptTextIcon aria-hidden="true" className="size-3.5" />
        {caption}
      </span>
      {line && line.amount !== 0 ? (
        <span className="flex min-w-0 items-baseline justify-between gap-3 text-[13px] leading-5">
          <span className="min-w-0 text-pretty">
            {line.label}
            {line.detail && <span className="block text-muted-foreground text-xs">{line.detail}</span>}
          </span>
          <span className="nums shrink-0 font-medium">{money(line.amount)}</span>
        </span>
      ) : (
        <span className="text-[13px] text-muted-foreground leading-5">
          {line ? (
            <>
              <span className="text-foreground">{line.label}</span> is left off the estimate — it doesn’t change the price.
            </>
          ) : (
            "Nothing yet — add an option."
          )}
        </span>
      )}
    </div>
  );
}

export interface IconActionProps extends Omit<ButtonProps, "children" | "aria-label"> {
  label: string;
  icon: LucideIcon;
}

/** An icon-only button with its name as tooltip and accessible label. */
export function IconAction({ label, icon: Icon, variant = "ghost", size = "icon-sm", ...props }: IconActionProps): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-label={label} size={size} variant={variant} {...props} />}>
        <Icon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

import { CornerDownRightIcon, FilterIcon, HourglassIcon, type LucideIcon, SquareIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { ToneBadge } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";
import type { Automation, AutomationStep } from "@/types";
import { lifecycleNodeOf, NODE_BY_ID, triggerCondition, triggerOrigin } from "./lifecycle";
import { STEP_META, splitEmail } from "./meta";
import { MergeText } from "./merge-text";

export interface StepFlowProps {
  automation: Automation;
  /** Who the customer sees as the sender: the company. */
  senderName: string;
}

/**
 * The workflow as GoHighLevel runs it: the trigger, then each step on a rail —
 * messages previewed as the customer gets them, waits as slim dashed stretches
 * and conditions as a branch.
 */
export function StepFlow({ automation, senderName }: StepFlowProps): ReactElement {
  const node = NODE_BY_ID[lifecycleNodeOf(automation.trigger)];
  const origin = triggerOrigin(automation.trigger.type);
  const condition = triggerCondition(automation.trigger);
  // Waits are the gaps between steps, so only the other steps are numbered.
  const numbers = new Map<string, number>();
  for (const step of automation.steps) if (step.type !== "wait") numbers.set(step.id, numbers.size + 1);

  return (
    <ol aria-label="Workflow steps" className="flex flex-col">
      <FlowNode eyebrow="Trigger" icon={node.icon} title={automation.trigger.label} trigger>
        <p className="text-pretty text-muted-foreground text-xs leading-4">{origin.source}</p>
        {condition && (
          <p className="mt-1.5 flex items-start gap-1.5 text-foreground text-xs leading-4">
            <FilterIcon aria-hidden="true" className="mt-px size-3.5 shrink-0 text-muted-foreground" />
            {condition}
          </p>
        )}
        <ToneBadge className="mt-2.5" size="sm" tone={origin.timed ? "neutral" : "info"}>
          {origin.timed ? "Timed in GoHighLevel" : "Sent the moment it happens"}
        </ToneBadge>
      </FlowNode>
      {automation.steps.map((step) =>
        step.type === "wait" ? (
          <WaitNode key={step.id} step={step} />
        ) : (
          <FlowNode
            eyebrow={`Step ${numbers.get(step.id) ?? ""} · ${STEP_META[step.type].label}`}
            icon={STEP_META[step.type].icon}
            key={step.id}
            title={step.label}
          >
            <StepPreview senderName={senderName} step={step} />
          </FlowNode>
        ),
      )}
      <li className="flex items-center gap-3">
        <span aria-hidden="true" className="flex w-8 shrink-0 justify-center">
          <span className="size-2 rounded-full bg-faint" />
        </span>
        <span className="text-muted-foreground text-xs">Workflow ends</span>
      </li>
    </ol>
  );
}

/** A node on the rail: icon, a small eyebrow, the step's name and what it does. */
function FlowNode({
  icon: Icon,
  eyebrow,
  title,
  trigger = false,
  children,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  trigger?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <li className="relative flex gap-3 pb-5">
      {/* The rail runs from under this node's icon to the top of whatever comes next. */}
      <span aria-hidden="true" className="absolute top-9 bottom-1 left-4 w-px -translate-x-1/2 bg-border" />
      <span
        aria-hidden="true"
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full border",
          trigger ? "border-foreground bg-foreground text-background" : "bg-popover text-muted-foreground",
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 pt-px">
        <p className="text-muted-foreground text-xs leading-4">{eyebrow}</p>
        <p className="mt-0.5 text-pretty font-medium text-sm leading-5">{title}</p>
        <div className="mt-2">{children}</div>
      </div>
    </li>
  );
}

/** A wait is a stretch of the rail, not a step: dashed, with its duration beside it. */
function WaitNode({ step }: { step: AutomationStep }): ReactElement {
  return (
    <li className="relative -mt-1 flex min-h-11 items-center gap-3 pb-4">
      <span aria-hidden="true" className="absolute top-0 bottom-1 left-4 -translate-x-1/2 border-l border-dashed" />
      <span aria-hidden="true" className="relative flex w-8 shrink-0 justify-center">
        <span className="flex size-5 items-center justify-center rounded-full bg-popover text-muted-foreground">
          <HourglassIcon className="size-3" />
        </span>
      </span>
      <span className="font-medium text-muted-foreground text-xs">{step.label}</span>
    </li>
  );
}

function StepPreview({ step, senderName }: { step: AutomationStep; senderName: string }): ReactElement {
  switch (step.type) {
    case "sms":
      return (
        // An incoming bubble: the text as it lands on the customer's phone.
        <div className="max-w-[24rem] rounded-2xl rounded-tl-md bg-muted px-3.5 py-2.5 text-[13px] leading-5">
          <MergeText text={step.detail} />
        </div>
      );
    case "email": {
      const { subject, body } = splitEmail(step.detail);
      return (
        <div className="max-w-[26rem] overflow-hidden rounded-xl border bg-background">
          <div className="flex flex-col gap-0.5 border-b px-3.5 py-2 text-muted-foreground text-xs leading-4">
            <span className="truncate">
              <span className="text-foreground">{senderName}</span>
            </span>
            <span className="truncate">
              To <MergeText text="{{contact.email}}" />
            </span>
          </div>
          <div className="px-3.5 py-2.5 text-[13px] leading-5">
            {subject && (
              <p className="font-medium">
                <MergeText text={subject} />
              </p>
            )}
            {body && (
              <p className={cn("text-muted-foreground", subject && "mt-1")}>
                <MergeText text={body} />
              </p>
            )}
          </div>
        </div>
      );
    }
    case "task":
      return (
        <div className="flex max-w-[26rem] items-start gap-2.5 rounded-xl border border-dashed px-3.5 py-2.5 text-[13px] leading-5">
          <SquareIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <MergeText text={step.detail} />
            <span className="mt-0.5 block text-muted-foreground text-xs leading-4">
              Created in GoHighLevel for the contact’s owner
            </span>
          </span>
        </div>
      );
    case "tag":
      return (
        <p className="flex flex-wrap items-center gap-1.5 text-muted-foreground text-xs">
          <span className="rounded-md border bg-background px-1.5 py-0.5 font-mono text-foreground">{step.detail}</span>
          added to the contact
        </p>
      );
    case "condition":
      return (
        <div className="flex flex-col gap-1.5 text-[13px] leading-5">
          <p className="text-muted-foreground">{step.detail}</p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1">
              <CornerDownRightIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
              Yes: carry on
            </span>
            <span className="text-muted-foreground">No: the workflow ends here</span>
          </p>
        </div>
      );
    case "notify_team":
      return (
        <div className="max-w-[26rem] rounded-xl bg-muted/64 px-3.5 py-2.5 text-[13px] leading-5">
          <span className="block text-muted-foreground text-xs leading-4">To the team · app notification and text</span>
          <MergeText className="mt-1 block" text={step.detail} />
        </div>
      );
    case "wait":
      return <span className="text-muted-foreground text-xs">{step.detail}</span>;
  }
}

import type { ReactElement } from "react";
import { ToneDot } from "@/components/shared/status-badge";
import type { Tone } from "@/data/labels";
import { dateTime, fullDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Customer, Estimate, Job, TeamMember } from "@/types";
import { deliveredTo, shortName } from "../lib/delivery";

interface Step {
  key: string;
  label: string;
  done: boolean;
  /** When it happened. */
  at?: string;
  /** Print `at` as a day, not a moment (a deadline). */
  dateOnly?: boolean;
  detail?: string;
  tone: Tone;
}

/**
 * Created → Sent → Viewed → Accepted / Declined / Expired (→ Job). Steps not
 * reached yet say what is being waited on; a decision made without a
 * recorded view skips the view.
 */
function timeline(estimate: Estimate, customer: Customer | undefined, creator: TeamMember | undefined, job: Job | undefined): Step[] {
  const who = shortName(customer);
  const steps: Step[] = [
    {
      key: "created",
      label: "Created",
      done: true,
      at: estimate.createdAt,
      detail:
        estimate.origin === "calculator"
          ? `Built by ${who} in the price calculator`
          : creator
            ? `By ${creator.name}`
            : undefined,
      tone: "neutral",
    },
    {
      key: "sent",
      label: "Sent",
      done: estimate.sentAt !== undefined,
      at: estimate.sentAt,
      detail: estimate.sentAt ? deliveredTo(customer) : "Not sent yet",
      tone: "info",
    },
  ];

  const decided = estimate.status === "accepted" || estimate.status === "declined";
  if (estimate.viewedAt || !decided) {
    steps.push({
      key: "viewed",
      label: "Viewed",
      done: estimate.viewedAt !== undefined,
      at: estimate.viewedAt,
      detail: estimate.viewedAt
        ? `Opened by ${who}`
        : estimate.sentAt && estimate.status !== "expired"
          ? `Waiting for ${who} to open it`
          : undefined,
      tone: "warning",
    });
  }

  if (estimate.status === "accepted" || estimate.status === "declined") {
    steps.push({
      key: "decision",
      label: estimate.status === "accepted" ? "Accepted" : "Declined",
      done: true,
      at: estimate.decidedAt,
      tone: estimate.status === "accepted" ? "success" : "error",
    });
  } else if (estimate.status === "expired") {
    steps.push({
      key: "decision",
      label: "Expired",
      done: true,
      at: estimate.validUntil,
      dateOnly: true,
      detail: "No decision before the deadline",
      tone: "neutral",
    });
  } else {
    steps.push({
      key: "decision",
      label: "Accepted or declined",
      done: false,
      detail: `Valid until ${fullDate(estimate.validUntil)}`,
      tone: "success",
    });
  }

  if (job) {
    steps.push({
      key: "job",
      label: `Job ${job.number} created`,
      done: true,
      detail: `Scheduled to start ${fullDate(job.scheduledStart)}`,
      tone: "success",
    });
  }
  return steps;
}

export interface StatusTimelineProps {
  estimate: Estimate;
  customer: Customer | undefined;
  creator: TeamMember | undefined;
  job: Job | undefined;
}

export function StatusTimeline({ estimate, customer, creator, job }: StatusTimelineProps): ReactElement {
  const steps = timeline(estimate, customer, creator, job);
  return (
    <ol className="flex flex-col">
      {steps.map((step, index) => {
        const { done } = step;
        const last = index === steps.length - 1;
        return (
          <li className="relative flex gap-3 pb-4 last:pb-0" key={step.key}>
            {!last && (
              <span
                aria-hidden="true"
                className={cn("absolute top-5 bottom-0 left-[7px] w-px", done ? "bg-border" : "border-l border-dashed")}
              />
            )}
            <span aria-hidden="true" className="relative mt-[3px] flex size-[15px] shrink-0 items-center justify-center">
              {done ? (
                <span className="flex size-[15px] items-center justify-center rounded-full bg-background ring-1 ring-border">
                  <ToneDot className="size-[7px]" tone={step.tone} />
                </span>
              ) : (
                <span className="size-[11px] rounded-full border border-muted-foreground/40 border-dashed bg-background" />
              )}
            </span>
            <div className="flex min-w-0 flex-col">
              <span className={cn("font-medium text-sm leading-5", !done && "text-muted-foreground")}>
                {step.label}
                {!done && <span className="sr-only"> (not yet)</span>}
              </span>
              {step.at && (
                <time className="nums text-muted-foreground text-xs leading-5" dateTime={step.at}>
                  {step.dateOnly ? fullDate(step.at) : dateTime(step.at)}
                </time>
              )}
              {step.detail && <span className="text-pretty text-muted-foreground text-xs leading-5">{step.detail}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

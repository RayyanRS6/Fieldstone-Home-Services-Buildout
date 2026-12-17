import { CircleAlertIcon, CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactElement } from "react";
import { NumberTicker } from "@/components/shared/number-ticker";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { money, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useServiceEditor } from "./editor-context";
import type { FlowIssue } from "./lib/health";

export interface FlowHealthProps {
  issues: readonly FlowIssue[];
  bounds: { min: number; max: number };
}

/** The live check of the service being edited, and the price range customers will see. */
export function FlowHealth({ issues, bounds }: FlowHealthProps): ReactElement {
  const { layout, reveal } = useServiceEditor();
  const errors = issues.filter((issue) => issue.tone === "error").length;

  return (
    <SectionCard
      action={
        issues.length === 0 ? (
          <ToneBadge dot tone="success">
            Looks good
          </ToneBadge>
        ) : (
          <ToneBadge dot tone={errors > 0 ? "error" : "warning"}>
            {plural(issues.length, "thing", "things")} to check
          </ToneBadge>
        )
      }
      description="Checked live as you edit."
      footer={
        <p className="text-pretty">
          Customers will see estimates{" "}
          {bounds.min === bounds.max ? (
            <>
              of about <NumberTicker className="font-medium text-foreground" format={money} value={bounds.min} />
            </>
          ) : (
            <>
              from <NumberTicker className="font-medium text-foreground" format={money} value={bounds.min} /> to{" "}
              <NumberTicker className="font-medium text-foreground" format={money} value={bounds.max} />
            </>
          )}{" "}
          for this service.
        </p>
      }
      title="Flow check"
    >
      {issues.length === 0 ? (
        <p className="flex items-start gap-2 text-sm">
          <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
          <span className="text-pretty">
            Flow looks good — every answer leads somewhere, nothing is left unreachable and every price can be reached.
          </span>
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {issues.map((issue) => {
            const Icon = issue.tone === "error" ? CircleAlertIcon : TriangleAlertIcon;
            const step = issue.questionId ? layout.steps.get(issue.questionId) : undefined;
            return (
              <li className="flex min-w-0 items-start gap-2.5" key={issue.id}>
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    issue.tone === "error" ? "text-destructive-foreground" : "text-warning-foreground",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-pretty text-[13px] font-medium leading-5">{issue.title}</p>
                  {issue.detail && <p className="text-pretty text-muted-foreground text-xs leading-5">{issue.detail}</p>}
                </div>
                {issue.questionId && (
                  <Button
                    className="-me-2 shrink-0"
                    onClick={() => issue.questionId && reveal(issue.questionId)}
                    size="xs"
                    variant="ghost"
                  >
                    Go to{step ? ` ${step}` : ""}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

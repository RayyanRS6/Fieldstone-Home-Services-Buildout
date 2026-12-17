import { ArrowLeftRightIcon, CopyIcon, FileTextIcon, KanbanIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useId } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { GhlChip } from "@/components/shared/ghl";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STAGE_BY_ID } from "@/data/pipeline";
import { useCurrentCompany, useWorkspaceSlice } from "@/store";
import type { ModuleId } from "@/types";
import { copyText } from "./lib/copy";
import { embedSnippet, estimatorUrl } from "./lib/stats";

function Step({ index, icon, title, children }: { index: number; icon: ReactNode; title: ReactNode; children: ReactNode }): ReactElement {
  return (
    <li className="relative flex min-w-0 gap-3 pb-4 last:pb-0">
      {/* The thread between the steps. */}
      <span aria-hidden="true" className="absolute start-3.5 top-8 bottom-0 w-px bg-border in-[li:last-child]:hidden" />
      <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground [&_svg]:size-3.5">
        {icon}
        <span className="sr-only">Step {index}</span>
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="font-medium text-[13px] leading-5">{title}</p>
        <p className="text-pretty text-muted-foreground text-xs leading-5">{children}</p>
      </div>
    </li>
  );
}

/** Where the calculator lives and what a submission sets in motion. */
export function ShareCard({ moduleId, single }: { moduleId: ModuleId; single: boolean }): ReactElement {
  const company = useCurrentCompany();
  const automations = useWorkspaceSlice("automations");
  const id = useId();
  const url = estimatorUrl(company.slug, single ? undefined : moduleId);
  const snippet = embedSnippet(url, company.name);
  const instantReply = automations.find((automation) => automation.trigger.type === "lead_created");
  const ghl = company.ghl.status;

  return (
    <SectionCard
      contentClassName="flex flex-col gap-5"
      description="Put it on your website, Google profile and social pages."
      title="Share your calculator"
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <label className="font-medium text-sm" htmlFor={`${id}link`}>
          Public link
        </label>
        <div className="flex min-w-0 gap-2">
          <Input
            className="min-w-0 flex-1 [&_input]:font-mono [&_input]:text-[13px]"
            id={`${id}link`}
            onFocus={(event) => event.currentTarget.select()}
            readOnly
            value={url}
          />
          <Button onClick={() => void copyText(url, "Link")} variant="outline">
            <CopyIcon aria-hidden="true" />
            Copy
          </Button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-sm" id={`${id}embed`}>
              Embed on your website
            </p>
            <p className="text-muted-foreground text-xs">Paste it where the calculator should appear.</p>
          </div>
          <Button className="shrink-0" onClick={() => void copyText(snippet, "Embed code")} size="sm" variant="outline">
            <CopyIcon aria-hidden="true" />
            Copy code
          </Button>
        </div>
        <pre
          aria-labelledby={`${id}embed`}
          className="overflow-x-auto rounded-xl bg-muted/64 px-3.5 py-3 font-mono text-[12px] text-muted-foreground leading-5 dark:bg-muted/40"
        >
          {snippet}
        </pre>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <h3 className="font-semibold text-sm">What happens when a customer submits</h3>
        <ol className="flex flex-col">
          <Step icon={<FileTextIcon />} index={1} title="An estimate and a contact are created">
            The estimate lists every answer and its price; the homeowner gets a copy and a reference number.
          </Step>
          <Step
            icon={<KanbanIcon />}
            index={2}
            title={
              <>
                The lead lands in{" "}
                <Link className="underline decoration-border underline-offset-3 hover:decoration-foreground" to={paths.app.pipeline}>
                  Pipeline › {STAGE_BY_ID.new.name}
                </Link>
              </>
            }
          >
            Filed under the service’s category, with the customer’s answers in the notes — and you get a notification.
          </Step>
          <Step
            icon={<ArrowLeftRightIcon />}
            index={3}
            title={
              <span className="inline-flex flex-wrap items-center gap-1.5">
                GoHighLevel gets the contact and opportunity
                {instantReply && <GhlChip>{instantReply.ghlWorkflowName}</GhlChip>}
              </span>
            }
          >
            {company.status === "suspended"
              ? "Paused while the workspace is suspended: the estimate page takes no requests until it’s reactivated."
              : ghl === "pending"
                ? "Once GoHighLevel is connected, every submission syncs and the instant reply goes out within a minute."
                : ghl === "disconnected"
                  ? "GoHighLevel is disconnected — submissions are queued and sync as soon as it reconnects."
                  : instantReply && !instantReply.enabled
                    ? (
                        <>
                          The instant reply is off, so nobody is texted automatically.{" "}
                          <Link className="text-foreground underline decoration-border underline-offset-3 hover:decoration-foreground" to={paths.app.automations}>
                            Turn it on in Automations
                          </Link>
                        </>
                      )
                    : "Its instant-reply workflow texts the homeowner within a minute and alerts your team."}
          </Step>
        </ol>
      </div>
    </SectionCard>
  );
}

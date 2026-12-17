import { isSameDay } from "date-fns";
import { ChevronDownIcon, PhoneIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { PersonAvatar } from "@/components/shared/person";
import { ToneBadge } from "@/components/shared/status-badge";
import { FieldTooltipPopup } from "@/components/shell/field-screen";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipTrigger } from "@/components/ui/tooltip";
import { ROLE } from "@/data/labels";
import { telHref } from "@/features/field/lib/links";
import { longDate } from "@/lib/format";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { Estimate, Job, TeamMember } from "@/types";
import { crewIds } from "./job-model";

const ICON_LINK =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring active:scale-92 active:bg-accent [&_svg]:size-5";

function CallLink({ phone, label }: { phone: string; label: string }): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<a aria-label={label} className={ICON_LINK} href={telHref(phone)} />}>
        <PhoneIcon aria-hidden="true" />
      </TooltipTrigger>
      <FieldTooltipPopup>{label}</FieldTooltipPopup>
    </Tooltip>
  );
}

function Block({ title, meta, children }: { title: string; meta?: ReactNode; children: ReactNode }): ReactElement {
  return (
    <div className="flex flex-col gap-2 border-t px-4 py-4 first:border-t-0">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold text-sm">{title}</h3>
        {meta && <span className="shrink-0 text-muted-foreground text-xs">{meta}</span>}
      </div>
      {children}
    </div>
  );
}

/** 2 → "2", 24.5 → "24.5" */
function quantity(qty: number): string {
  return qty.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** The work as quoted — names and quantities only: prices and margins stay in the office. */
function Scope({ estimate }: { estimate: Estimate | undefined }): ReactElement {
  if (!estimate) {
    return (
      <Block title="Scope">
        <p className="text-pretty text-muted-foreground text-sm leading-5">
          No estimate is linked to this job. Check the notes or ask dispatch for the details.
        </p>
      </Block>
    );
  }
  // The customer's own selections (calculator estimates) carry no meaningful quantity; discounts are pricing, not work.
  const fromCalculator = estimate.origin === "calculator";
  const lines = estimate.lineItems.filter((line) => line.unitPrice >= 0);
  return (
    <Block meta={<span className="font-mono">{estimate.number}</span>} title="Scope">
      {estimate.scope && <p className="text-pretty text-sm leading-5">{estimate.scope}</p>}
      {lines.length > 0 && (
        <ul className="flex flex-col">
          {lines.map((line) => (
            <li className="flex items-baseline gap-3 border-t border-dashed py-2 first:border-t-0" key={line.id}>
              <span className="min-w-0 flex-1 text-pretty text-sm leading-5">
                {line.name}
                {line.optional && <span className="text-muted-foreground"> · optional</span>}
              </span>
              {!fromCalculator && (
                <span className="nums shrink-0 text-muted-foreground text-sm">
                  {quantity(line.qty)} {line.unit}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function PersonLine({ member, badge, action }: { member: TeamMember; badge?: string; action?: ReactNode }): ReactElement {
  return (
    <li className="flex min-h-11 items-center gap-3">
      <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="md" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-sm leading-5">{member.name}</span>
          {badge && (
            <ToneBadge className="shrink-0" tone="neutral">
              {badge}
            </ToneBadge>
          )}
        </span>
        <span className="truncate text-muted-foreground text-xs leading-4">{member.title}</span>
      </span>
      {action}
    </li>
  );
}

/** The office contact for a crew: a dispatcher, else whoever runs the office. */
function dispatchContact(team: readonly TeamMember[]): TeamMember | undefined {
  return (
    team.find((m) => m.role === "dispatcher") ?? team.find((m) => m.role === "admin") ?? team.find((m) => m.role === "owner")
  );
}

function schedule(job: Job): string {
  const start = new Date(job.scheduledStart);
  const end = new Date(job.scheduledEnd);
  return isSameDay(start, end) ? longDate(start) : `${longDate(start)} – ${longDate(end)}`;
}

/** Scope, crew, dates and who to call at the office — folded away until needed. */
export function JobInfo({ job }: { job: Job }): ReactElement {
  const lookups = useLookups();
  const team = useWorkspaceSlice("team");
  const crew = useMemo(
    () => crewIds(job).flatMap((id) => lookups.member(id) ?? []),
    [job, lookups],
  );
  const dispatcher = dispatchContact(team);

  return (
    <Collapsible className="flex flex-col">
      <CollapsibleTrigger className="group/info -mx-1 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-2 text-left outline-none transition-colors duration-150 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/60">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold text-[15px] tracking-tight">Job info</span>
          <span className="truncate text-[13px] text-muted-foreground">Scope, crew, dates and dispatch</span>
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 ease-(--ease-out-quint) group-data-panel-open/info:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsiblePanel className="ease-(--ease-out-quint)">
        <div className="mt-2.5 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
          <Scope estimate={lookups.estimate(job.estimateId)} />
          <Block title="Crew">
            {crew.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {crew.map((member) => (
                  <PersonLine badge={member.id === job.leadTechId ? "Lead" : undefined} key={member.id} member={member} />
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">No crew assigned yet.</p>
            )}
          </Block>
          <Block title="Scheduled">
            <p className="nums text-sm leading-5">{schedule(job)}</p>
          </Block>
          {dispatcher && (
            <Block title="Dispatch">
              <ul>
                <PersonLine
                  action={dispatcher.phone ? <CallLink label={`Call ${dispatcher.name}`} phone={dispatcher.phone} /> : undefined}
                  badge={dispatcher.role === "dispatcher" ? undefined : ROLE[dispatcher.role].label}
                  member={dispatcher}
                />
              </ul>
            </Block>
          )}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
}

import { ChevronRightIcon } from "lucide-react";
import type { CSSProperties, ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleDot } from "@/components/shared/module-badge";
import { StageBadge, ToneBadge } from "@/components/shared/status-badge";
import { money, shortDate } from "@/lib/format";
import type { Customer, Lead } from "@/types";
import { dueInfo, isOpenLead } from "./lead-model";

/**
 * Where the lead stands: the stage badge, then when the next step is due with the step itself on a line of its own
 * (the whole row's width, so it reads in full on a phone) — or, after the stage, how the lead closed.
 */
function StatusLines({ lead, now }: { lead: Lead; now: Date }): ReactElement {
  if (!isOpenLead(lead) || !lead.nextAction) {
    const text = isOpenLead(lead)
      ? "No next step set"
      : lead.stage === "lost"
        ? (lead.lostReason ?? "No reason given")
        : `Won ${shortDate(lead.stageEnteredAt)}`;
    return (
      <span className="mt-1.5 flex min-w-0 items-center gap-2">
        <StageBadge className="shrink-0" stage={lead.stage} />
        <span className="min-w-0 truncate text-[13px] text-muted-foreground">{text}</span>
      </span>
    );
  }
  const due = dueInfo(lead.nextAction.dueAt, now);
  return (
    <>
      <span className="mt-1.5 flex min-w-0 items-center gap-1.5">
        <StageBadge className="shrink-0" stage={lead.stage} />
        <ToneBadge className="nums shrink-0" tone={due.tone}>
          {due.label}
        </ToneBadge>
      </span>
      <span className="mt-1 line-clamp-2 text-pretty text-[13px] text-muted-foreground leading-5">
        {lead.nextAction.label}
      </span>
    </>
  );
}

export interface LeadRowProps {
  lead: Lead;
  customer: Customer | undefined;
  /** Module dot before the name — only when the company has more than one trade. */
  showModule: boolean;
  now: Date;
  index: number;
}

/** One lead in the technician's list: who, what, how much, where it stands and what is due. */
export function LeadRow({ lead, customer, showModule, now, index }: LeadRowProps): ReactElement {
  return (
    <li className="group/row animate-enter" style={{ "--i": Math.min(index, 8) } as CSSProperties}>
      <Link
        className="flex w-full min-w-0 items-stretch ps-4 text-left outline-none transition-[background-color] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/60"
        to={paths.field.lead(lead.id)}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 border-t py-3 pe-3 group-first/row:border-t-0">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              {showModule && <ModuleDot moduleId={lead.moduleId} />}
              <span className="min-w-0 flex-1 truncate font-medium text-base leading-6">
                {customer?.name ?? "Unknown customer"}
              </span>
              <span className="nums shrink-0 font-medium text-[15px] leading-6">
                {lead.value > 0 ? money(lead.value) : <span className="text-muted-foreground">—</span>}
              </span>
            </span>
            <span className="truncate text-muted-foreground text-sm leading-5">{lead.title}</span>
            <StatusLines lead={lead} now={now} />
          </span>
          <ChevronRightIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground/64" />
        </span>
      </Link>
    </li>
  );
}

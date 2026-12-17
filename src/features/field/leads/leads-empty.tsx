import { SearchXIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import type { ReactElement } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { type LeadScope, STAGE_FILTER_LABEL, type StageFilter } from "./lead-model";

const BUTTON = "h-10 px-4 text-[15px] sm:h-10 sm:text-[15px]";

/** Why each stage filter can be empty, in the technician's terms. */
const STAGE_EMPTY: Record<Exclude<StageFilter, "open">, string> = {
  new: "Fresh leads from the website, the calculator and the phones land here first.",
  contacted: "Leads the office has spoken to and qualified wait here for a visit.",
  visit_scheduled: "Leads with a site visit booked — or done and waiting on an estimate.",
  estimate_sent: "Estimates out with the customer, waiting on a decision.",
  negotiation: "Leads where scope, price or timing is still being worked out.",
  closed: "Won and lost leads show up here once they close.",
};

export interface LeadsEmptyProps {
  scope: LeadScope;
  stage: StageFilter;
  query: string;
  /** The company has no leads at all yet. */
  noLeads: boolean;
  onClearQuery: () => void;
  onShowTeam: () => void;
  onShowOpen: () => void;
  onNewLead: () => void;
}

/** A designed empty state for every way the list can come up empty. */
export function LeadsEmpty({
  scope,
  stage,
  query,
  noLeads,
  onClearQuery,
  onShowTeam,
  onShowOpen,
  onNewLead,
}: LeadsEmptyProps): ReactElement {
  if (noLeads) {
    return (
      <EmptyState
        action={
          <Button className={BUTTON} onClick={onNewLead}>
            <UserPlusIcon aria-hidden="true" />
            New lead
          </Button>
        }
        description="Leads from the website, the price calculator and the office land here. Spotted a need on a job? Add it."
        icon={UsersIcon}
        title="No leads yet"
      />
    );
  }
  if (query.trim()) {
    return (
      <EmptyState
        action={
          <Button className={BUTTON} onClick={onClearQuery} variant="outline">
            Clear search
          </Button>
        }
        description="Try a last name, a street, or the kind of job."
        icon={SearchXIcon}
        title={`No leads match “${query.trim()}”`}
      />
    );
  }
  if (stage === "open" && scope === "mine") {
    return (
      <EmptyState
        action={
          <Button className={BUTTON} onClick={onShowTeam} variant="outline">
            See team leads
          </Button>
        }
        description="Leads you own or have a visit booked for show up here."
        icon={UsersIcon}
        title="Nothing on your plate"
      />
    );
  }
  if (stage === "open") {
    return (
      <EmptyState
        action={
          <Button className={BUTTON} onClick={onNewLead}>
            <UserPlusIcon aria-hidden="true" />
            New lead
          </Button>
        }
        description="Every lead is won or lost. New ones from the office and the website land here."
        icon={UsersIcon}
        title="No open leads"
      />
    );
  }
  return (
    <EmptyState
      action={
        <Button className={BUTTON} onClick={onShowOpen} variant="outline">
          Show all open
        </Button>
      }
      description={STAGE_EMPTY[stage]}
      icon={UsersIcon}
      title={
        stage === "closed"
          ? `No closed leads${scope === "mine" ? " of yours" : ""}`
          : `Nothing in ${STAGE_FILTER_LABEL[stage]}${scope === "mine" ? " for you" : ""}`
      }
    />
  );
}

import {
  CalendarPlusIcon,
  FilePlus2Icon,
  FileTextIcon,
  type LucideIcon,
  MessageSquareIcon,
  RotateCcwIcon,
  SearchXIcon,
  TrophyIcon,
} from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonAvatar } from "@/components/shared/person";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { useCrumb } from "@/components/shell/crumbs";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { number } from "@/lib/format";
import { useCurrentCompany, useEnabledModules, useLookups, useWorkspace } from "@/store";
import { useWorkspaceSelect } from "@/store/hooks";
import type { Company, Lead, SyncEvent } from "@/types";
import { buildLeadTimeline } from "../lib/timeline";
import { usePipelineCommands } from "../pipeline-commands";
import { CustomerTab } from "./customer-tab";
import { LeadSummary } from "./lead-summary";
import { OverviewTab } from "./overview-tab";
import { EstimateTab, VisitsTab } from "./work-tabs";

/** When GoHighLevel last confirmed this opportunity: its latest successful push, else the lead's last change. */
function lastSyncedAt(lead: Lead, events: readonly SyncEvent[], ghl: Company["ghl"]): string | undefined {
  const event = events.find((item) => item.status === "success" && item.recordId === lead.id);
  if (event) return event.at;
  if (ghl.status === "pending" || !ghl.lastSyncAt) return undefined;
  return Date.parse(lead.updatedAt) <= Date.parse(ghl.lastSyncAt) ? lead.updatedAt : ghl.lastSyncAt;
}

/**
 * A hand-off to another screen: icon-only in a narrow sheet (the tooltip names it), labelled from 32rem.
 * `iconOnly` keeps it an icon at every width — its tooltip and accessible name still say what it does.
 */
function FooterLink({
  to,
  icon: Icon,
  label,
  iconOnly = false,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  iconOnly?: boolean;
}): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-label={label} render={<Link to={to} />} variant="outline" />}>
        <Icon aria-hidden="true" />
        {!iconOnly && <span className="hidden @lg:inline">{label}</span>}
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

function SheetFooterActions({ lead }: { lead: Lead }): ReactElement {
  const commands = usePipelineCommands();
  return (
    // One row at every width: "Message" is always an icon, the other two hand-offs collapse to icons when the
    // sheet is narrow, and on a phone "Mark won" drops its trophy — so the row keeps the sheet's gutter.
    <div className="@container w-full">
      <div className="flex w-full items-center gap-2">
        <FooterLink iconOnly icon={MessageSquareIcon} label="Message" to={paths.app.inboxFor(lead.customerId)} />
        <FooterLink
          icon={CalendarPlusIcon}
          label="Schedule visit"
          to={paths.app.appointmentNew({ type: "site_visit", leadId: lead.id })}
        />
        {lead.estimateId ? (
          <FooterLink icon={FileTextIcon} label="Open estimate" to={paths.app.estimate(lead.estimateId)} />
        ) : (
          <FooterLink icon={FilePlus2Icon} label="Create estimate" to={paths.app.estimateFor({ leadId: lead.id })} />
        )}
        <span className="ms-auto flex items-center gap-2">
          {lead.stage !== "lost" && (
            <Button
              className="text-muted-foreground hover:text-foreground"
              data-testid="sheet-mark-lost"
              onClick={() => commands.markLost({ leadId: lead.id })}
              variant="ghost"
            >
              Mark lost
            </Button>
          )}
          {lead.stage === "lost" ? (
            <Button onClick={() => commands.moveLead(lead.id, "contacted")}>
              <RotateCcwIcon aria-hidden="true" />
              Reopen lead
            </Button>
          ) : (
            lead.stage !== "won" && (
              <Button data-testid="sheet-mark-won" onClick={() => commands.moveLead(lead.id, "won")}>
                <TrophyIcon aria-hidden="true" className="hidden @sm:block" />
                Mark won
              </Button>
            )
          )}
        </span>
      </div>
    </div>
  );
}

function LeadSheetBody({ lead }: { lead: Lead }): ReactElement {
  const ws = useWorkspace();
  const company = useCurrentCompany();
  const lookups = useLookups();
  const showModule = useEnabledModules().length > 1;
  const now = useNow(60_000);
  const customer = lookups.customer(lead.customerId);
  const customerName = customer?.name ?? "Unknown customer";

  const estimate = useMemo(
    () => lookups.estimate(lead.estimateId) ?? ws.estimates.find((item) => item.leadId === lead.id),
    [lookups, lead.estimateId, lead.id, ws.estimates],
  );
  const visits = useMemo(
    () =>
      ws.appointments
        .filter((appointment) => appointment.leadId === lead.id)
        .toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    [ws.appointments, lead.id],
  );
  const timeline = useMemo(
    () =>
      buildLeadTimeline({
        lead,
        customerName,
        activity: ws.activity,
        appointments: visits,
        estimate,
        member: lookups.member,
        now,
      }),
    [lead, customerName, ws.activity, visits, estimate, lookups.member, now],
  );
  const syncedAt = useMemo(() => lastSyncedAt(lead, ws.syncEvents, company.ghl), [lead, ws.syncEvents, company.ghl]);

  return (
    <>
      <LeadSummary lead={lead} now={now} syncedAt={syncedAt} />
      <Tabs className="gap-0" defaultValue="overview">
        {/* In the phone drawer the tabs outgrow the width: the strip runs into the drawer's gutter and fades there. */}
        <TabsList
          className="no-scrollbar -mx-1 w-[calc(100%+0.5rem)] justify-start overflow-x-auto border-b px-1 max-md:mask-fade-x max-md:-mx-5 max-md:w-[calc(100%+2.5rem)] max-md:px-5"
          variant="underline"
        >
          <TabsTab className="grow-0" value="overview">
            Overview
          </TabsTab>
          <TabsTab className="grow-0" value="customer">
            Customer
          </TabsTab>
          <TabsTab className="grow-0" value="timeline">
            Timeline
          </TabsTab>
          <TabsTab className="grow-0" value="estimate">
            Estimate
          </TabsTab>
          <TabsTab className="grow-0 gap-1.5" value="visits">
            Visits
            {visits.length > 0 && <span className="nums text-muted-foreground text-xs">{number(visits.length)}</span>}
          </TabsTab>
        </TabsList>
        <TabsPanel className="pt-5" value="overview">
          <OverviewTab lead={lead} showModule={showModule} />
        </TabsPanel>
        <TabsPanel className="pt-5" value="customer">
          <CustomerTab customer={customer} />
        </TabsPanel>
        <TabsPanel className="pt-5" value="timeline">
          <ActivityFeed dense items={timeline} />
        </TabsPanel>
        <TabsPanel className="pt-5" value="estimate">
          <EstimateTab estimate={estimate} lead={lead} />
        </TabsPanel>
        <TabsPanel className="pt-5" value="visits">
          <VisitsTab appointments={visits} lead={lead} />
        </TabsPanel>
      </Tabs>
    </>
  );
}

export interface LeadSheetProps {
  /** From the URL; undefined while no lead is open. */
  leadId: string | undefined;
  onClose: () => void;
}

/**
 * /app/pipeline/:leadId — the lead over the board: value, stage, owner, next
 * step, the customer, the story so far, the estimate and the visits.
 */
export function LeadSheet({ leadId, onClose }: LeadSheetProps): ReactElement {
  // Keeps showing the last lead while the sheet animates out after the URL has moved on.
  const [shownId, setShownId] = useState(leadId);
  if (leadId !== undefined && leadId !== shownId) setShownId(leadId);
  // Only this lead and its customer: a card moved on the board does not re-render the (closed) sheet.
  const lead = useWorkspaceSelect((ws) => (shownId ? ws.leads.find((item) => item.id === shownId) : undefined));
  const customerId = lead?.customerId;
  const customer = useWorkspaceSelect((ws) =>
    customerId ? ws.customers.find((item) => item.id === customerId) : undefined,
  );
  const open = leadId !== undefined;
  useCrumb(open ? (lead ? (customer?.name ?? "Lead") : "Lead not found") : undefined);

  return (
    <ResponsiveSheet
      className="flex flex-col gap-6"
      description={lead ? lead.title : "It may have been merged or removed in GoHighLevel."}
      footer={lead ? <SheetFooterActions lead={lead} /> : undefined}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      open={open}
      size="lg"
      title={
        lead ? (
          <span className="flex min-w-0 items-center gap-3">
            {customer && (
              // The name follows, so the initials would only be read twice.
              <span aria-hidden="true" className="inline-flex shrink-0">
                <PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} />
              </span>
            )}
            <span className="truncate">{customer?.name ?? "Unknown customer"}</span>
          </span>
        ) : (
          "Lead not found"
        )
      }
    >
      {lead ? (
        <LeadSheetBody key={lead.id} lead={lead} />
      ) : (
        <EmptyState
          action={
            <Button onClick={onClose} size="sm" variant="outline">
              Back to the pipeline
            </Button>
          }
          className="my-auto"
          description="The link may be old, or the lead was removed. Everything still open is on the board."
          icon={SearchXIcon}
          title="We couldn’t find this lead"
        />
      )}
    </ResponsiveSheet>
  );
}

import { PlusIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { linkParams } from "@/app/paths";
import { FilterChips, SearchInput } from "@/components/shared/toolbar";
import { FieldIconButton, FieldScreen } from "@/components/shell/field-screen";
import { useNow } from "@/components/shell/sync-clock";
import { QuickLeadSheet } from "@/features/field/today/quick-lead-sheet";
import { money, plural } from "@/lib/format";
import { useEnabledModules, useFieldMember, useLookups, useWorkspaceSlice } from "@/store";
import {
  inStageFilter,
  isOpenLead,
  type LeadScope,
  matchesQuery,
  myLeadIds,
  sortLeads,
  STAGE_FILTER_LABEL,
  STAGE_FILTERS,
  type StageFilter,
  urgencyLine,
} from "./lead-model";
import { LeadRow } from "./lead-row";
import { LeadsEmpty } from "./leads-empty";
import { ScopeSwitch } from "./scope-switch";

/**
 * My leads: the technician's own leads (or the whole team's), searchable and
 * filtered by stage, with what is due next on each — and a quick way to hand
 * the office a new one.
 */
export function LeadsScreen(): ReactElement {
  const leads = useWorkspaceSlice("leads");
  const appointments = useWorkspaceSlice("appointments");
  const lookups = useLookups();
  const member = useFieldMember();
  const now = new Date(useNow());
  const showModule = useEnabledModules().length > 1;
  const [scope, setScope] = useState<LeadScope>("mine");
  const [stage, setStage] = useState<StageFilter>("open");
  const [query, setQuery] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [params, setParams] = useSearchParams();

  // /field/leads?new=lead opens the new-lead sheet; closing it drops the parameter, so it opens once.
  const wantsNew = params.get(linkParams.new) === "lead";
  const sheetOpen = newOpen || wantsNew;
  const onSheetOpenChange = (open: boolean): void => {
    setNewOpen(open);
    if (open || !wantsNew) return;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(linkParams.new);
        return next;
      },
      { replace: true },
    );
  };

  const mine = useMemo(() => myLeadIds(leads, appointments, member.id), [leads, appointments, member.id]);

  const inScope = useMemo(
    () => (scope === "mine" ? leads.filter((lead) => mine.has(lead.id)) : leads),
    [leads, mine, scope],
  );
  const searched = useMemo(
    () => inScope.filter((lead) => matchesQuery(lead, lookups.customer(lead.customerId), query)),
    [inScope, lookups, query],
  );
  const visible = useMemo(() => sortLeads(searched.filter((lead) => inStageFilter(lead, stage))), [searched, stage]);

  const myOpen = leads.filter((lead) => mine.has(lead.id) && isOpenLead(lead));
  const scopeCounts: Record<LeadScope, number> = { mine: myOpen.length, team: leads.filter(isOpenLead).length };
  const openInScope = inScope.filter(isOpenLead);
  const chipOptions = STAGE_FILTERS.map((value) => ({
    value,
    label: STAGE_FILTER_LABEL[value],
    count: searched.filter((lead) => inStageFilter(lead, value)).length,
  }));
  const total = visible.reduce((sum, lead) => sum + lead.value, 0);

  return (
    <FieldScreen
      action={<FieldIconButton icon={<PlusIcon />} label="New lead" onClick={() => setNewOpen(true)} />}
      // How urgent the leads on screen are, at a glance (Mine or Team).
      subtitle={openInScope.length > 0 ? urgencyLine(openInScope, now) : undefined}
      title="Leads"
    >
      {/* A brand-new workspace has nothing to switch, search or filter: the empty state says what to do. */}
      {leads.length > 0 && (
        <div className="flex flex-col gap-3">
          <ScopeSwitch counts={scopeCounts} onChange={setScope} value={scope} />
          <SearchInput
            className="w-full sm:w-full"
            onChange={setQuery}
            placeholder="Search name, street or job"
            value={query}
          />
          {/* One scrolling row that bleeds to the screen edge and fades there, inside the desktop phone frame too
              (its `sm:` would wrap the chips). */}
          <FilterChips
            className="-mx-4 px-4 mask-fade-x sm:flex-nowrap"
            onChange={setStage}
            options={chipOptions}
            value={stage}
          />
        </div>
      )}

      {visible.length > 0 ? (
        <section aria-label={`${STAGE_FILTER_LABEL[stage]} leads`} className="flex flex-col gap-2.5">
          <p className="nums px-1 text-[13px] text-muted-foreground">
            {plural(visible.length, "lead")}
            {total > 0 && ` · ${money(total)}`}
          </p>
          <ul className="min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
            {visible.map((lead, index) => (
              <LeadRow
                customer={lookups.customer(lead.customerId)}
                index={index}
                key={lead.id}
                lead={lead}
                now={now}
                showModule={showModule}
              />
            ))}
          </ul>
        </section>
      ) : (
        <LeadsEmpty
          noLeads={leads.length === 0}
          onClearQuery={() => setQuery("")}
          onNewLead={() => setNewOpen(true)}
          onShowOpen={() => setStage("open")}
          onShowTeam={() => setScope("team")}
          query={query}
          scope={scope}
          stage={stage}
        />
      )}

      <QuickLeadSheet onOpenChange={onSheetOpenChange} open={sheetOpen} />
    </FieldScreen>
  );
}

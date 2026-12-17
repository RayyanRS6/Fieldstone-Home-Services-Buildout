import { PlusIcon } from "lucide-react";
import { memo, type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { linkParams, paths } from "@/app/paths";
import { Page, PageHeader } from "@/components/shared/page";
import { SearchInput } from "@/components/shared/toolbar";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { NewLeadSheet } from "@/features/leads/new-lead-sheet";
import { useIsMobile } from "@/hooks/use-media-query";
import { moneyCompact, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useEnabledModules } from "@/store";
import type { LeadStageId } from "@/types";
import { PipelineBoard } from "./board/pipeline-board";
import { LeadSheet } from "./lead-sheet/lead-sheet";
import { flashLead } from "./lib/flash";
import { hasActiveFilters, isOpenStage, summarize } from "./lib/selectors";
import { usePipelineData, usePipelineFilters } from "./lib/use-pipeline-data";
import { PipelineList } from "./list/pipeline-list";
import { PipelineCommandsProvider } from "./pipeline-commands";
import { type PipelineView, PipelineToolbar, PipelineViewToggle, useFilterOptions } from "./pipeline-toolbar";
import { SummaryStrip } from "./summary-strip";

/** The closed sheets skip the re-render a moved lead gives the page (their props stay the same). */
const QuietNewLeadSheet = memo(NewLeadSheet);
const QuietLeadSheet = memo(LeadSheet);
/** So does the header: a move between open stages changes neither its count nor its value. */
const QuietPageHeader = memo(PageHeader);

/** /app/pipeline and /app/pipeline/:leadId — the lead opens in a sheet over the board, which stays mounted. */
export default function PipelinePage(): ReactElement {
  return (
    <PipelineCommandsProvider>
      <PipelineScreen />
    </PipelineCommandsProvider>
  );
}

function PipelineScreen(): ReactElement {
  const { leadId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const showModule = useEnabledModules().length > 1;
  const isMobile = useIsMobile();
  const filterState = usePipelineFilters();
  const filterOptions = useFilterOptions();
  const data = usePipelineData(filterState.filters);
  const [view, setView] = useState<PipelineView>("board");
  const [hideClosed, setHideClosed] = useState(false);
  const [newLead, setNewLead] = useState<{ open: boolean; stage: LeadStageId }>({ open: false, stage: "new" });
  const now = useNow(60_000);

  const summary = useMemo(() => summarize(data.visible, now), [data.visible, now]);
  const resultCount = useMemo(
    () => (hideClosed ? data.visible.filter((lead) => isOpenStage(lead.stage)).length : data.visible.length),
    [data.visible, hideClosed],
  );
  const open = useMemo(() => {
    const leads = data.leads.filter((lead) => isOpenStage(lead.stage));
    return { count: leads.length, value: leads.reduce((sum, lead) => sum + lead.value, 0) };
  }, [data.leads]);

  // Deep link: /app/pipeline?new=lead opens the new-lead sheet, then the param is cleared.
  useEffect(() => {
    if (searchParams.get(linkParams.new) !== "lead") return;
    setNewLead({ open: true, stage: "new" });
    const next = new URLSearchParams(searchParams);
    next.delete(linkParams.new);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const addLead = useCallback((stage: LeadStageId) => setNewLead({ open: true, stage }), []);
  const onLeadCreated = useCallback((lead: { id: string }) => flashLead(lead.id, "created"), []);
  const onNewLeadOpenChange = useCallback(
    (next: boolean) => setNewLead((current) => ({ ...current, open: next })),
    [],
  );
  const closeLead = useCallback(() => navigate(paths.app.pipeline), [navigate]);
  const board = view === "board";
  const filtered = hasActiveFilters(filterState.filters);
  const { filters, setFilter } = filterState;
  const headerActions = useMemo(
    () => (
      <>
        {!isMobile && (
          <SearchInput
            className="sm:w-52"
            onChange={(query) => setFilter("query", query)}
            placeholder="Search leads"
            value={filters.query}
          />
        )}
        {!isMobile && <PipelineViewToggle onChange={setView} value={view} />}
        <Button data-testid="pipeline-new-lead" onClick={() => addLead("new")}>
          <PlusIcon aria-hidden="true" />
          New lead
        </Button>
      </>
    ),
    [addLead, filters.query, isMobile, setFilter, view],
  );

  return (
    <>
      <Page
        className={cn("gap-3 md:gap-4", board && "h-shell min-h-[36rem] pb-3 sm:pb-4")}
        width="wide"
      >
        <QuietPageHeader
          actions={headerActions}
          description={
            open.count > 0
              ? `${plural(open.count, "open lead")} · ${moneyCompact(open.value)} in play` + (board && !isMobile ? ". Drag a card to move it." : "")
              : "No open leads yet — calculator, GoHighLevel and office leads land here."
          }
          title="Pipeline"
        />
        <PipelineToolbar
          {...filterState}
          hideClosed={hideClosed}
          options={filterOptions}
          onHideClosedChange={setHideClosed}
          onViewChange={setView}
          resultCount={resultCount}
          view={view}
        />
        <SummaryStrip summary={summary} />
        {board ? (
          <PipelineBoard
            data={data}
            filtered={filtered}
            hideClosed={hideClosed}
            onAddLead={addLead}
            showModule={showModule}
          />
        ) : (
          <PipelineList
            data={data}
            filtered={filtered}
            hideClosed={hideClosed}
            onAddLead={addLead}
            onResetFilters={filterState.reset}
            showModule={showModule}
          />
        )}
      </Page>
      <QuietNewLeadSheet
        defaultStage={newLead.stage}
        onCreated={onLeadCreated}
        onOpenChange={onNewLeadOpenChange}
        open={newLead.open}
      />
      <QuietLeadSheet leadId={leadId} onClose={closeLead} />
    </>
  );
}

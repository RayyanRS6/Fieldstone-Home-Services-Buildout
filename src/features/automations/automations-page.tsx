import { ArrowUpRightIcon } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { GhlChip } from "@/components/shared/ghl";
import { Page, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { useWorkspaceActions } from "@/store";
import { AutomationList } from "./automation-list";
import { AutomationSheet } from "./automation-sheet";
import { AutomationStats } from "./automation-stats";
import { ConnectionBanner } from "./connection-banner";
import type { LifecycleNodeId } from "./lifecycle";
import { DEFAULT_FILTERS, type ListFilters } from "./selectors";
import { TriggerMap } from "./trigger-map";
import { useAutomationsModel } from "./use-automations";

/** Deep link: /app/automations?automation=<id> opens that workflow's details. */
const AUTOMATION_PARAM = "automation";

export default function AutomationsPage(): ReactElement {
  const model = useAutomationsModel();
  const actions = useWorkspaceActions();
  const [filters, setFilters] = useState<ListFilters>(DEFAULT_FILTERS);
  // The id outlives `sheetOpen` so the sheet keeps its content while it animates closed.
  const [selectedId, setSelectedId] = useState<string>();
  const [sheetOpen, setSheetOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedId = searchParams.get(AUTOMATION_PARAM);
  const { byId, connection } = model;

  const openAutomation = (automationId: string): void => {
    setSelectedId(automationId);
    setSheetOpen(true);
  };

  useEffect(() => {
    if (!linkedId) return;
    if (byId.has(linkedId)) {
      setSelectedId(linkedId);
      setSheetOpen(true);
    }
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete(AUTOMATION_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [linkedId, byId, setSearchParams]);

  // Another company's workspace was opened: its workflows are not this one's, so the sheet closes for good.
  useEffect(() => {
    if (selectedId && !byId.has(selectedId)) setSheetOpen(false);
  }, [selectedId, byId]);

  const selectNode = (node: LifecycleNodeId | null): void => {
    setFilters((current) => ({ ...current, node }));
    // Picking a step filters the list below; bring it up if it starts below the fold.
    const list = listRef.current;
    if (node && list && list.getBoundingClientRect().top > window.innerHeight * 0.7) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      list.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  };

  const openInGhl = (): void => {
    notify.info(
      "Workflows live in GoHighLevel",
      `Open Automation › Workflows in the “${connection.locationName}” location to edit steps, timing and message copy.`,
    );
  };

  return (
    <>
      <Page>
        <PageHeader
          actions={
            connection.status !== "pending" && (
              <Button aria-label="Open in GoHighLevel" onClick={openInGhl} variant="outline">
                Open in
                <GhlChip className="pointer-events-none" />
                <ArrowUpRightIcon aria-hidden="true" className="text-muted-foreground" />
              </Button>
            )
          }
          description="Workflows run in GoHighLevel — Fieldstone triggers them as work happens."
          title="Automations"
        />
        <ConnectionBanner connection={connection} enabled={model.totals.enabled} />
        <AutomationStats model={model} />
        <TriggerMap
          live={connection.live}
          onOpen={openAutomation}
          onSelect={selectNode}
          selected={filters.node}
          views={model.views}
        />
        <div className="scroll-mt-20" ref={listRef}>
          <AutomationList
            filters={filters}
            live={connection.live}
            onFiltersChange={setFilters}
            onOpen={openAutomation}
            onToggle={actions.toggleAutomation}
            views={model.views}
          />
        </div>
      </Page>
      <AutomationSheet
        connection={connection}
        now={model.now}
        onOpenChange={setSheetOpen}
        onToggle={actions.toggleAutomation}
        open={sheetOpen}
        view={selectedId ? byId.get(selectedId) : undefined}
      />
    </>
  );
}

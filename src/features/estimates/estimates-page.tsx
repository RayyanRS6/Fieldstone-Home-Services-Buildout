import { FileTextIcon, PlusIcon, SearchXIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { SyncedHint } from "@/components/shared/ghl";
import { ModuleDot } from "@/components/shared/module-badge";
import { Page, PageHeader } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { FilterChips, FilterSelect, SearchInput, Toolbar } from "@/components/shared/toolbar";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { ESTIMATE_STATUS } from "@/data/labels";
import { money, plural } from "@/lib/format";
import { useEnabledModules, useLookups, useSyncStatus, useWorkspaceSlice } from "@/store";
import type { Estimate, EstimateStatus, ModuleId } from "@/types";
import {
  applyFilters,
  countByStatus,
  type OriginFilter,
  STATUS_ORDER,
  type StatusFilter,
  toRows,
} from "./lib/list";
import { EstimateStatStrip } from "./list/estimate-stat-strip";
import { EstimatesTable } from "./list/estimates-table";

const ORIGIN_OPTIONS: { value: Estimate["origin"]; label: string }[] = [
  { value: "manual", label: "Your team" },
  { value: "calculator", label: "Customers (price calculator)" },
];

/** When only the status chip empties the list. */
const STATUS_EMPTY: Record<EstimateStatus, string> = {
  draft: "No drafts in progress.",
  sent: "Nothing is waiting to be opened.",
  viewed: "No customer has an estimate open right now.",
  accepted: "No accepted estimates yet.",
  declined: "No declined estimates.",
  expired: "No expired estimates.",
};

const SECTION_TITLE: Record<StatusFilter, string> = {
  all: "All estimates",
  draft: "Drafts",
  sent: "Sent",
  viewed: "Viewed",
  accepted: "Accepted",
  declined: "Declined",
  expired: "Expired",
};

export default function EstimatesPage(): ReactElement {
  const estimates = useWorkspaceSlice("estimates");
  const { customer } = useLookups();
  const modules = useEnabledModules();
  const { lastSyncAt } = useSyncStatus();

  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [moduleId, setModuleId] = useState<ModuleId | "all">("all");
  const [origin, setOrigin] = useState<OriginFilter>("all");

  const showModule = modules.length > 1;
  // Ticks once a minute, so "Sent 2h ago" and the expiry warnings stay current.
  const now = useNow(60_000);
  const rows = useMemo(() => toRows(estimates, customer, new Date(now)), [estimates, customer, now]);
  const filtered = useMemo(
    () => applyFilters(rows, { query, moduleId: showModule ? moduleId : "all", origin }),
    [rows, query, moduleId, origin, showModule],
  );
  const counts = useMemo(() => countByStatus(filtered), [filtered]);
  const visible = useMemo(
    () => (status === "all" ? filtered : filtered.filter((row) => row.estimate.status === status)),
    [filtered, status],
  );
  const visibleValue = useMemo(() => visible.reduce((sum, row) => sum + row.total, 0), [visible]);

  const filtering = query.trim() !== "" || moduleId !== "all" || origin !== "all" || status !== "all";
  const clearFilters = (): void => {
    setStatus("all");
    setQuery("");
    setModuleId("all");
    setOrigin("all");
  };

  const newEstimate = (
    <Button render={<Link to={paths.app.estimateNew} />}>
      <PlusIcon aria-hidden="true" />
      New estimate
    </Button>
  );

  return (
    <Page>
      <PageHeader
        actions={newEstimate}
        description="Quotes your team builds from templates and the price book, and the ones customers build in your price calculator."
        title="Estimates"
      />
      <EstimateStatStrip now={now} />
      <div className="flex min-w-0 flex-col gap-3">
        <FilterChips
          className="max-sm:-mx-4 max-sm:px-4 max-sm:mask-fade-x"
          onChange={setStatus}
          options={[
            { value: "all", label: "All", count: counts.all },
            ...STATUS_ORDER.map((value) => ({ value, label: ESTIMATE_STATUS[value].label, count: counts[value] })),
          ]}
          value={status}
        />
        <Toolbar>
          <SearchInput
            className="flex-[1_1_14rem] sm:w-72 sm:flex-none"
            onChange={setQuery}
            placeholder="Search number, customer or title"
            value={query}
          />
          {showModule && (
            <FilterSelect
              allLabel="All"
              label="Industry"
              onChange={setModuleId}
              options={modules.map((m) => ({ value: m.id, label: m.name, icon: <ModuleDot moduleId={m.id} /> }))}
              value={moduleId}
            />
          )}
          <FilterSelect allLabel="Anyone" label="Built by" onChange={setOrigin} options={ORIGIN_OPTIONS} value={origin} />
        </Toolbar>
      </div>
      <SectionCard
        description={`${plural(visible.length, "estimate")} · ${money(visibleValue)}`}
        flush
        footer={
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span>Sending, accepting and declining update the opportunity in GoHighLevel.</span>
            <SyncedHint at={lastSyncAt} />
          </div>
        }
        title={SECTION_TITLE[status]}
      >
        <EstimatesTable
          empty={
            estimates.length === 0 ? (
              <EmptyState
                action={newEstimate}
                description="Build one from a template in a couple of minutes, or share your price calculator and let customers price their own job."
                icon={FileTextIcon}
                title="No estimates yet"
              />
            ) : (
              <EmptyState
                action={
                  filtering && (
                    <Button onClick={clearFilters} size="sm" variant="outline">
                      Clear filters
                    </Button>
                  )
                }
                compact
                description={
                  status !== "all" && filtered.length > 0 ? STATUS_EMPTY[status] : "Try another status, search or filter."
                }
                icon={SearchXIcon}
                title="No estimates match"
              />
            )
          }
          rows={visible}
          showModule={showModule}
        />
      </SectionCard>
    </Page>
  );
}

import { useCallback, useMemo, useState } from "react";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { Lead, TeamMember } from "@/types";
import {
  filterLeads,
  groupIds,
  hasActiveFilters,
  NO_FILTERS,
  type PipelineFilters,
  type StageColumns,
} from "./selectors";

export interface PipelineData {
  /** Every lead of the company. */
  leads: Lead[];
  leadById: ReadonlyMap<string, Lead>;
  /** Leads matching the toolbar. */
  visible: Lead[];
  /** Visible lead ids per stage, in stored order. */
  columns: StageColumns;
  /** All lead ids per stage — drops resolve their position against these. */
  fullColumns: StageColumns;
  customerName: (customerId: string) => string;
  member: (memberId: string | undefined) => TeamMember | undefined;
}

export function usePipelineData(filters: PipelineFilters): PipelineData {
  const leads = useWorkspaceSlice("leads");
  const { customer, member } = useLookups();
  // Depends on the customer lookup only, so moving a lead does not invalidate every name.
  const customerName = useCallback((id: string) => customer(id)?.name ?? "Unknown customer", [customer]);
  const leadById = useMemo(() => new Map(leads.map((lead) => [lead.id, lead])), [leads]);
  const fullColumns = useMemo(() => groupIds(leads), [leads]);
  const filtered = hasActiveFilters(filters);
  const visible = useMemo(
    () => (filtered ? filterLeads(leads, filters, customerName) : leads),
    [filtered, leads, filters, customerName],
  );
  const columns = useMemo(() => (filtered ? groupIds(visible) : fullColumns), [filtered, visible, fullColumns]);
  return useMemo(
    () => ({ leads, leadById, visible, columns, fullColumns, customerName, member }),
    [leads, leadById, visible, columns, fullColumns, customerName, member],
  );
}

export interface FilterState {
  filters: PipelineFilters;
  setFilter: <K extends keyof PipelineFilters>(key: K, value: PipelineFilters[K]) => void;
  reset: () => void;
}

export function usePipelineFilters(): FilterState {
  const [filters, setFilters] = useState<PipelineFilters>(NO_FILTERS);
  const setFilter = useCallback(<K extends keyof PipelineFilters>(key: K, value: PipelineFilters[K]) => {
    setFilters((previous) => (previous[key] === value ? previous : { ...previous, [key]: value }));
  }, []);
  const reset = useCallback(() => setFilters(NO_FILTERS), []);
  return { filters, setFilter, reset };
}

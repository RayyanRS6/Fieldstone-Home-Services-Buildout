/**
 * The jobs list's filters. The view and the status segment live in the URL
 * (`?view=table&status=completed`) so a job opened from the list comes back to
 * the same place; search, industry and technician are transient.
 */
import { useCallback, useState } from "react";
import { useSearchParams } from "react-router";
import type { JobStatus, ModuleId } from "@/types";
import { isActive } from "../lib/job-math";
import type { JobRow } from "../lib/rows";

export type JobsView = "list" | "board" | "table";

/** "active" = scheduled, in progress and on hold. */
export type JobSegment = "all" | "active" | JobStatus;

const SEGMENTS: readonly JobSegment[] = [
  "all",
  "active",
  "scheduled",
  "in_progress",
  "on_hold",
  "completed",
  "invoiced",
  "cancelled",
];

const VIEW_PARAM = "view";
const STATUS_PARAM = "status";

function parseSegment(value: string | null): JobSegment {
  return SEGMENTS.find((segment) => segment === value) ?? "all";
}

export function matchesSegment(status: JobStatus, segment: JobSegment): boolean {
  if (segment === "all") return true;
  if (segment === "active") return isActive(status);
  return status === segment;
}

export interface JobsFilters {
  view: JobsView;
  segment: JobSegment;
  query: string;
  moduleId: ModuleId | "all";
  techId: string | "all";
  setView: (view: JobsView) => void;
  setSegment: (segment: JobSegment) => void;
  /** Both at once, for "View all" on a board column. */
  showInTable: (segment: JobSegment) => void;
  setQuery: (query: string) => void;
  setModuleId: (moduleId: ModuleId | "all") => void;
  setTechId: (techId: string | "all") => void;
  /** True when anything beyond the status segment narrows the list. */
  narrowed: boolean;
  clear: () => void;
}

export function useJobsFilters(): JobsFilters {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [moduleId, setModuleId] = useState<ModuleId | "all">("all");
  const [techId, setTechId] = useState<string | "all">("all");

  const requestedView = params.get(VIEW_PARAM);
  const view: JobsView = requestedView === "table" || requestedView === "board" ? requestedView : "list";
  const segment = parseSegment(params.get(STATUS_PARAM));

  const update = useCallback(
    (changes: { view?: JobsView; segment?: JobSegment }) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (changes.view !== undefined) {
            if (changes.view === "list") next.delete(VIEW_PARAM);
            else next.set(VIEW_PARAM, changes.view);
          }
          if (changes.segment !== undefined) {
            if (changes.segment === "all") next.delete(STATUS_PARAM);
            else next.set(STATUS_PARAM, changes.segment);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const setView = useCallback((next: JobsView) => update({ view: next }), [update]);
  const setSegment = useCallback((next: JobSegment) => update({ segment: next }), [update]);
  const showInTable = useCallback((next: JobSegment) => update({ view: "table", segment: next }), [update]);

  const narrowed = query.trim() !== "" || moduleId !== "all" || techId !== "all";
  const clear = useCallback(() => {
    setQuery("");
    setModuleId("all");
    setTechId("all");
    update({ segment: "all" });
  }, [update]);

  return {
    view,
    segment,
    query,
    moduleId,
    techId,
    setView,
    setSegment,
    showInTable,
    setQuery,
    setModuleId,
    setTechId,
    narrowed,
    clear,
  };
}

/** Search, industry and technician — everything but the status segment. */
export function applyFilters(
  rows: readonly JobRow[],
  filters: Pick<JobsFilters, "query" | "moduleId" | "techId">,
): JobRow[] {
  const needle = filters.query.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (needle === "" || row.haystack.includes(needle)) &&
      (filters.moduleId === "all" || row.job.moduleId === filters.moduleId) &&
      (filters.techId === "all" || row.job.leadTechId === filters.techId),
  );
}

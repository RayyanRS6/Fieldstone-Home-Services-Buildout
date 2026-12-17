import { useMemo } from "react";
import { useNow } from "@/components/shell/sync-clock";
import { useCurrentCompany, useWorkspaceSlice } from "@/store";
import { type CustomerSummary, summarizeCustomers } from "./selectors";

export interface CustomerSummaries {
  /** Most recently contacted first. */
  summaries: CustomerSummary[];
  byId: ReadonlyMap<string, CustomerSummary>;
  /** The clock the summaries were worked out against (ticks every minute). */
  now: number;
}

/** Every customer of the current company with jobs, lifetime value, open work, last contact and sync state. */
export function useCustomerSummaries(): CustomerSummaries {
  const customers = useWorkspaceSlice("customers");
  const leads = useWorkspaceSlice("leads");
  const jobs = useWorkspaceSlice("jobs");
  const estimates = useWorkspaceSlice("estimates");
  const appointments = useWorkspaceSlice("appointments");
  const conversations = useWorkspaceSlice("conversations");
  const syncEvents = useWorkspaceSlice("syncEvents");
  const company = useCurrentCompany();
  // A suspension pauses sync whatever the token's health (as the store treats it): contacts read as paused or queued.
  const ghl = company.status === "suspended" && company.ghl.status !== "pending" ? "disconnected" : company.ghl.status;
  const now = useNow(60_000);
  return useMemo(() => {
    const summaries = summarizeCustomers(
      { customers, leads, jobs, estimates, appointments, conversations, syncEvents },
      ghl,
      now,
    );
    return { summaries, byId: new Map(summaries.map((summary) => [summary.customer.id, summary])), now };
  }, [customers, leads, jobs, estimates, appointments, conversations, syncEvents, ghl, now]);
}

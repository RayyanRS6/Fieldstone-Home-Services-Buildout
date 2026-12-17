import { useCurrentCompany } from "@/store";

/**
 * Whether what the technician saves reaches GoHighLevel right now. The store
 * queues every change while the workspace is suspended or GoHighLevel is
 * offline — the same four cases as the visit receipt.
 */
export type GhlReach = "connected" | "paused" | "pending" | "disconnected";

export function useGhlReach(): GhlReach {
  const company = useCurrentCompany();
  if (company.status === "suspended") return "paused";
  const { status } = company.ghl;
  return status === "degraded" ? "connected" : status;
}

// Queued changes wait for the office to send them once sync can run again ("Send N queued changes"), so the
// offline phrases say what holds them up — never that they go out by themselves.
const PHRASE: Record<GhlReach, string> = {
  connected: "syncs to GoHighLevel",
  paused: "waits for GoHighLevel until the workspace is reactivated",
  pending: "waits until the office connects GoHighLevel",
  disconnected: "waits until the GoHighLevel connection is restored",
};

const PHRASE_IT: Record<GhlReach, string> = {
  connected: "syncs it to GoHighLevel",
  paused: "holds it for GoHighLevel until the workspace is reactivated",
  pending: "holds it until the office connects GoHighLevel",
  disconnected: "holds it until the GoHighLevel connection is restored",
};

/**
 * The end of a sheet's description — "… and syncs to GoHighLevel", or what
 * happens instead while sync is paused or offline. `it` adds the object
 * ("syncs it to GoHighLevel").
 *
 * @example `It lands on the job and ${syncPhrase(reach)}.`
 */
export function syncPhrase(reach: GhlReach, { it = false }: { it?: boolean } = {}): string {
  return (it ? PHRASE_IT : PHRASE)[reach];
}

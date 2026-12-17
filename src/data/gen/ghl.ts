/**
 * When GoHighLevel could carry a company's traffic. It sends every text and
 * email, runs every workflow and delivers every reply, so the inbox, the
 * workflow runs and the feed only hold what happened while it could:
 * - connected or degraded: everything up to now;
 * - disconnected: everything up to the last sync (`ghl.lastSyncAt`), nothing since;
 * - pending (never connected): nothing at all.
 */
import type { Company, LeadSource } from "@/types";
import { DAY, MINUTE } from "./clock";
import type { GenContext, SyncSeed } from "./context";

export interface GhlReach {
  /** The last moment GoHighLevel carried anything: now, the last sync, or never (−∞). */
  until: number;
  /** Once a working connection dropped: the moment of its last sync. */
  cut?: number;
}

export function ghlReach(company: Pick<Company, "ghl">, nowMs: number): GhlReach {
  const { ghl } = company;
  if (ghl.status === "pending") return { until: Number.NEGATIVE_INFINITY };
  if (ghl.status !== "disconnected") return { until: nowMs };
  const lastSync = ghl.lastSyncAt ? Date.parse(ghl.lastSyncAt) : Number.NaN;
  // A clock set before the stored last sync still sees the connection gone, just a moment ago.
  const cut = Number.isFinite(lastSync) ? Math.min(lastSync, nowMs - MINUTE) : nowMs - 12 * DAY;
  return { until: cut, cut };
}

/**
 * Lead sources GoHighLevel delivers by webhook — its website forms, ad integrations and Facebook lead ads. While it
 * cannot carry them, such a lead reaches the office some other way (see `takenDownAs`).
 */
export const DELIVERED_BY_GHL: ReadonlySet<LeadSource> = new Set<LeadSource>(["website", "google_ads", "facebook"]);

/** How a web or ad lead reaches the office while GoHighLevel is down: a call about the ad or the website, or word of mouth. */
export function takenDownAs(source: LeadSource): LeadSource {
  return source === "facebook" ? "referral" : "phone";
}

/**
 * Whether the customer got an estimate sent at `sentMs` as a link they could open. The office sends every estimate —
 * a customer's calculator estimate too, once reviewed — as a GoHighLevel text or email, so it arrived only while
 * GoHighLevel carried traffic; since then it waits in the queue. One that never arrived is never opened online, but it
 * can still be signed in person or turned down by phone.
 */
export function estimateLinkArrived(reach: GhlReach, sentMs: number): boolean {
  return sentMs <= reach.until;
}

/**
 * The messages GoHighLevel carried in the days before a connection dropped. Recorded happenings only reach back ten
 * days and a cut is usually older, so the inbox hands its last exchanges to the sync log here: the log's last
 * successful entries are then the texts the frozen inbox ends on.
 */
const lastTraffic = new WeakMap<GenContext, { at: number; sync: SyncSeed }[]>();

export function noteLastTraffic(ctx: GenContext, at: number, sync: SyncSeed): void {
  const list = lastTraffic.get(ctx) ?? [];
  list.push({ at, sync });
  lastTraffic.set(ctx, list);
}

export function lastTrafficOf(ctx: GenContext): readonly { at: number; sync: SyncSeed }[] {
  return lastTraffic.get(ctx) ?? [];
}

/**
 * Toast helpers. Import `notify` instead of using `toastManager` directly so
 * every surface speaks with the same voice.
 *
 * notify.success("Estimate sent")
 * notify.sync("Dana Whitfield moved to Estimate sent")   // GoHighLevel sync feedback
 */
import { toastManager } from "@/components/ui/toast";

const SYNC_TOAST_ID = "ghl-sync";

/**
 * Runs `step` in a task of its own once the next frame has been painted, and returns its cancel. The sync
 * toast is raised by the store's actions, in the same task as the re-render the action causes; mounting the
 * toast there (it measures its own height, which lays out the whole changed page) made a dropped card's
 * commit a long task. A frame later the page is painted and clean, and the toast costs only itself.
 * Without animation frames (the Node checks) the step simply runs on a timer.
 */
function afterPaint(step: () => void): () => void {
  if (typeof window.requestAnimationFrame !== "function") {
    const timer = window.setTimeout(step, 0);
    return () => window.clearTimeout(timer);
  }
  let timer: number | undefined;
  const frame = window.requestAnimationFrame(() => {
    timer = window.setTimeout(step, 0);
  });
  return () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
}

/** How long the top bar's GHL pill shows "Syncing…" at least — and so the sync toast, which says "Synced" with it. */
const SYNCING_MS = 900;

/**
 * Without a pill to follow (the technician app has none), the toast says "Synced" this long after the pill
 * would have.
 */
const UNFOLLOWED_MS = 120;

/** The sync toast's steps still to come: showing it (after the next paint) and its "Synced" step. */
let cancelShow: (() => void) | undefined;
let settleTimer: number | undefined;
/** The "Synced" step, and when its push has settled (`performance.now()` time): it may run from then on. */
let settleStep: (() => void) | undefined;
let settledAt = 0;

/** Drops the sync toast's pending steps (a newer sync, a queued change or a dismissal takes over). */
function cancelSyncSteps(): void {
  cancelShow?.();
  cancelShow = undefined;
  window.clearTimeout(settleTimer);
  settleTimer = undefined;
  settleStep = undefined;
}

export const notify = {
  success(title: string, description?: string): void {
    toastManager.add({ type: "success", title, description, timeout: 3200 });
  },
  info(title: string, description?: string): void {
    toastManager.add({ type: "info", title, description, timeout: 3600 });
  },
  warning(title: string, description?: string): void {
    toastManager.add({ type: "warning", title, description, timeout: 4500 });
  },
  error(title: string, description?: string): void {
    toastManager.add({ type: "error", title, description, timeout: 5000 });
  },

  /** How long "Syncing…" shows at least (the top bar's pill and the sync toast). */
  SYNCING_MS,

  /**
   * One toast that is reused for every sync: it shows "Syncing…" and resolves
   * to "Synced to GoHighLevel" once the push has settled (`settleMs`) — together
   * with the top bar's pill, which holds "Syncing…" for at least `SYNCING_MS`:
   * the pill calls `syncShownDone` when it lets go, so both change in one frame
   * and their fades share their frames. Rapid actions update the same toast
   * instead of stacking. The toast appears after the next paint (see
   * `afterPaint`), so it never adds to the work of the action itself.
   */
  sync(summary: string, settleMs = 700): void {
    // A newer sync takes over the toast: it settles when the last one does.
    cancelSyncSteps();
    cancelShow = afterPaint(() => {
      cancelShow = undefined;
      toastManager.add({
        id: SYNC_TOAST_ID,
        type: "loading",
        title: "Syncing to GoHighLevel…",
        description: summary,
        timeout: 0,
      });
    });
    const step = (): void => {
      if (settleStep !== step) return;
      settleStep = undefined;
      window.clearTimeout(settleTimer);
      settleTimer = undefined;
      toastManager.add({
        id: SYNC_TOAST_ID,
        type: "success",
        title: "Synced to GoHighLevel",
        description: summary,
        timeout: 2600,
      });
    };
    settleStep = step;
    settledAt = performance.now() + settleMs;
    // Normally the pill lets go first (`syncShownDone`); without one, the toast settles by itself.
    settleTimer = window.setTimeout(step, Math.max(settleMs, SYNCING_MS) + UNFOLLOWED_MS);
  },

  /**
   * The top bar's pill stopped showing "Syncing…": a sync toast whose push has settled says "Synced" now,
   * in the pill's own commit.
   */
  syncShownDone(): void {
    if (settleStep && performance.now() >= settledAt) settleStep();
  },

  /**
   * Closes the sync toast (and its pending steps) — for a screen that
   * confirms the sync itself, such as the technician's visit receipt, so the
   * same news is not shown (and announced) twice. Call it after the actions.
   */
  dismissSync(): void {
    cancelSyncSteps();
    toastManager.close(SYNC_TOAST_ID);
  },

  /**
   * Shown when a change cannot reach GoHighLevel: it is saved locally and queued. `suspended` — the company's
   * account is suspended for billing, which pauses sync until it is reactivated.
   */
  queued(summary: string, reason: "disconnected" | "suspended" = "disconnected"): void {
    cancelSyncSteps();
    cancelShow = afterPaint(() => {
      cancelShow = undefined;
      toastManager.add({
        id: SYNC_TOAST_ID,
        type: "warning",
        title: "Saved — sync queued",
        description:
          reason === "suspended"
            ? `${summary}. Sync is paused while this workspace is suspended; it goes through once it's reactivated.`
            : `${summary}. GoHighLevel is disconnected; this will sync when it reconnects.`,
        timeout: 5000,
      });
    });
  },
};

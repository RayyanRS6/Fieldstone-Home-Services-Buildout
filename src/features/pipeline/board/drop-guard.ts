/**
 * Releasing a dragged card can fire a click on whatever sits under the
 * pointer. For a moment after a drop, card clicks are ignored, so a drag
 * never also opens a lead.
 */
const GUARD_MS = 250;

let droppedAt = 0;

export function markDropped(): void {
  droppedAt = performance.now();
}

export function droppedRecently(): boolean {
  return performance.now() - droppedAt < GUARD_MS;
}

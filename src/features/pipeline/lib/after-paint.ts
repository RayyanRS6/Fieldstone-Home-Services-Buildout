/**
 * Runs `step` in a task of its own once the next frame has been painted; returns its cancel.
 *
 * The boards spread the work after a drop over several tasks — the column a card left, the column it
 * lands in, the saved move — so no single task holds a phone's main thread long enough to show as a hitch,
 * and each change is painted before the next one starts. (An animation frame, then a timer: the frame's
 * own rendering runs between the two.)
 */
export function afterPaint(step: () => void): () => void {
  let timer: number | undefined;
  const frame = window.requestAnimationFrame(() => {
    timer = window.setTimeout(step, 0);
  });
  return () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
}

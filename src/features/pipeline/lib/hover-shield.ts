/**
 * Keeps the board's hover effects still while a dropped card lands under a resting mouse.
 *
 * At a drop the pointer rests over the board while the overlay flies away from under it and the card is
 * rendered beneath it. Every card the pointer then finds starts its hover fade (the lift shadow, the "…"
 * button) — and a hover fade's start and end each cost a frame that re-layers the whole page, right in the
 * busiest moment of the drop. A transparent patch under the resting pointer keeps it hovering nothing until
 * it moves again (or a moment has passed); a click on the patch still reaches what lies under it.
 * Mouse and pen only: a finger has no hover, and the patch would take its next tap.
 */
import type { Point } from "../board/drag-engine";

/** How long the patch stays under a pointer that never moves. */
const SHIELD_MS = 2400;

/** The patch: made once and kept in the page (hidden), so showing it inserts nothing — an insertion into <body> restyles its other children. */
let patch: HTMLElement | null = null;
let up = false;
let timer = 0;

/** A click on the patch goes to what it covers. */
function passClick(event: MouseEvent): void {
  const { clientX, clientY } = event;
  releaseHoverShield();
  const under = document.elementFromPoint(clientX, clientY);
  if (under instanceof HTMLElement) under.click();
}

function patchElement(): HTMLElement {
  if (patch?.isConnected) return patch;
  const node = document.createElement("div");
  node.setAttribute("aria-hidden", "true");
  node.dataset.hoverShield = "";
  node.style.cssText = "position:fixed;left:0;top:0;width:16px;height:16px;z-index:70;display:none";
  node.addEventListener("click", passClick);
  document.body.append(node);
  patch = node;
  return node;
}

/** Puts the patch under the resting pointer (viewport coordinates). */
export function shieldHover(at: Point): void {
  const node = patchElement();
  node.style.transform = `translate(${Math.round(at.x) - 8}px, ${Math.round(at.y) - 8}px)`;
  node.style.display = "block";
  if (!up) {
    window.addEventListener("pointermove", releaseHoverShield, { capture: true, passive: true });
    window.addEventListener("wheel", releaseHoverShield, { capture: true, passive: true });
    window.addEventListener("keydown", releaseHoverShield, { capture: true });
  }
  up = true;
  window.clearTimeout(timer);
  timer = window.setTimeout(releaseHoverShield, SHIELD_MS);
}

/** Takes the patch away: the pointer hovers what is under it again. */
export function releaseHoverShield(): void {
  if (!up) return;
  up = false;
  window.clearTimeout(timer);
  window.removeEventListener("pointermove", releaseHoverShield, { capture: true });
  window.removeEventListener("wheel", releaseHoverShield, { capture: true });
  window.removeEventListener("keydown", releaseHoverShield, { capture: true });
  if (patch) patch.style.display = "none";
}

/** Makes the patch ahead of a drop (a board mounting), so the drop itself only shows it. */
export function prepareHoverShield(): void {
  if (window.matchMedia("(hover: hover)").matches) patchElement();
}

/**
 * Scrolls a sideways strip (tabs, segments) so `item` sits in its middle — the
 * strip only. `scrollIntoView` would do the same, but it also scrolls the page
 * whenever the strip is out of view, which would undo a deep link's jump to a
 * section further down (`…/integrations#ghl-conflicts`).
 */
export function centreInStrip(strip: HTMLElement, item: HTMLElement, behavior: ScrollBehavior = "instant"): void {
  const stripBox = strip.getBoundingClientRect();
  const itemBox = item.getBoundingClientRect();
  const offset = itemBox.left - stripBox.left - strip.clientLeft;
  strip.scrollTo({ left: strip.scrollLeft + offset - (strip.clientWidth - itemBox.width) / 2, behavior });
}

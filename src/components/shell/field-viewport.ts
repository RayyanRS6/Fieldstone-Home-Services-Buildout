import { useIsMobile, useMediaQuery } from "@/hooks/use-media-query";

/** A phone held sideways is wider than md, but far too short for the phone frame. */
const SIDEWAYS_PHONE = "(pointer: coarse) and (max-height: 599px)";

/**
 * True where the technician app fills the screen rather than sitting in the
 * desktop phone frame: narrower than md, or a phone held sideways. The field
 * layout and anything that must agree with it (Today's install card) read this.
 */
export function useFieldFullScreen(): boolean {
  const narrow = useIsMobile();
  const sideways = useMediaQuery(SIDEWAYS_PHONE);
  return narrow || sideways;
}

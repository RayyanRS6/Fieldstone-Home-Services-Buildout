/**
 * How a board card is picked up without being a dnd-kit draggable itself. The board owns one stand-in
 * draggable; a press on a card hands the event to it (pointing it at that card first). Cards then read
 * nothing from dnd-kit, so picking a card up or dropping it re-renders none of them.
 */
import { createContext, type SyntheticEvent, use } from "react";

/** The card events that can start a drag: mouse / pen, touch (long press), keyboard (Space). */
export type GrabEvent = "onPointerDown" | "onTouchStart" | "onKeyDown";

export interface CardGrab {
  /** Offers a press on a card to dnd-kit, which decides whether it becomes a drag. */
  grab: (event: SyntheticEvent<HTMLElement>, leadId: string, kind: GrabEvent) => void;
  /** A card is in the air — for event handlers, never read while rendering. */
  dragging: () => boolean;
  /** The id of dnd-kit's spoken instructions, for each card's `aria-describedby`. */
  describedBy: string;
}

export const CardGrabContext = createContext<CardGrab | null>(null);

export function useCardGrab(): CardGrab {
  const value = use(CardGrabContext);
  if (!value) throw new Error("useCardGrab must be used inside the pipeline board");
  return value;
}

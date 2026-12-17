import { useEffect, useState } from "react";

/** How long a price change stays highlighted after the last change. */
const FLASH_MS = 1800;

export interface PriceFlash {
  /** Change since the price was last at rest on this screen: "+$1,200" while a slider is dragged from 1,800 to 2,400 sq ft. */
  amount: number;
  /** Changes on every update, so the highlight restarts. */
  id: number;
}

interface FlashState {
  total: number;
  scope: string;
  screen: string;
  /** The range on show ("6050-7650"). */
  shownKey: string;
  /** The total before the current burst of changes on this screen began. */
  from?: number;
  /** The range on show when that burst began. */
  fromKey?: string;
  flash?: PriceFlash;
}

/**
 * Highlights what a selection just did to the price ("+$1,200"), so cause and
 * effect are obvious. Changes in quick succession on one screen (dragging a
 * slider, ticking several add-ons) add up into one highlight that fades out a
 * moment after the last change. A burst never spans two screens: answering
 * quickly shows each answer's own change, and a screen that moves the price
 * as it opens (a slider's starting value) shows that move on its own. A new
 * `scope` (another service) starts over without a highlight.
 *
 * `shownKey` is the range the customer sees (`${low}-${high}`): a change that
 * leaves it where it was — the answers still come to less than the starting
 * price — shows no highlight, so the pill never claims a move the range didn't make.
 */
export function usePriceFlash(total: number, scope: string, screen: string, shownKey: string): PriceFlash | undefined {
  const [state, setState] = useState<FlashState>({ total, scope, screen, shownKey });

  if (state.total !== total || state.scope !== scope || state.screen !== screen || state.shownKey !== shownKey) {
    if (state.scope !== scope) {
      setState({ total, scope, screen, shownKey });
    } else if (state.total === total) {
      // Only the screen (or the range on show) changed: the highlight on show runs its course; on another screen the
      // next change starts a new burst.
      const sameScreen = state.screen === screen;
      setState({
        ...state,
        screen,
        shownKey,
        from: sameScreen ? state.from : undefined,
        fromKey: sameScreen ? state.fromKey : undefined,
      });
    } else {
      const sameScreen = state.screen === screen;
      const from = sameScreen ? (state.from ?? state.total) : state.total;
      const fromKey = sameScreen ? (state.fromKey ?? state.shownKey) : state.shownKey;
      const amount = total - from;
      setState({
        total,
        scope,
        screen,
        shownKey,
        from: sameScreen ? from : undefined,
        fromKey: sameScreen ? fromKey : undefined,
        flash: amount === 0 || shownKey === fromKey ? undefined : { amount, id: (state.flash?.id ?? 0) + 1 },
      });
    }
  }

  const flashId = state.flash?.id;
  useEffect(() => {
    if (flashId === undefined) return undefined;
    const timer = window.setTimeout(
      () =>
        setState((current) => ({
          total: current.total,
          scope: current.scope,
          screen: current.screen,
          shownKey: current.shownKey,
        })),
      FLASH_MS,
    );
    return () => window.clearTimeout(timer);
  }, [flashId]);

  return state.flash;
}

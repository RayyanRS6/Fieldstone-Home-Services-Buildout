/**
 * A brief highlight on one lead card: the emerald pulse of a win, the brand
 * ring of a lead that was just created, the soft glow of a card that a
 * cancelled drop sent home. Transient UI state, so it lives outside the store;
 * only the flashed card re-renders.
 */
import { useSyncExternalStore } from "react";

export type FlashTone = "won" | "created" | "returned";

export interface LeadFlash {
  id: string;
  tone: FlashTone;
  /** Changes on every flash, so the same card can replay its animation. */
  key: number;
}

const FLASH_MS: Record<FlashTone, number> = { won: 1800, created: 2200, returned: 900 };

let current: LeadFlash | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let sequence = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function flashLead(id: string, tone: FlashTone): void {
  sequence += 1;
  current = { id, tone, key: sequence };
  emit();
  clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    emit();
  }, FLASH_MS[tone]);
}

/** The flash playing on this card, if any. */
export function useLeadFlash(id: string): LeadFlash | null {
  return useSyncExternalStore(subscribe, () => (current?.id === id ? current : null));
}

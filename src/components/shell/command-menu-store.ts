import { create } from "zustand";

interface CommandMenuState {
  open: boolean;
  /** What had focus when the menu opened: closing it puts focus back there. */
  returnFocus: HTMLElement | null;
  setOpen: (open: boolean) => void;
  toggle: () => void;
}

/** The focused element, if any (not the page itself). */
function focusedElement(): HTMLElement | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/**
 * Open state of the office command menu (⌘K / Ctrl+K), so anything — the top
 * bar trigger, a mobile search button, an empty state — can open it.
 *
 * @example
 * const setOpen = useCommandMenu((s) => s.setOpen);
 * <Button onClick={() => setOpen(true)}>Search</Button>
 */
export const useCommandMenu = create<CommandMenuState>()((set) => ({
  open: false,
  returnFocus: null,
  // It opens from a shortcut as often as from a button, so the dialog has no trigger to return focus to.
  setOpen: (open) => set((state) => (open && !state.open ? { open, returnFocus: focusedElement() } : { open })),
  toggle: () => set((state) => (state.open ? { open: false } : { open: true, returnFocus: focusedElement() })),
}));

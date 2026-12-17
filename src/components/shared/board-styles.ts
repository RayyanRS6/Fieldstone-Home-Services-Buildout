/** Shared surfaces for both boards and their drag overlays. */
export const BOARD_COLUMN = "relative isolate flex shrink-0 flex-col rounded-2xl bg-muted/75";
export const BOARD_CARD = "relative w-full rounded-xl border bg-card p-3 text-start shadow-xs/5 not-dark:bg-clip-padding";
export const BOARD_SLOT = "rounded-xl border-2 border-dashed border-input bg-foreground/5";
export const BOARD_HIGHLIGHT =
  "pointer-events-none absolute inset-0 -z-10 rounded-2xl bg-brand-soft/70 opacity-0 ring-1 ring-brand/50 transition-opacity duration-320 ease-(--ease-out-quint) data-on:opacity-100 data-on:duration-200 motion-reduce:transition-none";

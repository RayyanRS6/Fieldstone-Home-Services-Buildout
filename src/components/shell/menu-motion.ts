/**
 * Classes for every shell menu popup: the same quick open / close fade + 2%
 * scale the coss popover uses (the vendored MenuPopup has none of its own),
 * and 44px rows on touch screens (coss rows are 32px).
 */
export const MENU_POPUP =
  "transition-[scale,opacity] duration-150 ease-(--ease-out-quint) data-ending-style:scale-98 data-starting-style:scale-98 data-ending-style:opacity-0 data-starting-style:opacity-0 pointer-coarse:[&_[role^=menuitem]]:min-h-11";

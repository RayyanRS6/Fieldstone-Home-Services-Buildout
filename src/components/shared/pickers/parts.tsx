/**
 * Building blocks shared by the pickers. Internal to `@/components/shared/pickers` —
 * screens import the finished pickers, not these.
 */
import { CheckIcon, InboxIcon, PlusIcon, SearchIcon, SearchXIcon, XIcon } from "lucide-react";
import { type ComponentProps, type ReactElement, type ReactNode, useMemo, useState } from "react";
import { useSelectPopupPlacement } from "@/components/shared/inputs";
import { usePhoneFramePortal } from "@/components/shared/phone-frame";
import {
  Combobox,
  ComboboxCollection,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxPopup,
  ComboboxPrimitive,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SelectButton, SelectPopup } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { filterGroups, type PickerGroup } from "./search";

/** The 'Create "…"' row offered when a search matches nobody. */
type CreateOption = { createFrom: string };

/** The "No job" row a clearable picker offers above its options while something is chosen. */
type ClearOption = { clearAs: string };

type Entry<Item> = Item | CreateOption | ClearOption;

function isCreateOption(entry: object): entry is CreateOption {
  return "createFrom" in entry;
}

function isClearOption(entry: object): entry is ClearOption {
  return "clearAs" in entry;
}

function entryKey(entry: Entry<{ id: string }>): string {
  if (isCreateOption(entry)) return `create:${entry.createFrom}`;
  if (isClearOption(entry)) return "clear";
  return entry.id;
}

/**
 * The clearing row stays pinned at the top of the list, so it is in reach when
 * the list opens scrolled down to a choice far below. It covers the list's
 * padding; its hairline and a fade under it part it from the rows scrolling
 * underneath. (The list's own edge fade steps aside while a row is pinned, so
 * this one takes over the top edge — shown once the list is scrolled, which
 * the scroll area marks with `data-overflow-y-start`.)
 */
const PINNED_GROUP =
  "sticky top-0 z-10 -mx-1 -mt-1 border-b bg-popover p-1 after:pointer-events-none after:absolute after:inset-x-0 after:top-[calc(100%+1px)] after:h-4 after:bg-linear-to-b after:from-popover after:to-transparent after:opacity-0 after:transition-opacity after:duration-150 in-data-overflow-y-start:after:opacity-100";

/**
 * With a pinned row, a row the keyboard scrolls into view stops below it and
 * its fade, not under them: the pinned group's height (a two-line row, 52px on
 * phones and 48px from `sm`, plus 9px of padding and hairline) and the 16px fade.
 */
const BELOW_PINNED =
  "[&_[data-slot=picker-option]]:scroll-mt-20 sm:[&_[data-slot=picker-option]]:scroll-mt-19";

/* ── rows ──────────────────────────────────────────────────────────────── */

export interface PickerOptionProps {
  /** The record this row selects. */
  value: unknown;
  disabled?: boolean;
  children: ReactNode;
}

/**
 * One row of a searchable picker: free-form content with the check mark at
 * the end, where it does not push avatars and icons out of line. Presence
 * dots on avatars are cut out of the popover surface (`--avatar-ring`), not the card.
 */
export function PickerOption({ value, disabled, children }: PickerOptionProps): ReactElement {
  return (
    <ComboboxPrimitive.Item
      className="flex min-h-11 cursor-default select-none items-center gap-3 rounded-sm px-2 py-1.5 text-base outline-none [--avatar-ring:var(--popover)] data-disabled:pointer-events-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:opacity-64 sm:min-h-9 sm:text-sm"
      data-slot="picker-option"
      disabled={disabled}
      value={value}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      <ComboboxPrimitive.ItemIndicator className="-me-0.5 shrink-0 text-foreground">
        <CheckIcon aria-hidden="true" className="size-4" />
      </ComboboxPrimitive.ItemIndicator>
    </ComboboxPrimitive.Item>
  );
}

export interface OptionTextProps {
  primary: ReactNode;
  secondary?: ReactNode;
}

/**
 * The text block of a row: a name, then a muted detail line. A long name
 * wraps to a second line rather than losing its end — it is what people choose by.
 */
export function OptionText({ primary, secondary }: OptionTextProps): ReactElement {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="line-clamp-2 wrap-anywhere font-medium text-foreground">{primary}</span>
      {secondary !== undefined && secondary !== "" && (
        <span className="truncate text-muted-foreground text-xs leading-4">{secondary}</span>
      )}
    </span>
  );
}

export interface PickerValueProps {
  /** Avatar, icon or dot before the text. */
  leading?: ReactNode;
  children: ReactNode;
  /** Muted detail pinned to the end of the trigger, e.g. a price. */
  hint?: ReactNode;
}

/** What a closed picker shows: the chosen record, on one line, truncated. */
export function PickerValue({ leading, children, hint }: PickerValueProps): ReactElement {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {leading}
      <span className="min-w-0 truncate">{children}</span>
      {hint !== undefined && <span className="ms-auto shrink-0 ps-2 text-muted-foreground nums">{hint}</span>}
    </span>
  );
}

/* ── empty state ───────────────────────────────────────────────────────── */

export interface PickerEmptyProps {
  /** The trimmed search text, or "" when nothing was typed. */
  query: string;
  /** Plural noun for what the list holds: "customers". */
  noun: string;
  /** Shown when there is nothing to choose from at all. */
  message?: string;
  /** A tip under a search that matched nothing, e.g. "Search by name, phone or city." */
  hint?: string;
}

/** Compact, centred empty state for a picker's popup. */
export function PickerEmpty({ query, noun, message, hint }: PickerEmptyProps): ReactElement {
  return (
    <div className="flex flex-col items-center gap-1 px-4 py-6 text-center">
      <span className="mb-1.5 flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {query ? (
          <SearchXIcon aria-hidden="true" className="size-4" />
        ) : (
          <InboxIcon aria-hidden="true" className="size-4" />
        )}
      </span>
      <p className="font-medium text-foreground text-sm">
        {query ? `No ${noun} match “${query}”` : (message ?? `No ${noun} yet`)}
      </p>
      {query && hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}

/* ── popups ────────────────────────────────────────────────────────────── */

/**
 * `ComboboxPopup` as every picker uses it: at least as wide as its trigger
 * (and never under 18rem), portalled into the surrounding `PhoneFrame` if any.
 * `*:min-w-0` lets the popup shrink below its rows' natural width, so long
 * rows truncate instead of spilling past the border.
 */
export function PickerPopup({ className, ...props }: ComponentProps<typeof ComboboxPopup>): ReactElement {
  const container = usePhoneFramePortal();
  return (
    <ComboboxPopup
      className={cn("w-(--anchor-width) min-w-72 *:min-w-0", className)}
      portalProps={{ container }}
      {...props}
    />
  );
}

/**
 * `SelectPopup` as the select-based pickers use it: a list that drops below
 * its trigger like every combobox picker's (rather than covering the trigger
 * and its neighbours), and that stays inside a surrounding `PhoneFrame` — the
 * item-aligned default ignores the frame's scale and lands outside the phone.
 */
export function PickerSelectPopup({ className, ...props }: ComponentProps<typeof SelectPopup>): ReactElement {
  const placement = useSelectPopupPlacement();
  return (
    <SelectPopup
      alignItemWithTrigger={false}
      {...placement}
      className={cn(placement.className, className)}
      {...props}
    />
  );
}

/* ── searchable single picker ──────────────────────────────────────────── */

export interface PickerComboboxProps<Item extends { id: string }> {
  /** Options in sections. Empty sections are dropped. */
  groups: PickerGroup<Item>[];
  value: string | undefined;
  onChange: (id: string) => void;
  /**
   * Finds the chosen record when it is not among the options (filtered out by
   * role, status or customer), so the trigger still shows what is stored.
   */
  resolve?: (id: string) => Item | undefined;
  /** Plain-text name of an option — announced to screen readers. Keep it a stable (module-level) function. */
  getLabel: (item: Item) => string;
  /** The text a search matches, built with `searchIndex()`. Keep it a stable (module-level) function. */
  getSearchIndex: (item: Item) => string;
  renderOption: (item: Item) => ReactNode;
  renderValue: (item: Item) => ReactNode;
  placeholder: string;
  searchPlaceholder: string;
  /** Plural noun for the empty states: "customers". */
  noun: string;
  /** Shown when there is nothing to choose from at all. */
  emptyMessage?: string;
  /** Tip under a search that matched nothing. */
  emptyHint?: string;
  /** Offer 'Create "<query>"' when a search matches nobody. */
  onCreate?: (query: string) => void;
  /** Second line of the create row, e.g. "Add as a new customer". */
  createHint?: string;
  /** Makes the choice optional: while something is chosen, a first row (`clearLabel`) unsets it. */
  onClear?: () => void;
  /** The clearing row's label, e.g. "No job". */
  clearLabel?: string;
  /** Second line of the clearing row, e.g. "Not tied to a job". */
  clearHint?: string;
  disabled?: boolean;
  className?: string;
  /** Width of the popup; it is at least as wide as the trigger. */
  popupClassName?: string;
  id?: string;
}

/**
 * A select-style trigger (same height as `Input` / `Select`) that opens a
 * searchable list. Filtering is done here so every picker matches the same
 * way (see `search.ts`) and the create row is a real, keyboard-reachable option.
 * Popups stay inside a `PhoneFrame` when rendered in one.
 */
export function PickerCombobox<Item extends { id: string }>({
  groups,
  value,
  onChange,
  resolve,
  getLabel,
  getSearchIndex,
  renderOption,
  renderValue,
  placeholder,
  searchPlaceholder,
  noun,
  emptyMessage,
  emptyHint,
  onCreate,
  createHint,
  onClear,
  clearLabel = "None",
  clearHint,
  disabled,
  className,
  popupClassName,
  id,
}: PickerComboboxProps<Item>): ReactElement {
  const [query, setQuery] = useState("");
  const trimmed = query.trim();

  const sections = useMemo(() => groups.filter((group) => group.items.length > 0), [groups]);
  const index = useMemo(
    () => new Map(sections.flatMap((group) => group.items.map((item) => [item.id, getSearchIndex(item)] as const))),
    [sections, getSearchIndex],
  );
  const selected = useMemo(() => {
    if (value === undefined) return null;
    return sections.flatMap((group) => group.items).find((item) => item.id === value) ?? resolve?.(value) ?? null;
  }, [sections, value, resolve]);
  const clearable = onClear !== undefined && selected !== null;

  const visible = useMemo((): PickerGroup<Entry<Item>>[] => {
    const matched = filterGroups(sections, trimmed, (item) => index.get(item.id) ?? "");
    if (trimmed && matched.length === 0 && onCreate) return [{ label: "", items: [{ createFrom: trimmed }] }];
    if (!trimmed && clearable) return [{ label: "", items: [{ clearAs: clearLabel }] }, ...matched];
    return matched;
  }, [sections, index, trimmed, onCreate, clearable, clearLabel]);
  // The clearing row leads the list (see `visible`) and is pinned there.
  const pinned = !trimmed && clearable;

  return (
    <Combobox<Entry<Item>>
      autoHighlight
      disabled={disabled}
      filteredItems={visible}
      inputValue={query}
      isItemEqualToValue={(a, b) => entryKey(a) === entryKey(b)}
      items={sections}
      itemToStringLabel={(entry) =>
        isCreateOption(entry) ? entry.createFrom : isClearOption(entry) ? entry.clearAs : getLabel(entry)
      }
      onInputValueChange={(next, details) => {
        // Choosing an option would copy its label into the search box; the search stays the user's.
        if (details.reason !== "item-press") setQuery(next);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) setQuery("");
      }}
      onValueChange={(next) => {
        // Clearing happens through the clear row only; ignore the null Base UI may send.
        if (next === null) return;
        if (isCreateOption(next)) onCreate?.(next.createFrom);
        else if (isClearOption(next)) onClear?.();
        else onChange(next.id);
      }}
      value={selected}
    >
      <ComboboxTrigger className={className} id={id} render={<SelectButton />}>
        {selected ? renderValue(selected) : placeholder}
      </ComboboxTrigger>
      <PickerPopup aria-label={placeholder} className={popupClassName}>
        <div className="flex shrink-0 items-center gap-2 border-b px-3">
          <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <ComboboxPrimitive.Input
            aria-label={`Search ${noun}`}
            className="h-11 w-full min-w-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground/72 sm:h-9 sm:text-sm"
            placeholder={searchPlaceholder}
          />
        </div>
        <ComboboxEmpty>
          <PickerEmpty hint={emptyHint} message={emptyMessage} noun={noun} query={trimmed} />
        </ComboboxEmpty>
        {/*
          The kit's ComboboxList, composed here so its edge fade can step aside while a row is pinned — the fade
          would wash out the pinned row as the list scrolls under it.
        */}
        <ScrollArea overscrollContain scrollbarGutter scrollFade={!pinned}>
          <ComboboxPrimitive.List
            className={cn(
              "not-empty:scroll-py-1 not-empty:px-1 not-empty:py-1 in-data-has-overflow-y:pe-3",
              pinned && BELOW_PINNED,
            )}
            data-slot="combobox-list"
          >
            {(group: PickerGroup<Entry<Item>>) => {
              const clearing = group.items.some((entry) => isClearOption(entry));
              return (
                <ComboboxGroup
                  className={clearing ? PINNED_GROUP : undefined}
                  items={group.items}
                  key={group.label || (clearing ? "clear" : "options")}
                >
                  {group.label && <ComboboxGroupLabel>{group.label}</ComboboxGroupLabel>}
                  <ComboboxCollection>
                    {(entry: Entry<Item>) =>
                      isCreateOption(entry) ? (
                        <PickerOption key={entryKey(entry)} value={entry}>
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground">
                            <PlusIcon aria-hidden="true" className="size-4" />
                          </span>
                          <OptionText primary={`Create “${entry.createFrom}”`} secondary={createHint} />
                        </PickerOption>
                      ) : isClearOption(entry) ? (
                        <PickerOption key={entryKey(entry)} value={entry}>
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground">
                            <XIcon aria-hidden="true" className="size-4" />
                          </span>
                          <OptionText primary={entry.clearAs} secondary={clearHint} />
                        </PickerOption>
                      ) : (
                        <PickerOption key={entry.id} value={entry}>
                          {renderOption(entry)}
                        </PickerOption>
                      )
                    }
                  </ComboboxCollection>
                </ComboboxGroup>
              );
            }}
          </ComboboxPrimitive.List>
        </ScrollArea>
      </PickerPopup>
    </Combobox>
  );
}

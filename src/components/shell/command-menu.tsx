/**
 * Global search + command palette for the office surfaces (⌘K / Ctrl+K).
 *
 *   <CommandMenu />          Mount once inside each office layout (workspace and admin). Owns the
 *                            dialog and the ⌘K / Ctrl+K shortcut; reads the surface from the URL.
 *   <CommandMenuTrigger />   The quiet "Search…" field for the top bar (icon-only below md).
 *   useCommandMenu()         From ./command-menu-store — { open, setOpen, toggle }.
 */
import { ArrowDownIcon, ArrowUpIcon, CornerDownLeftIcon, SearchIcon, SearchXIcon } from "lucide-react";
import { Fragment, type ReactElement, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogPopup,
  CommandDialogPrimitive,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPanel,
  CommandSeparator,
} from "@/components/ui/command";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { useCurrentCompany } from "@/store";
import {
  type CommandEntry,
  type CommandSection,
  Highlight,
  searchSections,
  tokenize,
  tokensMissingFrom,
} from "./command-menu-search";
import { type CommandSurface, useCommandSections } from "./command-menu-sections";
import { useCommandMenu } from "./command-menu-store";

const IS_APPLE =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

/** "⌘K" on Apple devices, "Ctrl K" elsewhere. */
function ShortcutKbd({ className }: { className?: string }): ReactElement {
  return (
    <KbdGroup className={className}>
      <Kbd>{IS_APPLE ? "⌘" : "Ctrl"}</Kbd>
      <Kbd>K</Kbd>
    </KbdGroup>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

/** ⌘K / Ctrl+K toggles the menu — except while typing in a field other than the menu's own input. */
function useCommandShortcut(): void {
  const toggle = useCommandMenu((state) => state.toggle);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.isComposing || event.altKey || event.shiftKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      const target = event.target;
      const inOwnInput = target instanceof HTMLElement && target.closest("[data-slot=command-dialog-popup]") !== null;
      if (isTypingTarget(target) && !inOwnInput) return;
      event.preventDefault();
      toggle();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);
}

function surfaceFromPath(pathname: string): CommandSurface {
  return pathname === paths.admin.root || pathname.startsWith(`${paths.admin.root}/`) ? "admin" : "workspace";
}

export interface CommandMenuProps {
  /** Overrides the surface read from the URL (the dev bench uses it to preview the admin menu). */
  surface?: CommandSurface;
}

export function CommandMenu({ surface }: CommandMenuProps): ReactElement {
  const open = useCommandMenu((state) => state.open);
  const setOpen = useCommandMenu((state) => state.setOpen);
  const returnFocus = useCommandMenu((state) => state.returnFocus);
  const { pathname } = useLocation();
  useCommandShortcut();

  return (
    <CommandDialog onOpenChange={setOpen} open={open}>
      <CommandDialogPopup
        className={cn(
          "sm:max-h-[min(30rem,80dvh)] sm:max-w-[40rem]",
          // Phones: a full-width sheet hanging from the top edge, as tall as the screen allows.
          "max-sm:fixed max-sm:inset-x-2 max-sm:top-[max(--spacing(2),env(safe-area-inset-top))] max-sm:max-h-[calc(100dvh-(--spacing(4)))] max-sm:w-auto max-sm:max-w-none",
        )}
        // Back to what had focus before (if it is still on the page); else Base UI's default.
        finalFocus={() => (returnFocus?.isConnected ? returnFocus : true)}
      >
        <CommandDialogPrimitive.Title className="sr-only">Search and commands</CommandDialogPrimitive.Title>
        <CommandMenuContent onDone={() => setOpen(false)} surface={surface ?? surfaceFromPath(pathname)} />
      </CommandDialogPopup>
    </CommandDialog>
  );
}

const PLACEHOLDER: Record<CommandSurface, string> = {
  workspace: "Search pages, customers, leads, jobs and estimates…",
  admin: "Search pages and companies…",
};

function CommandMenuContent({ surface, onDone }: { surface: CommandSurface; onDone: () => void }): ReactElement {
  // Lives inside the popup, so the query starts empty every time the menu opens.
  const [query, setQuery] = useState("");
  const roomy = useMediaQuery("sm");
  const company = useCurrentCompany();
  const sections = useCommandSections(surface);
  const results = useMemo(() => searchSections(sections, query), [sections, query]);
  const tokens = useMemo(() => tokenize(query), [query]);

  function select(entry: CommandEntry): void {
    onDone();
    entry.perform();
  }

  return (
    <Command
      items={results}
      itemToStringValue={(item) => (isEntry(item) ? item.label : "")}
      mode="none"
      onValueChange={(value, details) => {
        // Picking an item would copy its label into the field; the menu closes instead.
        if (details.reason !== "item-press") setQuery(value);
      }}
      value={query}
    >
      <div className="flex items-center gap-1 pe-2 sm:pe-0">
        <div className="min-w-0 flex-1">
          <CommandInput
            aria-label="Search"
            className="max-sm:*:data-[slot=autocomplete-input]:h-11 max-sm:*:data-[slot=autocomplete-input]:leading-11"
            placeholder={roomy ? PLACEHOLDER[surface] : "Search…"}
          />
        </div>
        <CommandDialogPrimitive.Close render={<Button className="sm:hidden" size="sm" variant="ghost" />}>
          Cancel
        </CommandDialogPrimitive.Close>
      </div>
      <CommandPanel className="flex min-h-0 flex-1 flex-col">
        <CommandEmpty className="text-foreground not-empty:py-0">
          <EmptyState
            compact
            description={
              surface === "workspace"
                ? "Try a customer’s name, a job or estimate number or a page such as Schedule."
                : "Try a company name, a city or a page such as Plans & billing."
            }
            icon={SearchXIcon}
            title={`No results for “${query.trim()}”`}
          />
        </CommandEmpty>
        <CommandList className="flex-1">
          {(section: CommandSection) => (
            <Fragment key={section.label}>
              <CommandGroup items={section.items}>
                <CommandGroupLabel>{section.label}</CommandGroupLabel>
                <CommandCollection>
                  {(entry: CommandEntry) => <CommandRow entry={entry} key={entry.id} onSelect={select} tokens={tokens} />}
                </CommandCollection>
              </CommandGroup>
              <CommandSeparator />
            </Fragment>
          )}
        </CommandList>
      </CommandPanel>
      <CommandFooter>
        <div className="flex items-center gap-4 max-sm:hidden pointer-coarse:hidden">
          <span className="flex items-center gap-1.5">
            <KbdGroup>
              <Kbd aria-label="Up arrow">
                <ArrowUpIcon />
              </Kbd>
              <Kbd aria-label="Down arrow">
                <ArrowDownIcon />
              </Kbd>
            </KbdGroup>
            Navigate
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd aria-label="Enter">
              <CornerDownLeftIcon />
            </Kbd>
            Open
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Esc</Kbd>
            Close
          </span>
        </div>
        <span className="min-w-0 truncate max-sm:w-full max-sm:text-center pointer-coarse:w-full pointer-coarse:text-center">
          {surface === "admin" ? "Searching the platform" : `Searching ${company.name}`}
        </span>
      </CommandFooter>
    </Command>
  );
}

function isEntry(item: unknown): item is CommandEntry {
  return typeof item === "object" && item !== null && "perform" in item && "label" in item;
}

function CommandRow({
  entry,
  tokens,
  onSelect,
}: {
  entry: CommandEntry;
  tokens: string[];
  onSelect: (entry: CommandEntry) => void;
}): ReactElement {
  return (
    <CommandItem className="gap-3 pointer-coarse:min-h-12 sm:min-h-9" onClick={() => onSelect(entry)} value={entry}>
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center text-muted-foreground [&>svg:not([class*='size-'])]:size-4"
      >
        {entry.icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-2">
        <span className="max-w-full truncate sm:max-w-[65%] sm:shrink-0">
          <Highlight text={entry.label} tokens={tokens} />
        </span>
        {entry.hint && (
          <span className="min-w-0 truncate text-muted-foreground text-xs sm:flex-1 sm:text-[13px]">
            <Highlight text={entry.hint} tokens={tokensMissingFrom(entry.label, tokens)} wordStartsOnly />
          </span>
        )}
      </span>
      {entry.meta && <span className="flex shrink-0 items-center">{entry.meta}</span>}
    </CommandItem>
  );
}

/** The quiet "Search…" field for the top bar. Icon-only below md. */
export function CommandMenuTrigger({ className }: { className?: string }): ReactElement {
  const setOpen = useCommandMenu((state) => state.setOpen);
  // md and up: an input-looking field; below: an icon button with a tooltip.
  const wide = useMediaQuery("md");
  return (
    <Tooltip disabled={wide}>
      <TooltipTrigger
        render={
          <Button
            aria-keyshortcuts={IS_APPLE ? "Meta+K" : "Control+K"}
            aria-label="Search"
            className={cn(
              wide && "w-56 justify-start gap-2 pe-1.5 font-normal text-muted-foreground hover:text-foreground lg:w-64",
              className,
            )}
            onClick={() => setOpen(true)}
            size={wide ? "default" : "icon"}
            variant={wide ? "outline" : "ghost"}
          />
        }
      >
        <SearchIcon />
        {wide && (
          <>
            <span className="flex-1 text-start">Search…</span>
            {/* A touch tablet has no keyboard to press it on. */}
            <ShortcutKbd className="pointer-coarse:hidden" />
          </>
        )}
      </TooltipTrigger>
      <TooltipPopup>Search</TooltipPopup>
    </Tooltip>
  );
}

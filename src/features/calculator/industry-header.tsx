import { EllipsisIcon, EyeIcon, RocketIcon, RotateCcwIcon, SlidersHorizontalIcon } from "lucide-react";
import { type ReactElement, useId, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatStrip } from "@/components/shared/stat-card";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { money, number, plural } from "@/lib/format";
import type { IndustryModule } from "@/types";
import type { CalculatorStats } from "./lib/stats";

export interface IndustryHeaderProps {
  module: IndustryModule;
  published: boolean;
  /** Services customers can pick (in scope). */
  services: number;
  bounds: { from: number; upTo: number };
  stats: CalculatorStats;
  /** "Bathroom remodels only" when the platform narrowed the module. */
  scopeNote?: string;
  /** What customers price, in a sentence: "HVAC work", "bathroom remodels". */
  workLabel: string;
  /** The workspace is suspended: its estimate page takes no requests until it is reactivated. */
  paused?: boolean;
  onPublishedChange: (published: boolean) => void;
  onReset: () => void;
  onOpenSettings: () => void;
}

function MoreMenu({ moduleName, onReset, onOpenSettings }: { moduleName: string; onReset: () => void; onOpenSettings: () => void }): ReactElement {
  return (
    <Menu>
      <Tooltip>
        <TooltipTrigger
          render={
            <MenuTrigger
              render={<Button aria-label={`More for the ${moduleName} calculator`} className="-me-1.5" size="icon-sm" variant="ghost" />}
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipPopup>More</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={MENU_POPUP}>
        <MenuItem onClick={onOpenSettings}>
          <SlidersHorizontalIcon aria-hidden="true" />
          Calculator settings
        </MenuItem>
        <MenuItem onClick={onReset} variant="destructive">
          <RotateCcwIcon aria-hidden="true" />
          Reset to industry defaults
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

/**
 * The selected industry at a glance: live or not (and what that means), how
 * the calculator is doing, and the price span it quotes. A calculator that was
 * just switched on arrives unpublished and gets a friendly "review and
 * publish" panel instead of a bare switch.
 */
export function IndustryHeader({
  module,
  published,
  services,
  bounds,
  stats,
  scopeNote,
  workLabel,
  paused = false,
  onPublishedChange,
  onReset,
  onOpenSettings,
}: IndustryHeaderProps): ReactElement {
  const id = useId();
  const [confirmingReset, setConfirmingReset] = useState(false);
  const range = services > 0 ? `${money(bounds.from)} – ${money(bounds.upTo)}` : "—";
  const resetDialog = (
    <ConfirmDialog
      confirmLabel="Reset calculator"
      description={`Your ${module.name} services, questions and prices are replaced with the standard ${module.name} flows${scopeNote ? ` (${scopeNote.toLowerCase()})` : ""}. ${published ? "It stays published." : "It stays unpublished."}`}
      destructive
      onConfirm={onReset}
      onOpenChange={setConfirmingReset}
      open={confirmingReset}
      title={`Reset the ${module.name} calculator?`}
    />
  );

  if (!published) {
    return (
      <Card className="gap-4 p-4 sm:flex-row sm:items-start sm:gap-5 sm:p-5" data-testid="calculator-review">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-info/8 text-info-foreground dark:bg-info/16"
        >
          <RocketIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <h2 className="font-semibold text-base tracking-tight">Review and publish your {module.name} calculator</h2>
            <MoreMenu moduleName={module.name} onOpenSettings={onOpenSettings} onReset={() => setConfirmingReset(true)} />
          </div>
          <p className="max-w-[68ch] text-pretty text-muted-foreground text-sm">
            {services > 0 ? (
              <>
                Customers can’t see it yet. Once it’s live, homeowners pick from {plural(services, "service")}, answer a
                few questions and get a price between <span className="nums text-foreground">{money(bounds.from)}</span>{" "}
                and <span className="nums text-foreground">{money(bounds.upTo)}</span> — every request lands in your
                pipeline as a new lead.
              </>
            ) : (
              "Customers can’t see it yet. Add a service below, check its questions and prices, then publish."
            )}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button disabled={services === 0} onClick={() => onPublishedChange(true)}>
              <RocketIcon aria-hidden="true" />
              Publish calculator
            </Button>
            <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
              <EyeIcon aria-hidden="true" className="size-3.5" />
              Check the prices below and try it in the preview first.
            </span>
          </div>
        </div>
        {resetDialog}
      </Card>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Card className="flex-row items-start gap-3 p-4">
        <Switch
          aria-describedby={`${id}consequence`}
          checked={published}
          className="mt-0.5"
          id={`${id}published`}
          onCheckedChange={onPublishedChange}
        />
        <div className="min-w-0 flex-1">
          <label className="cursor-pointer font-medium text-sm" htmlFor={`${id}published`}>
            Published
          </label>
          <p className="text-pretty text-muted-foreground text-xs leading-5" id={`${id}consequence`}>
            {paused
              ? "Paused while the workspace is suspended — your estimate page asks homeowners to call until it’s reactivated."
              : services > 0
                ? `Live on your estimate page — homeowners can price ${workLabel} any time. Switch off to take it down.`
                : "Live, but there are no services to pick — customers won’t see it until you add one."}
          </p>
        </div>
        <MoreMenu moduleName={module.name} onOpenSettings={onOpenSettings} onReset={() => setConfirmingReset(true)} />
      </Card>
      <StatStrip
        size="compact"
        items={[
          { label: "Submissions", value: number(stats.submissions), hint: "30 days" },
          {
            label: "Won from calculator",
            value: stats.leads > 0 ? number(stats.won) : "—",
            hint: stats.leads > 0 ? `of ${number(stats.leads)} on record` : undefined,
          },
          { label: "Average estimate", value: stats.average !== undefined ? money(stats.average) : "—" },
          { label: "Price range", value: range },
        ]}
      />
      {resetDialog}
    </div>
  );
}

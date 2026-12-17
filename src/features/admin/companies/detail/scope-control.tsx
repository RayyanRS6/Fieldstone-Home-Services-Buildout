import { ListFilterIcon, RotateCcwIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverDescription, PopoverPopup, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-media-query";
import { plural } from "@/lib/format";
import { notify } from "@/lib/notify";
import { describeScope, type ModuleCatalog, usePlatformStore } from "@/store";
import type { Company, IndustryModule } from "@/types";
import { ScopeChecklist } from "../wizard/scope-checklist";

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Narrow or widen a module, with the toast that says what the company now sees. */
export function applyScope(company: Company, mod: IndustryModule, categoryIds: readonly string[] | null): void {
  const all = mod.serviceCategories.length;
  const whole = categoryIds === null || categoryIds.length === all;
  usePlatformStore.getState().setServiceScope(company.id, mod.id, whole ? null : [...categoryIds]);
  if (whole) {
    notify.success(
      `${mod.name} restored to all service lines`,
      `${company.name} sees every ${mod.name === "HVAC" ? "HVAC" : mod.name.toLowerCase()} service, template, price and calculator flow again.`,
    );
    return;
  }
  const names = mod.serviceCategories.filter((c) => categoryIds.includes(c.id)).map((c) => c.name);
  notify.success(
    `${mod.name} narrowed to ${joinNames(names)}`,
    `${company.name} now sees only ${joinNames(names).toLowerCase()} — services, templates, pricing and calculator flows.`,
  );
}

/**
 * The "Service lines" control of an activated module: what the company has
 * ("All 6 service lines" or "Bathroom remodels only · 1 of 6") and a chooser,
 * at least one ticked — a popover on larger screens, a bottom drawer with the
 * Apply button pinned on phones.
 */
export function ScopeControl({ company, entry }: { company: Company; entry: ModuleCatalog }): ReactElement {
  const mod = entry.module;
  const all = mod.serviceCategories.length;
  const granted = entry.granted.map((c) => c.id);
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<string[]>(granted);

  const onOpenChange = (next: boolean): void => {
    // Every opening starts from what the company has now.
    if (next) setSelection(granted);
    setOpen(next);
  };

  const unchanged = selection.length === granted.length && selection.every((id) => granted.includes(id));
  const title = `${mod.name} service lines`;
  const description = `${company.name} sees only the lines ticked here — in pickers, the price book, templates and the calculator. At least one stays on.`;
  const triggerLabel = entry.scoped ? "Change" : "Choose…";

  const checklist = (
    <ScopeChecklist
      className="-mx-2.5"
      module={mod}
      onChange={(ids) => {
        if (ids.length > 0) setSelection(ids);
      }}
      value={selection}
    />
  );
  const selectAll = (
    <Button
      disabled={selection.length === all}
      onClick={() => setSelection(mod.serviceCategories.map((c) => c.id))}
      size={isMobile ? "default" : "sm"}
      variant="ghost"
    >
      Select all
    </Button>
  );
  const apply = (
    <Button
      disabled={unchanged}
      onClick={() => {
        applyScope(company, mod, selection);
        setOpen(false);
      }}
      size={isMobile ? "default" : "sm"}
    >
      Apply
    </Button>
  );

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
      <span className="min-w-0 font-medium text-sm">{entry.scoped ? describeScope(entry) : `All ${all} service lines`}</span>
      {entry.scoped && (
        <Badge className="nums" size="sm" variant="outline">
          {granted.length} of {all}
        </Badge>
      )}
      <span className="ms-auto flex items-center gap-1">
        {entry.scoped && (
          <Button className="text-muted-foreground" onClick={() => applyScope(company, mod, null)} size="sm" variant="ghost">
            <RotateCcwIcon aria-hidden="true" />
            All lines
          </Button>
        )}
        {isMobile ? (
          <>
            <Button onClick={() => onOpenChange(true)} size="sm" variant="outline">
              <ListFilterIcon aria-hidden="true" />
              {triggerLabel}
            </Button>
            <ResponsiveSheet
              description={description}
              footer={
                <>
                  {selectAll}
                  {apply}
                </>
              }
              onOpenChange={onOpenChange}
              open={open}
              title={title}
            >
              {checklist}
            </ResponsiveSheet>
          </>
        ) : (
          <Popover onOpenChange={onOpenChange} open={open}>
            <PopoverTrigger render={<Button size="sm" variant="outline" />}>
              <ListFilterIcon aria-hidden="true" />
              {triggerLabel}
            </PopoverTrigger>
            <PopoverPopup align="end" className="w-[min(24rem,calc(100vw-2rem))]">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <PopoverTitle className="font-semibold text-sm">{title}</PopoverTitle>
                  <PopoverDescription className="text-muted-foreground text-xs">{description}</PopoverDescription>
                </div>
                {checklist}
                <div className="flex items-center justify-between gap-2 border-t pt-3">
                  {selectAll}
                  <span className="nums ms-auto text-muted-foreground text-xs">{plural(selection.length, "line")}</span>
                  {apply}
                </div>
              </div>
            </PopoverPopup>
          </Popover>
        )}
      </span>
    </div>
  );
}

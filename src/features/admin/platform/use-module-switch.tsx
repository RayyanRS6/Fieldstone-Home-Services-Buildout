import { type ReactElement, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { MODULE_BY_ID } from "@/data/modules";
import { money } from "@/lib/format";
import { notify } from "@/lib/notify";
import { usePlatformStore } from "@/store";
import type { Company, ModuleId } from "@/types";
import { moduleScope, mrrChange } from "./selectors";

/** The question being asked, worded when it was asked so it does not change while the dialog closes. */
interface PendingSwitch {
  companyId: string;
  moduleId: ModuleId;
  title: string;
  description: string;
  done: string;
}

export interface ModuleSwitch {
  /** Activates straight away; asks first before a module is turned off. */
  request: (company: Company, moduleId: ModuleId) => void;
  /** The confirmation for turning a module off — render it once, anywhere in the page. */
  dialog: ReactElement;
}

function billNote(change: number): string {
  if (change > 0) return `Adds ${money(change)}/mo to their bill.`;
  if (change < 0) return `Their bill drops by ${money(-change)}/mo.`;
  return "Their bill does not change.";
}

/**
 * Switching an industry module on or off for a company. Activation copies the
 * module's price book, templates and an unpublished calculator into the
 * workspace (the store does that) and is confirmed with a toast; turning a
 * module off takes services away from a working business, so it asks first.
 * Seat limit and MRR follow by themselves.
 */
export function useModuleSwitch(): ModuleSwitch {
  const toggleModule = usePlatformStore((s) => s.toggleModule);
  const [pending, setPending] = useState<PendingSwitch | null>(null);
  const [open, setOpen] = useState(false);

  const request = (company: Company, moduleId: ModuleId): void => {
    const mod = MODULE_BY_ID[moduleId];
    const change = mrrChange(company, moduleId);

    if (!company.modules.includes(moduleId)) {
      // The store writes the "Module activated" audit entry, which the companies tab reads as "since".
      toggleModule(company.id, moduleId);
      notify.success(
        `${mod.name} activated for ${company.name}`,
        `Price book, templates and a draft calculator were copied in. ${billNote(change)}`,
      );
      return;
    }

    const scope = moduleScope(company, mod);
    setPending({
      companyId: company.id,
      moduleId,
      title: `Turn off ${mod.name} for ${company.name}?`,
      description: [
        `${company.name} loses its ${mod.name} services, price book, templates and calculator. Customers, jobs and estimates stay.`,
        scope.scoped ? `The “${scope.label}” limit is cleared too, so turning it back on grants every service line.` : "",
        billNote(change),
      ]
        .filter(Boolean)
        .join(" "),
      done: `${mod.name} turned off for ${company.name}`,
    });
    setOpen(true);
  };

  const dialog = (
    <ConfirmDialog
      confirmLabel="Turn off"
      description={pending?.description}
      destructive
      onConfirm={() => {
        if (!pending) return;
        const company = usePlatformStore.getState().companies.find((c) => c.id === pending.companyId);
        if (!company?.modules.includes(pending.moduleId)) return;
        toggleModule(pending.companyId, pending.moduleId);
        notify.success(pending.done);
      }}
      onOpenChange={setOpen}
      open={open}
      title={pending?.title ?? "Turn off this module?"}
    />
  );

  return { request, dialog };
}

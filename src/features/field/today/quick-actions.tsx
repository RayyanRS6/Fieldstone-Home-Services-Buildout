import { CameraIcon, type LucideIcon, NotebookPenIcon, ReceiptTextIcon, UserPlusIcon } from "lucide-react";
import { type CSSProperties, type ReactElement, useState } from "react";
import type { Address } from "@/types";
import { ExpenseSheet } from "./expense-sheet";
import { JobNoteSheet } from "./job-note-sheet";
import { JobPhotoSheet } from "./job-photo-sheet";
import { QuickLeadSheet } from "./quick-lead-sheet";

type QuickSheet = "note" | "photo" | "lead" | "expense";

interface QuickAction {
  sheet: QuickSheet;
  icon: LucideIcon;
  label: string;
  hint: string;
}

const ACTIONS: readonly QuickAction[] = [
  { sheet: "note", icon: NotebookPenIcon, label: "Add a note", hint: "To one of your jobs" },
  { sheet: "photo", icon: CameraIcon, label: "Add photo", hint: "Before, during, after" },
  { sheet: "lead", icon: UserPlusIcon, label: "New lead", hint: "Spotted a need" },
  { sheet: "expense", icon: ReceiptTextIcon, label: "Log expense", hint: "Parts, fuel, tools" },
];

function QuickTile({ action, index, onOpen }: { action: QuickAction; index: number; onOpen: () => void }): ReactElement {
  const Icon = action.icon;
  return (
    <button
      className="flex min-h-28 animate-enter cursor-pointer flex-col justify-between gap-4 rounded-2xl border bg-card p-4 text-left text-card-foreground shadow-xs/5 outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] active:bg-accent/60"
      onClick={onOpen}
      style={{ "--i": index } as CSSProperties}
      type="button"
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-foreground">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-[15px] leading-5">{action.label}</span>
        <span className="truncate text-[13px] text-muted-foreground leading-5">{action.hint}</span>
      </span>
    </button>
  );
}

export interface QuickActionsProps {
  /** The job in hand, preselected in the job sheets. */
  jobId?: string;
  /** The customer in hand, preselected for a new lead. */
  customerId?: string;
  /** Where the technician is — someone new added as a lead gets this city. */
  near?: Address;
}

/** Four big tiles for what a technician logs between stops, each opening its sheet. */
export function QuickActions({ jobId, customerId, near }: QuickActionsProps): ReactElement {
  const [open, setOpen] = useState<QuickSheet | null>(null);
  const sheetProps = (sheet: QuickSheet) => ({
    open: open === sheet,
    onOpenChange: (next: boolean) => setOpen(next ? sheet : null),
  });

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {ACTIONS.map((action, index) => (
          <QuickTile action={action} index={index} key={action.sheet} onOpen={() => setOpen(action.sheet)} />
        ))}
      </div>
      <JobNoteSheet jobId={jobId} {...sheetProps("note")} />
      <JobPhotoSheet jobId={jobId} {...sheetProps("photo")} />
      <QuickLeadSheet customerId={customerId} near={near} {...sheetProps("lead")} />
      <ExpenseSheet jobId={jobId} {...sheetProps("expense")} />
    </>
  );
}

import { CameraIcon, type LucideIcon, NotebookPenIcon, ReceiptTextIcon } from "lucide-react";
import type { CSSProperties, ReactElement } from "react";

export type JobQuickSheet = "note" | "photo" | "expense";

const ACTIONS: readonly { sheet: JobQuickSheet; icon: LucideIcon; label: string }[] = [
  { sheet: "note", icon: NotebookPenIcon, label: "Add note" },
  { sheet: "photo", icon: CameraIcon, label: "Add photo" },
  { sheet: "expense", icon: ReceiptTextIcon, label: "Log expense" },
];

/** Three big tiles for what a technician logs on a job — each opens its sheet. */
export function JobQuickActions({ onOpen }: { onOpen: (sheet: JobQuickSheet) => void }): ReactElement {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {ACTIONS.map((action, index) => {
        const Icon = action.icon;
        return (
          <button
            className="flex min-h-[5.75rem] min-w-0 animate-enter cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border bg-card px-2 py-3 text-center text-card-foreground shadow-xs/5 outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] active:bg-accent/60"
            key={action.sheet}
            onClick={() => onOpen(action.sheet)}
            style={{ "--i": index } as CSSProperties}
            type="button"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-foreground">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <span className="max-w-full truncate font-medium text-sm leading-5">{action.label}</span>
          </button>
        );
      })}
    </div>
  );
}

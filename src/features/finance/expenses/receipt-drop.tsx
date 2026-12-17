import { FileCheck2Icon, ImageUpIcon } from "lucide-react";
import { type DragEvent, type ReactElement, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ReceiptDropProps {
  attached: boolean;
  onChange: (attached: boolean) => void;
  /** Shown for an attached receipt that was not dropped as a file. */
  fallbackName: string;
}

/**
 * Where a receipt photo goes. The prototype keeps no files: dropping one, or
 * clicking the zone, marks the expense as having its receipt on file.
 */
export function ReceiptDrop({ attached, onChange, fallbackName }: ReceiptDropProps): ReactElement {
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | undefined>(undefined);

  const accept = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setDragging(false);
    setFileName(event.dataTransfer.files[0]?.name);
    onChange(true);
  };

  if (attached) {
    return (
      <div className="flex min-h-14 items-center gap-3 rounded-xl border bg-muted/40 px-3.5 py-2.5">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success/8 text-success-foreground dark:bg-success/16"
        >
          <FileCheck2Icon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium text-sm leading-5">Receipt attached</span>
          <span className="truncate text-muted-foreground text-xs leading-4">{fileName ?? fallbackName}</span>
        </span>
        <Button
          className="-me-1"
          onClick={() => {
            setFileName(undefined);
            onChange(false);
          }}
          size="sm"
          variant="ghost"
        >
          Remove
        </Button>
      </div>
    );
  }

  return (
    <button
      className={cn(
        "flex min-h-24 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-4 text-center outline-none transition-colors duration-150 ease-(--ease-out-quint) hover:border-ring/48 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring",
        dragging && "border-ring/64 bg-accent/60",
      )}
      onClick={() => onChange(true)}
      onDragLeave={() => setDragging(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDrop={accept}
      type="button"
    >
      <ImageUpIcon aria-hidden="true" className="size-5 text-muted-foreground" />
      <span className="font-medium text-sm">Drop a photo of the receipt, or click to attach</span>
      <span className="text-muted-foreground text-xs">JPG, PNG or PDF, kept with the expense</span>
    </button>
  );
}

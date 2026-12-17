import type { ReactElement } from "react";
import { cn } from "@/lib/utils";

/** `{{ contact.first_name }}` — a GoHighLevel merge field. The capture group keeps the tokens in `split`. */
const MERGE_FIELD = /(\{\{\s*[\w.]+\s*\}\})/g;

/**
 * A workflow message as written in GoHighLevel, with its merge fields drawn as
 * tokens so it is obvious what gets filled in per contact.
 *
 * @example
 * <MergeText text="Hi {{contact.first_name}}, your estimate is ready." />
 */
export function MergeText({ text, className }: { text: string; className?: string }): ReactElement {
  const parts = text.split(MERGE_FIELD);
  return (
    <span className={cn("[overflow-wrap:anywhere]", className)}>
      {/* `split` with a capture group alternates text and tokens, so odd indexes are merge fields. */}
      {parts.map((part, index) =>
        index % 2 === 1 ? <MergeToken field={part.replace(/[{}\s]/g, "")} key={index} /> : part,
      )}
    </span>
  );
}

function MergeToken({ field }: { field: string }): ReactElement {
  return (
    <span
      className="box-decoration-clone rounded-[5px] bg-info/8 px-1 py-px font-mono text-[0.86em] text-info-foreground dark:bg-info/16"
      title={`Merge field: ${field}`}
    >
      <span className="opacity-56">{"{{"}</span>
      {field}
      <span className="opacity-56">{"}}"}</span>
    </span>
  );
}

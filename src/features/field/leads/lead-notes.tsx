import { CheckIcon } from "lucide-react";
import { type ReactElement, useId, useState } from "react";
import { FieldSection, useFieldActions } from "@/components/shell/field-screen";
import { Textarea } from "@/components/ui/textarea";
import type { Lead } from "@/types";

/**
 * The lead's notes as one text field, saved quietly when it loses focus —
 * the office pipeline and GoHighLevel get the same text.
 */
export function LeadNotes({ lead }: { lead: Lead }): ReactElement {
  const actions = useFieldActions();
  const id = useId();
  // A draft while typing; the lead's own notes otherwise.
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const value = draft ?? lead.notes;

  const save = (): void => {
    if (draft === null) return;
    const next = draft.trim();
    setDraft(null);
    if (next === lead.notes.trim()) return;
    actions.updateLead(lead.id, { notes: next }, { silent: true });
    setSaved(true);
  };

  return (
    <FieldSection
      action={
        saved ? (
          <span className="inline-flex animate-enter items-center gap-1 text-[13px]" role="status">
            <CheckIcon aria-hidden="true" className="size-3.5" />
            Saved
          </span>
        ) : undefined
      }
      title={<label htmlFor={id}>Notes</label>}
    >
      <Textarea
        className="min-h-28 text-[15px] leading-6 sm:text-[15px]"
        id={id}
        onBlur={save}
        onChange={(event) => {
          setDraft(event.target.value);
          setSaved(false);
        }}
        placeholder="What they asked for, access, pets, the best time to call…"
        value={value}
      />
    </FieldSection>
  );
}

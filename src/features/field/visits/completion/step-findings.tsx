import { PlusIcon, XIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { FormField } from "@/components/shared/form-field";
import { FieldIconButton } from "@/components/shell/field-screen";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Appointment } from "@/types";
import { draftId, type FindingRow, type VisitDraft } from "./flow-model";
import { type FindingPreset, findingPresets, starterPhrases } from "./presets";

/** Thumb-sized inputs, also inside the desktop phone frame (where `sm:` sizes would apply). */
const BIG_INPUT = "text-base sm:text-base [&_input]:h-11 [&_input]:leading-11 sm:[&_input]:h-11 sm:[&_input]:leading-11";

const CHIP =
  "inline-flex min-h-11 cursor-pointer select-none items-center gap-1.5 rounded-full border bg-background px-3.5 py-2 font-medium text-[15px] leading-5 outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96] dark:bg-input/32 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";

function Starters({ phrases, onPick }: { phrases: readonly string[]; onPick: (phrase: string) => void }): ReactElement | null {
  if (phrases.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="px-1 text-[13px] text-muted-foreground leading-5">Tap to add</p>
      <ul aria-label="Suggested phrases" className="flex flex-col gap-2">
        {phrases.map((phrase) => (
          <li key={phrase}>
            <button
              className="flex min-h-11 w-full cursor-pointer items-start gap-2.5 rounded-xl border border-dashed bg-background px-3 py-2.5 text-left text-sm leading-5 outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] dark:bg-input/32"
              onClick={() => onPick(phrase)}
              type="button"
            >
              <PlusIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="text-pretty">{phrase}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FindingRowEditor({
  row,
  autoFocus,
  onChange,
  onRemove,
}: {
  row: FindingRow;
  autoFocus: boolean;
  onChange: (patch: Partial<FindingRow>) => void;
  onRemove: () => void;
}): ReactElement {
  const name = row.label.trim() || "this finding";
  const remove = (
    <FieldIconButton className="-me-2 shrink-0" icon={<XIcon />} label={`Remove ${name}`} onClick={onRemove} />
  );

  if (row.custom) {
    return (
      <li className="flex items-start gap-1 border-t py-3 ps-4 pe-2 first:border-t-0">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Input
            aria-label="What you measured"
            autoFocus={autoFocus}
            className={BIG_INPUT}
            onChange={(event) => onChange({ label: event.target.value })}
            placeholder="What, e.g. Attic access"
            value={row.label}
          />
          <Input
            aria-label={`${name} value`}
            className={BIG_INPUT}
            onChange={(event) => onChange({ value: event.target.value })}
            placeholder="Value, e.g. Pull-down stair, 22 in. hatch"
            value={row.value}
          />
        </div>
        {remove}
      </li>
    );
  }

  return (
    <li className="flex items-end gap-1 border-t py-3 ps-4 pe-2 first:border-t-0">
      <FormField className="flex-1" label={row.label}>
        <Input
          autoFocus={autoFocus}
          className={BIG_INPUT}
          onChange={(event) => onChange({ value: event.target.value })}
          placeholder={row.example ? `e.g. ${row.example}` : undefined}
          value={row.value}
        />
      </FormField>
      {remove}
    </li>
  );
}

/**
 * Step 2 — what the technician found: a short summary (with starter phrases
 * for the trade) and the measurements the office prices from, as label + value rows.
 */
export function FindingsStep({
  stop,
  draft,
  onChange,
  error,
}: {
  stop: Appointment;
  draft: VisitDraft;
  onChange: (patch: Partial<VisitDraft>) => void;
  error: string | undefined;
}): ReactElement {
  // The row just added gets the focus, so the keyboard opens on its value.
  const [focusId, setFocusId] = useState<string | undefined>(undefined);
  const phrases = starterPhrases(stop.moduleId, stop.type).filter((phrase) => !draft.summary.includes(phrase));
  const used = new Set(draft.findings.map((row) => row.label.trim().toLowerCase()));
  const presets = findingPresets(stop.moduleId).filter((preset) => !used.has(preset.label.toLowerCase()));

  const addPhrase = (phrase: string): void => {
    const current = draft.summary.trimEnd();
    onChange({ summary: current ? `${current} ${phrase}` : phrase });
  };

  const addRow = (preset: FindingPreset | undefined): void => {
    const row: FindingRow = {
      id: draftId("finding"),
      label: preset?.label ?? "",
      value: "",
      custom: preset === undefined,
      example: preset?.example,
    };
    onChange({ findings: [...draft.findings, row] });
    setFocusId(row.id);
  };

  const updateRow = (id: string, patch: Partial<FindingRow>): void =>
    onChange({ findings: draft.findings.map((row) => (row.id === id ? { ...row, ...patch } : row)) });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <FormField error={error} label="Summary for the office">
          <Textarea
            className="text-base sm:text-base [&_textarea]:min-h-28"
            onChange={(event) => onChange({ summary: event.target.value })}
            placeholder="What you found and what the customer wants"
            value={draft.summary}
          />
        </FormField>
        <Starters onPick={addPhrase} phrases={phrases} />
      </div>

      <section aria-labelledby="findings-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5 px-1">
          <h3 className="font-semibold text-[15px] tracking-tight" id="findings-heading">
            Measurements
          </h3>
          <p className="text-[13px] text-muted-foreground leading-5">The numbers the office prices from.</p>
        </div>
        {draft.findings.length > 0 && (
          <ul className="min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
            {draft.findings.map((row) => (
              <FindingRowEditor
                autoFocus={row.id === focusId}
                key={row.id}
                onChange={(patch) => updateRow(row.id, patch)}
                onRemove={() => onChange({ findings: draft.findings.filter((item) => item.id !== row.id) })}
                row={row}
              />
            ))}
          </ul>
        )}
        <div aria-label="Add a measurement" className="flex flex-wrap gap-2" role="group">
          {presets.map((preset) => (
            <button className={CHIP} key={preset.label} onClick={() => addRow(preset)} type="button">
              <PlusIcon aria-hidden="true" />
              {preset.label}
            </button>
          ))}
          <button className={CHIP} onClick={() => addRow(undefined)} type="button">
            <PlusIcon aria-hidden="true" />
            Something else
          </button>
        </div>
      </section>
    </div>
  );
}

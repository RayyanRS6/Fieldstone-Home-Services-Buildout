import { type ReactElement, useState } from "react";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { PercentInput } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { percent } from "@/lib/format";
import type { CalculatorConfig } from "@/types";

type SettingsDraft = Pick<CalculatorConfig, "headline" | "intro" | "rangePct" | "disclaimer">;

const MAX_RANGE = 0.5;

function draftOf(config: CalculatorConfig): SettingsDraft {
  return { headline: config.headline, intro: config.intro, rangePct: config.rangePct, disclaimer: config.disclaimer };
}

export interface CalculatorSettingsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moduleName: string;
  config: CalculatorConfig;
  onSave: (settings: SettingsDraft) => void;
}

/** The page-level wording of one industry's calculator, and how wide its price range is. */
export function CalculatorSettingsSheet({ open, onOpenChange, moduleName, config, onSave }: CalculatorSettingsSheetProps): ReactElement {
  const [draft, setDraft] = useState<SettingsDraft>(() => draftOf(config));
  const [wasOpen, setWasOpen] = useState(open);
  // Every time the sheet opens it starts from what is saved.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(draftOf(config));
  }
  const headlineMissing = !draft.headline.trim();

  return (
    <FormSheet
      description="How the calculator introduces itself, and how wide a price range it quotes."
      onOpenChange={onOpenChange}
      onSubmit={() => {
        if (headlineMissing) return false;
        onSave({ ...draft, rangePct: Math.min(MAX_RANGE, draft.rangePct) });
        return true;
      }}
      open={open}
      submitLabel="Save settings"
      title={`${moduleName} calculator settings`}
    >
      <div className="flex flex-col gap-4">
        <FormField error={headlineMissing ? "Give the calculator a headline." : undefined} label="Headline">
          <Input onValueChange={(headline) => setDraft((current) => ({ ...current, headline }))} value={draft.headline} />
        </FormField>
        <FormField hint="One or two sentences under the headline." label="Introduction">
          <Textarea
            onChange={(event) => setDraft((current) => ({ ...current, intro: event.target.value }))}
            rows={3}
            value={draft.intro}
          />
        </FormField>
        <FormField
          hint={`Customers see a range of ${percent(Math.min(MAX_RANGE, draft.rangePct))} either side of the total, rounded to friendly numbers. 0 shows the exact total.`}
          label="Price range"
        >
          <PercentInput digits={0} onChange={(rangePct) => setDraft((current) => ({ ...current, rangePct }))} value={draft.rangePct} />
        </FormField>
        <FormField hint="Shown under every estimate." label="Disclaimer">
          <Textarea
            onChange={(event) => setDraft((current) => ({ ...current, disclaimer: event.target.value }))}
            rows={3}
            value={draft.disclaimer}
          />
        </FormField>
      </div>
    </FormSheet>
  );
}

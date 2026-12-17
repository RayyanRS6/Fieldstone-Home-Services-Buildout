import { addDays, isSameDay, nextMonday, set, startOfDay } from "date-fns";
import type { ReactElement } from "react";
import { DateField } from "@/components/shared/date-fields";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { useNow } from "@/components/shell/sync-clock";
import { Input } from "@/components/ui/input";
import { syncPhrase, useGhlReach } from "@/features/field/lib/sync-phrase";
import { type ChoiceOption, ChoiceChips } from "@/features/field/today/choice-chips";
import { type FormErrors, hasErrors, useSheetForm } from "@/features/field/today/use-sheet-form";
import type { Lead } from "@/types";

const PRESETS = ["Call back", "Send estimate", "Follow up", "Schedule visit"] as const;
type Preset = (typeof PRESETS)[number];
type What = Preset | "other";

const WHAT_OPTIONS: readonly ChoiceOption<What>[] = [
  ...PRESETS.map((label) => ({ value: label, label })),
  { value: "other", label: "Something else" },
];

type When = "today" | "tomorrow" | "in3" | "nextWeek";

const WHEN_OPTIONS: readonly ChoiceOption<When>[] = [
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "in3", label: "In 3 days" },
  { value: "nextWeek", label: "Next week" },
];

/** A next step is due by the end of the working day it falls on. */
function endOfWorkday(day: Date): Date {
  return set(day, { hours: 17, minutes: 0, seconds: 0, milliseconds: 0 });
}

function whenDate(when: When, now: Date): Date {
  switch (when) {
    case "today":
      return endOfWorkday(now);
    case "tomorrow":
      return endOfWorkday(addDays(now, 1));
    case "in3":
      return endOfWorkday(addDays(now, 3));
    case "nextWeek":
      return endOfWorkday(nextMonday(now));
  }
}

function isPreset(label: string): label is Preset {
  return (PRESETS as readonly string[]).includes(label);
}

interface NextDraft {
  what: What;
  custom: string;
  due: Date | undefined;
}

export interface NextActionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead: Lead;
  onSave: (nextAction: NonNullable<Lead["nextAction"]>) => void;
}

/** Set the lead's next step: a few presets or your own words, and a due day. */
export function NextActionSheet({ open, onOpenChange, lead, onSave }: NextActionSheetProps): ReactElement {
  const now = new Date(useNow());
  const reach = useGhlReach();
  const { draft, update, errors, setErrors } = useSheetForm<NextDraft>(open, () => {
    const current = lead.nextAction;
    return {
      what: current ? (isPreset(current.label) ? current.label : "other") : "Call back",
      custom: current && !isPreset(current.label) ? current.label : "",
      due: current ? new Date(current.dueAt) : endOfWorkday(addDays(new Date(), 1)),
    };
  });

  const chosenWhen = WHEN_OPTIONS.find(
    (option) => draft.due !== undefined && isSameDay(whenDate(option.value, now), draft.due),
  )?.value;

  const submit = (): boolean | undefined => {
    const label = draft.what === "other" ? draft.custom.trim() : draft.what;
    const found: FormErrors<NextDraft> = {
      custom: label ? undefined : "Say what needs to happen next.",
      due: draft.due ? undefined : "Pick a day.",
    };
    if (!label || !draft.due || hasErrors(found)) {
      setErrors(found);
      return false;
    }
    onSave({ label, dueAt: endOfWorkday(draft.due).toISOString() });
    return undefined;
  };

  return (
    <FormSheet
      description={`It shows on the lead in the office pipeline and ${syncPhrase(reach)}.`}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Save next action"
      title="Next action"
    >
      <FormField label="What">
        <ChoiceChips aria-label="What happens next" onChange={(what) => update({ what })} options={WHAT_OPTIONS} value={draft.what} />
      </FormField>
      {draft.what === "other" && (
        <FormField error={errors.custom} label="Next step">
          <Input
            autoFocus
            onChange={(event) => update({ custom: event.target.value })}
            placeholder="Confirm the color choice with the homeowner"
            value={draft.custom}
          />
        </FormField>
      )}
      <FormField error={errors.due} label="When">
        <div className="flex flex-col gap-3">
          <ChoiceChips<When | "">
            aria-label="When"
            onChange={(when) => {
              if (when) update({ due: whenDate(when, now) });
            }}
            options={WHEN_OPTIONS}
            value={chosenWhen ?? ""}
          />
          <DateField min={startOfDay(now)} onChange={(due) => update({ due })} value={draft.due} />
        </div>
      </FormField>
    </FormSheet>
  );
}

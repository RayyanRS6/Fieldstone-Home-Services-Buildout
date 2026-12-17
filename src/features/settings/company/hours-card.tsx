import type { ReactElement } from "react";
import { TimeSelect } from "@/components/shared/date-fields";
import { FormField, FormRow } from "@/components/shared/form-field";
import { SectionCard } from "@/components/shared/section-card";
import { plural } from "@/lib/format";
import { useWorkspaceActions, useWorkspaceSlice } from "@/store";
import { SavedIndicator } from "../shared/saved-indicator";
import { useSavedFlash } from "../shared/use-saved-flash";

const EARLIEST = 4;
const LATEST = 23;

const clock = (hour: number): string => `${String(hour).padStart(2, "0")}:00`;
const hourOf = (value: string): number => Number.parseInt(value.slice(0, 2), 10);

export function HoursCard(): ReactElement {
  const settings = useWorkspaceSlice("settings");
  const actions = useWorkspaceActions();
  const { saved, markSaved } = useSavedFlash();
  const { start, end } = settings.businessHours;

  const save = (next: { start: number; end: number }): void => {
    if (next.start === start && next.end === end) return;
    actions.updateSettings({ businessHours: next });
    markSaved();
  };

  return (
    <SectionCard
      action={<SavedIndicator corner saved={saved} />}
      description="Sets the working day on the schedule, the times offered for new appointments and how crew workload is measured."
      title="Business hours"
    >
      <div className="flex flex-col gap-4">
        <FormRow>
          <FormField label="Opens">
            {/* Each list stops an hour short of the other end, so the day can never close before it opens. */}
            <TimeSelect
              from={EARLIEST}
              onChange={(value) => save({ start: hourOf(value), end })}
              step={60}
              to={end - 1}
              value={clock(start)}
            />
          </FormField>
          <FormField label="Closes">
            <TimeSelect
              from={start + 1}
              onChange={(value) => save({ start, end: hourOf(value) })}
              step={60}
              to={LATEST}
              value={clock(end)}
            />
          </FormField>
        </FormRow>
        <p className="text-muted-foreground text-xs">
          <span className="nums">{plural(end - start, "hour")}</span> a day on the schedule.
        </p>
      </div>
    </SectionCard>
  );
}

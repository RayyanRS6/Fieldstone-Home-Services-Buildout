import { startOfDay } from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { DateField } from "@/components/shared/date-fields";
import { PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Group } from "@/components/ui/group";
import { IconButton } from "./icon-button";

export interface ScheduleHeaderProps {
  description: ReactNode;
  date: Date;
  isToday: boolean;
  /** "day" or "week": what the arrows step by. */
  step: "day" | "week";
  /** Phones: the week strip moves between days, so the header keeps Today and the primary action. */
  compact: boolean;
  onDateChange: (date: Date) => void;
  onStep: (direction: -1 | 1) => void;
  onNew: () => void;
}

/** Title, a live summary of what is in view, date navigation and the one primary action. */
export function ScheduleHeader({
  description,
  date,
  isToday,
  step,
  compact,
  onDateChange,
  onStep,
  onNew,
}: ScheduleHeaderProps): ReactElement {
  const today = (
    <Button
      aria-pressed={isToday}
      className={compact ? "flex-1" : undefined}
      data-testid="schedule-today"
      onClick={() => onDateChange(startOfDay(new Date()))}
      variant="outline"
    >
      Today
    </Button>
  );
  const create = (
    <Button className={compact ? "flex-[2]" : undefined} data-testid="schedule-new" onClick={onNew}>
      <PlusIcon aria-hidden="true" />
      New appointment
    </Button>
  );

  return (
    <PageHeader
      actions={
        compact ? (
          <div className="flex w-full gap-2">
            {today}
            {create}
          </div>
        ) : (
          <>
            <Group aria-label="Date">
              <IconButton
                icon={ChevronLeftIcon}
                label={step === "week" ? "Previous week" : "Previous day"}
                onClick={() => onStep(-1)}
              />
              {today}
              <IconButton icon={ChevronRightIcon} label={step === "week" ? "Next week" : "Next day"} onClick={() => onStep(1)} />
            </Group>
            <DateField className="w-auto min-w-0" onChange={(next) => next && onDateChange(startOfDay(next))} value={date} />
            {create}
          </>
        )
      }
      description={description}
      title="Schedule"
    />
  );
}

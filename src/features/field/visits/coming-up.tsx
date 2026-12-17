import { differenceInCalendarDays, format } from "date-fns";
import { ChevronRightIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FieldCard, FieldList, FieldRow, FieldSection } from "@/components/shell/field-screen";
import { plural, time } from "@/lib/format";
import { useLookups } from "@/store";
import { relativeDayName, type UpcomingDay } from "./schedule-model";

function DateTile({ day }: { day: Date }): ReactElement {
  return (
    <span className="flex size-11 flex-col items-center justify-center rounded-xl bg-muted/72 text-foreground dark:bg-muted/48">
      <span className="text-[11px] text-muted-foreground leading-3.5">{format(day, "EEE")}</span>
      <span className="nums font-semibold text-[17px] leading-5 tracking-tight">{format(day, "d")}</span>
    </span>
  );
}

/**
 * The next days that have stops, one row each: how many, and the first one —
 * enough to plan the morning. Tapping a row opens that day above.
 */
export function ComingUp({
  days,
  today,
  onSelect,
}: {
  days: readonly UpcomingDay[];
  today: Date;
  onSelect: (day: Date) => void;
}): ReactElement {
  const lookups = useLookups();

  return (
    <FieldSection title="Coming up">
      {days.length === 0 ? (
        <FieldCard className="py-3.5 text-[15px] text-muted-foreground">
          Nothing else is booked for you in the next three weeks.
        </FieldCard>
      ) : (
        <FieldList>
          {days.map(({ day, stops }) => {
            const first = stops[0];
            const customer = lookups.customer(first?.customerId);
            // A bare weekday only reads right within the coming week.
            const name =
              relativeDayName(day, today) ??
              format(day, differenceInCalendarDays(day, today) < 7 ? "EEEE" : "EEE, MMM d");
            return (
              <FieldRow
                key={day.toISOString()}
                leading={<DateTile day={day} />}
                onClick={() => onSelect(day)}
                subtitle={
                  first ? (
                    <>
                      <span className="nums">First at {time(first.start)}</span>
                      {customer ? ` · ${customer.name}` : ""}
                    </>
                  ) : undefined
                }
                title={
                  <>
                    {name}
                    <span className="font-normal text-muted-foreground"> · {plural(stops.length, "stop")}</span>
                  </>
                }
                trailing={<ChevronRightIcon aria-hidden="true" className="-me-1 size-4.5 text-muted-foreground/64" />}
              />
            );
          })}
        </FieldList>
      )}
    </FieldSection>
  );
}

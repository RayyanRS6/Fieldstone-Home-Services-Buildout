import { CalendarDaysIcon, CircleCheckBigIcon, CoffeeIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { Button } from "@/components/ui/button";
import type { DaySummary } from "@/features/field/lib/appointments";
import { plural, time } from "@/lib/format";
import { useLookups } from "@/store";
import type { Appointment } from "@/types";

/**
 * Takes the Next stop card's place once nothing is left today — or when the
 * day had no stops at all — and points at tomorrow.
 */
export function DayDoneCard({
  summary,
  tomorrowFirst,
}: {
  summary: DaySummary;
  tomorrowFirst: Appointment | undefined;
}): ReactElement {
  const lookups = useLookups();
  const quietDay = summary.total === 0;
  const Icon = quietDay ? CoffeeIcon : CircleCheckBigIcon;
  const customer = lookups.customer(tomorrowFirst?.customerId);

  return (
    <section
      aria-label="Next stop"
      className="flex animate-enter flex-col items-center gap-4 rounded-2xl border bg-card px-5 py-7 text-center text-card-foreground shadow-xs/5"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-foreground">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-balance font-semibold text-lg leading-6 tracking-tight">
          {quietDay ? "Nothing scheduled for you yet" : "That's a wrap for today"}
        </h2>
        <p className="text-pretty text-[15px] text-muted-foreground leading-6">
          {quietDay
            ? "Anything dispatch books for you shows up here right away."
            : `${plural(summary.done, "stop")} done. Nice work.`}
        </p>
      </div>
      {tomorrowFirst && (
        <p className="nums text-pretty text-[13px] text-muted-foreground">
          Tomorrow starts at <span className="font-medium text-foreground">{time(tomorrowFirst.start)}</span>
          {customer ? ` with ${customer.name}` : ""}.
        </p>
      )}
      <Button
        className="h-11 px-4 text-[15px] sm:h-11 sm:text-[15px]"
        render={<Link to={paths.field.schedule} />}
        variant="outline"
      >
        <CalendarDaysIcon aria-hidden="true" />
        Open schedule
      </Button>
    </section>
  );
}

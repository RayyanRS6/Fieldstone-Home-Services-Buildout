import { CalendarSearchIcon, CalendarDaysIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { FieldScreen } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";

/** An unknown or deleted visit id — say so plainly and point back at the schedule. */
export function VisitNotFound(): ReactElement {
  return (
    <FieldScreen back title="Visit">
      <section className="flex animate-enter flex-col items-center gap-4 rounded-2xl border bg-card px-5 py-8 text-center text-card-foreground shadow-xs/5">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted text-foreground">
          <CalendarSearchIcon aria-hidden="true" className="size-6" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-balance font-semibold text-lg leading-6 tracking-tight">This visit isn't on the schedule</h2>
          <p className="text-pretty text-[15px] text-muted-foreground leading-6">
            The office may have moved or removed it. Your schedule always has the latest.
          </p>
        </div>
        <Button
          className="h-11 px-4 text-[15px] sm:h-11 sm:text-[15px]"
          render={<Link to={paths.field.schedule} />}
          variant="outline"
        >
          <CalendarDaysIcon aria-hidden="true" />
          Open schedule
        </Button>
      </section>
    </FieldScreen>
  );
}

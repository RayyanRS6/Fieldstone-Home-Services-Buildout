import { CalendarXIcon, UserXIcon } from "lucide-react";
import type { ReactElement } from "react";
import type { Appointment } from "@/types";

/** Shown at the top of a cancelled or no-show visit, in place of the action bar. */
export function VisitClosed({ stop }: { stop: Appointment }): ReactElement {
  const noShow = stop.status === "no_show";
  const Icon = noShow ? UserXIcon : CalendarXIcon;
  const reason = stop.closingReason?.trim();

  return (
    <section
      aria-label="Visit status"
      className="flex animate-enter items-start gap-3 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="font-semibold text-base leading-6">{noShow ? "Marked as a no-show" : "This visit was cancelled"}</h2>
        <p className="text-pretty text-[15px] text-muted-foreground leading-6">
          {reason ? `${reason}. ` : ""}The office has it and will follow up with the customer.
        </p>
      </div>
    </section>
  );
}

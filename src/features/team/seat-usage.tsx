import type { ReactElement } from "react";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { PLAN_BY_ID } from "@/data/plans";
import { number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Company } from "@/types";

export interface Seats {
  used: number;
  limit: number;
  left: number;
  /** Two seats or fewer to go (or under 15% of the plan). */
  nearLimit: boolean;
  full: boolean;
  planName: string;
}

export function seatsOf(company: Pick<Company, "seatsUsed" | "seatLimit" | "plan">): Seats {
  const used = company.seatsUsed;
  const limit = company.seatLimit;
  const left = Math.max(0, limit - used);
  return {
    used,
    limit,
    left,
    full: left === 0,
    nearLimit: left > 0 && (left <= 2 || left / Math.max(1, limit) < 0.15),
    planName: PLAN_BY_ID[company.plan].name,
  };
}

/**
 * Seat usage as a quiet meter beside the invite button: neutral while there is
 * room, amber once the plan is nearly full.
 */
export function SeatUsage({ seats, className }: { seats: Seats; className?: string }): ReactElement {
  const attention = seats.full || seats.nearLimit;
  const status = seats.full ? "All in use" : seats.nearLimit ? `${plural(seats.left, "seat")} left` : null;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Meter
            aria-label="Seats used"
            className={cn("w-44 gap-1.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
            max={Math.max(1, seats.limit)}
            tabIndex={0}
            value={Math.min(seats.used, seats.limit)}
          />
        }
      >
        <span className="flex items-baseline justify-between gap-2 text-xs leading-4">
          <span className="nums font-medium text-foreground">
            {number(seats.used)} of {number(seats.limit)} seats
          </span>
          {status && <span className="font-medium text-warning-foreground">{status}</span>}
        </span>
        <MeterTrack className="h-1.5 rounded-full bg-muted">
          <MeterIndicator className={cn("rounded-full", attention ? "bg-warning" : "bg-(--chart-2) opacity-70")} />
        </MeterTrack>
      </TooltipTrigger>
      <TooltipPopup className="max-w-64">
        The {seats.planName} plan includes {plural(seats.limit, "seat")}.{" "}
        {seats.full
          ? "Everyone counts, the owner included — ask support to move you up a plan to invite more."
          : `${plural(seats.left, "seat")} free for new invites.`}
      </TooltipPopup>
    </Tooltip>
  );
}

import { TriangleAlertIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { firstName, plural, timeRange } from "@/lib/format";
import { useLookups } from "@/store";
import type { Appointment } from "@/types";

export interface ClashNoteProps {
  /** What the chosen people already have in the window. */
  clashes: readonly Appointment[];
  /** The people being booked, to name who is double-booked. */
  memberIds: readonly string[];
  className?: string;
}

/**
 * An inline, non-blocking heads-up that the window is already taken. Double
 * bookings are sometimes on purpose (a quick stop on the way), so it warns and
 * never stops the save.
 */
export function ClashNote({ clashes, memberIds, className }: ClashNoteProps): ReactElement | null {
  const lookups = useLookups();
  if (clashes.length === 0) return null;
  const shown = clashes.slice(0, 3);
  return (
    <Alert className={className} data-testid="schedule-clash-note" variant="warning">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle>
        {clashes.length === 1 ? "Overlaps another booking" : `Overlaps ${plural(clashes.length, "booking")}`}
      </AlertTitle>
      <AlertDescription>
        <ul className="flex flex-col gap-0.5">
          {shown.map((clash) => {
            const who = clash.assigneeIds
              .filter((id) => memberIds.includes(id))
              .flatMap((id) => {
                const member = lookups.member(id);
                return member ? [firstName(member.name)] : [];
              })
              .join(" & ");
            return (
              <li className="nums" key={clash.id}>
                {who ? `${who}: ` : ""}
                {clash.title} · {timeRange(clash.start, clash.end)}
              </li>
            );
          })}
        </ul>
        {clashes.length > shown.length && <p>and {plural(clashes.length - shown.length, "more")}</p>}
        <p className="mt-1">You can still save — the board will flag the overlap.</p>
      </AlertDescription>
    </Alert>
  );
}

import { CircleCheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FieldActionBar } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { isOpenStop } from "@/features/field/lib/appointments";
import { StopStepButton } from "@/features/field/today/next-stop-card";
import type { Appointment } from "@/types";
import { CantMakeIt } from "./cant-make-it";

/**
 * The visit's footer, driven by its status: "On my way" → "Start visit" →
 * "Complete visit" (opens the completion flow), with "Can't make it" beside
 * the first two. Closed visits have no footer.
 */
export function VisitActions({
  stop,
  onComplete,
  resuming,
}: {
  stop: Appointment;
  onComplete: () => void;
  /** A completion draft is already under way. */
  resuming: boolean;
}): ReactElement | null {
  if (!isOpenStop(stop)) return null;

  if (stop.status === "in_progress") {
    return (
      <FieldActionBar>
        <Button onClick={onComplete}>
          <CircleCheckIcon aria-hidden="true" />
          {resuming ? "Continue completing" : "Complete visit"}
        </Button>
      </FieldActionBar>
    );
  }

  return (
    <FieldActionBar>
      <CantMakeIt stop={stop} />
      <StopStepButton stop={stop} />
    </FieldActionBar>
  );
}

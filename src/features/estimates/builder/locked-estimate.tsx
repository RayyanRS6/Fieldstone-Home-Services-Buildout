import { LockIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Page } from "@/components/shared/page";
import { useCrumb } from "@/components/shell/crumbs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Estimate, EstimateStatus } from "@/types";

const WHY: Record<Exclude<EstimateStatus, "draft">, string> = {
  sent: "has already been sent",
  viewed: "has already been sent",
  accepted: "has been accepted",
  declined: "was declined",
  expired: "has expired",
};

/** `?edit=` on an estimate that left the draft stage: the customer has that version, so it stays as it is. */
export function LockedEstimate({ estimate }: { estimate: Estimate }): ReactElement {
  useCrumb(`Edit ${estimate.number}`);
  const why = estimate.status === "draft" ? "is a draft" : WHY[estimate.status];
  return (
    <Page width="narrow">
      <Card className="mt-6 sm:mt-10">
        <EmptyState
          action={
            <Button render={<Link to={paths.app.estimate(estimate.id)} />} variant="outline">
              Open {estimate.number}
            </Button>
          }
          description="The customer has this version, so it can’t change. Duplicate it from the estimate’s menu to quote again."
          icon={LockIcon}
          title={`${estimate.number} ${why}`}
        />
      </Card>
    </Page>
  );
}

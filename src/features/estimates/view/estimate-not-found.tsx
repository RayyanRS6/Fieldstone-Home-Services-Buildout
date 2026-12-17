import { ArrowLeftIcon, FileQuestionIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Page } from "@/components/shared/page";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/** An estimate id that is not in this workspace: a stale link, or another company's record. */
export function EstimateNotFound(): ReactElement {
  return (
    <Page width="narrow">
      <Card className="mt-6 sm:mt-10">
        <EmptyState
          action={
            <Button render={<Link to={paths.app.estimates} />} variant="outline">
              <ArrowLeftIcon aria-hidden="true" />
              All estimates
            </Button>
          }
          description="This link may be out of date, or the estimate belongs to another company’s workspace."
          icon={FileQuestionIcon}
          title="We couldn’t find that estimate"
        />
      </Card>
    </Page>
  );
}

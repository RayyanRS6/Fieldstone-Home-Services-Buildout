import { HammerIcon } from "lucide-react";
import type { ReactElement } from "react";
import { useParams } from "react-router";
import { paths } from "@/app/paths";
import { useLookups } from "@/store";
import { JobScreen } from "./jobs/job-screen";
import { RecordNotFound } from "./jobs/record-not-found";

/** /field/jobs/:jobId — one job, worked from the phone. */
export default function FieldJobPage(): ReactElement {
  const { jobId } = useParams();
  const job = useLookups().job(jobId);

  if (!job) {
    return (
      <RecordNotFound
        actionLabel="Back to today"
        description="It may have been removed, or it belongs to another company's workspace."
        heading="This job isn't available"
        icon={HammerIcon}
        title="Job"
        to={paths.field.root}
      />
    );
  }
  return <JobScreen job={job} key={job.id} />;
}

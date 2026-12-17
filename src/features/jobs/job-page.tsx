import { SearchXIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { paths } from "@/app/paths";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Page, PageHeader } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { useCrumb } from "@/components/shell/crumbs";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { number } from "@/lib/format";
import { useEnabledModules, useLookups, useWorkspaceActions } from "@/store";
import type { Job, JobStatus } from "@/types";
import { ActivityTab } from "./detail/activity-tab";
import { CostsTab } from "./detail/costs-tab";
import { JobHeader } from "./detail/job-header";
import { JobRail } from "./detail/job-rail";
import { JobSummary } from "./detail/job-summary";
import { NotesTab } from "./detail/notes-tab";
import { PhotosTab } from "./detail/photos-tab";
import { WorkflowTab } from "./detail/workflow-tab";
import { buildJobRows } from "./lib/rows";
import { CompleteJobDialog } from "./parts/complete-job-dialog";
import { AddPhotoSheet } from "./sheets/add-photo-sheet";
import { CrewSheet } from "./sheets/crew-sheet";
import { LogExpenseSheet } from "./sheets/log-expense-sheet";

const TABS = ["workflow", "costs", "photos", "notes", "activity"] as const;
type JobTab = (typeof TABS)[number];

function isJobTab(value: unknown): value is JobTab {
  return TABS.some((tab) => tab === value);
}

type Sheet = "expense" | "photo" | "crew";

function TabCount({ value }: { value: number }): ReactElement | null {
  if (value === 0) return null;
  return <span className="nums font-normal text-muted-foreground text-xs">{number(value)}</span>;
}

function JobDetail({ job }: { job: Job }): ReactElement {
  const lookups = useLookups();
  const actions = useWorkspaceActions();
  const showModule = useEnabledModules().length > 1;
  const row = useMemo(() => buildJobRows([job], lookups)[0], [job, lookups]);
  const [tab, setTab] = useState<JobTab>("workflow");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [completing, setCompleting] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const onStatus = (status: JobStatus): void => {
    if (status === "completed") setCompleting(true);
    else if (status === "cancelled") setCancelling(true);
    else actions.setJobStatus(job.id, status);
  };
  const sheetProps = (name: Sheet) => ({
    job,
    open: sheet === name,
    onOpenChange: (open: boolean) => setSheet(open ? name : null),
  });

  return (
    <>
      <Page>
        <JobHeader
          onLogExpense={() => setSheet("expense")}
          onManageCrew={() => setSheet("crew")}
          onStatus={onStatus}
          row={row}
          showModule={showModule}
        />
        <JobSummary row={row} />
        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_21rem] xl:items-start">
          <Tabs
            className="min-w-0 gap-4"
            onValueChange={(value) => {
              if (isJobTab(value)) setTab(value);
            }}
            value={tab}
          >
            {/* Scrolls sideways on phones rather than wrapping; the hairline runs under every tab. */}
            <div className="no-scrollbar max-sm:mask-fade-x -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <TabsList className="min-w-full justify-start border-b" variant="underline">
                <TabsTab className="grow-0" value="workflow">
                  Workflow
                </TabsTab>
                <TabsTab className="grow-0" value="costs">
                  Costs &amp; profit
                </TabsTab>
                <TabsTab className="grow-0" value="photos">
                  Photos
                  <TabCount value={job.photos.length} />
                </TabsTab>
                <TabsTab className="grow-0" value="notes">
                  Notes
                  <TabCount value={job.notes.length} />
                </TabsTab>
                <TabsTab className="grow-0" value="activity">
                  Activity
                </TabsTab>
              </TabsList>
            </div>
            <TabsPanel value="workflow">
              <WorkflowTab row={row} />
            </TabsPanel>
            <TabsPanel value="costs">
              <CostsTab onLogExpense={() => setSheet("expense")} row={row} />
            </TabsPanel>
            <TabsPanel value="photos">
              <PhotosTab onAddPhoto={() => setSheet("photo")} row={row} />
            </TabsPanel>
            <TabsPanel value="notes">
              <NotesTab row={row} />
            </TabsPanel>
            <TabsPanel value="activity">
              <ActivityTab row={row} />
            </TabsPanel>
          </Tabs>
          <JobRail className="md:grid md:grid-cols-2 xl:flex" job={job} />
        </div>
      </Page>

      <LogExpenseSheet {...sheetProps("expense")} />
      <AddPhotoSheet {...sheetProps("photo")} />
      <CrewSheet {...sheetProps("crew")} />
      <CompleteJobDialog job={completing ? job : undefined} onOpenChange={setCompleting} />
      <ConfirmDialog
        cancelLabel="Keep job"
        confirmLabel="Cancel job"
        description="It leaves the board and its opportunity is updated in GoHighLevel. Costs logged so far stay on the job."
        destructive
        onConfirm={() => actions.setJobStatus(job.id, "cancelled")}
        onOpenChange={setCancelling}
        open={cancelling}
        title={`Cancel ${job.number}?`}
      />
    </>
  );
}

function JobNotFound(): ReactElement {
  return (
    <Page>
      <PageHeader backTo={{ label: "Jobs", to: paths.app.jobs }} title="Job not found" />
      <SectionCard>
        <EmptyState
          action={<Button render={<Link to={paths.app.jobs} />}>Back to jobs</Button>}
          description="This job may belong to another company, or the link is out of date. Every job this workspace runs is on the jobs board."
          icon={SearchXIcon}
          title="We couldn’t find that job"
        />
      </SectionCard>
    </Page>
  );
}

export default function JobPage(): ReactElement {
  const { jobId } = useParams();
  const lookups = useLookups();
  const job = lookups.job(jobId);
  useCrumb(job?.number);
  return job ? <JobDetail job={job} /> : <JobNotFound />;
}

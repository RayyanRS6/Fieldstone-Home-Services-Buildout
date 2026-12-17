import { CornerDownRightIcon, FlagIcon, ListTreeIcon, SplitIcon, TriangleAlertIcon, Undo2Icon } from "lucide-react";
import { Fragment, type ReactElement, type ReactNode } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";
import { AddQuestionMenu } from "./add-question-menu";
import { useServiceEditor } from "./editor-context";
import { type FlowExit, type FlowNode, type FlowRoute, optionList, stepName } from "./lib/flow";
import { appendQuestion, blankQuestion, type QuestionType } from "./lib/ops";
import { QuestionCard } from "./question-card";

/* The connector runs through the centre of the step badges: card border + padding + half a badge. */
const RAIL = "ms-6 sm:ms-7";

function Connector(): ReactElement {
  return <div aria-hidden="true" className={cn(RAIL, "h-3 w-px bg-border")} />;
}

/** A question named in a note, as a link that opens it. */
function QuestionLink({ questionId }: { questionId: string }): ReactElement {
  const { service, layout, reveal } = useServiceEditor();
  const question = service.questions.find((candidate) => candidate.id === questionId);
  if (!question) return <span>a missing question</span>;
  return (
    <button
      className="relative rounded-sm font-medium text-foreground underline decoration-border underline-offset-3 outline-none transition-colors hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-y-3 pointer-coarse:after:inset-x-0"
      onClick={() => reveal(questionId)}
      type="button"
    >
      {stepName(question, layout.steps)}
    </button>
  );
}

function ExitNote({ exit, lead }: { exit: FlowExit; lead: "branch" | "jump" }): ReactNode {
  switch (exit.kind) {
    case "question":
      return (
        <>
          {lead === "branch" ? "Rejoins at " : "jumps to "}
          <QuestionLink questionId={exit.questionId} />
        </>
      );
    case "end":
      return lead === "branch" ? "Then the questions end" : "ends the questions";
    case "missing":
      return (
        <span className="text-warning-foreground">
          {lead === "branch" ? "Then a question that no longer exists — the flow stops" : "points at a question that no longer exists"}
        </span>
      );
  }
}

function RouteView({ route }: { route: FlowRoute }): ReactElement {
  if (route.kind === "jump") {
    return (
      <p className={cn(RAIL, "flex min-w-0 items-start gap-1.5 border-s border-dashed py-2 ps-4 text-muted-foreground text-xs leading-5")}>
        <CornerDownRightIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        <span className="min-w-0 text-pretty">
          If {optionList(route.options)} → <ExitNote exit={route.exit} lead="jump" />
        </span>
      </p>
    );
  }
  return (
    <div className={cn(RAIL, "flex min-w-0 flex-col gap-2 border-s border-dashed py-2 ps-4")}>
      <p className="flex min-w-0 items-start gap-1.5 font-medium text-xs leading-5">
        <SplitIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 text-pretty">If {optionList(route.options)}</span>
      </p>
      <div className="flex min-w-0 flex-col">
        {route.nodes.map((node, index) => (
          <Fragment key={node.question.id}>
            {index > 0 && <Connector />}
            <NodeView node={node} />
          </Fragment>
        ))}
      </div>
      <p className="flex min-w-0 items-start gap-1.5 text-muted-foreground text-xs leading-5">
        <Undo2Icon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 -scale-x-100" />
        <span className="min-w-0 text-pretty">
          <ExitNote exit={route.exit} lead="branch" />
        </span>
      </p>
    </div>
  );
}

function NodeView({ node }: { node: FlowNode }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col">
      <QuestionCard question={node.question} step={node.step} />
      {node.routes.map((route) => (
        <RouteView key={`${route.kind}:${route.options.map((option) => option.id).join(",")}`} route={route} />
      ))}
    </div>
  );
}

/**
 * The questions as customers meet them: the default route as a numbered spine,
 * branches indented under the answer that opens them, then the end.
 */
export function QuestionFlow(): ReactElement {
  const { service, layout, editService, reveal } = useServiceEditor();

  const addAtEnd = (type: QuestionType): void => {
    const created = blankQuestion(type);
    editService((current) => appendQuestion(current, created));
    reveal(created.id);
  };

  if (service.questions.length === 0) {
    return (
      <EmptyState
        action={<AddQuestionMenu label="Add the first question" onAdd={addAtEnd} variant="default" />}
        className="rounded-2xl border border-dashed"
        compact
        description="Ask what changes the price — the system type, the size of the job, the extras. Each answer can add to the estimate."
        icon={ListTreeIcon}
        title="No questions yet"
      />
    );
  }

  return (
    <div className="flex min-w-0 flex-col">
      {layout.spine.map((node, index) => (
        <Fragment key={node.question.id}>
          {index > 0 && <Connector />}
          <NodeView node={node} />
        </Fragment>
      ))}
      <Connector />
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 ps-3 sm:ps-4">
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground"
        >
          <FlagIcon className="size-3.5" />
        </span>
        <p className="min-w-0 flex-1 text-muted-foreground text-xs leading-5">
          {layout.spineExit.kind === "question" ? (
            <>
              Loops back to <QuestionLink questionId={layout.spineExit.questionId} /> — the calculator stops there
            </>
          ) : layout.spineExit.kind === "missing" ? (
            <span className="text-warning-foreground">
              The last question leads to one that no longer exists — the calculator stops there
            </span>
          ) : (
            "End — customers review their estimate and send it to you"
          )}
        </p>
        <AddQuestionMenu onAdd={addAtEnd} />
      </div>

      {layout.orphans.length > 0 && (
        <section aria-label="Questions not in the flow" className="mt-6 flex min-w-0 flex-col gap-3">
          <div className="flex items-start gap-2">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
            <div className="min-w-0">
              <h3 className="font-semibold text-sm">Not in the flow</h3>
              <p className="text-[13px] text-muted-foreground">
                No question or answer leads here. Link one in with “Next question” or “Then go to”, or delete it.
              </p>
            </div>
          </div>
          {layout.orphans.map((question) => (
            <QuestionCard key={question.id} question={question} step={undefined} />
          ))}
        </section>
      )}
    </div>
  );
}

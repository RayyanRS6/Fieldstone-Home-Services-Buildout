import { CopyIcon, Trash2Icon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type ReactElement, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageSection } from "@/components/shared/page";
import { priceBounds } from "@/lib/calculator";
import { plural } from "@/lib/format";
import type { ModuleCatalog } from "@/store";
import type { CalcQuestion, CalcService, CalculatorConfig, ModuleId } from "@/types";
import { ServiceEditorContext, type ServiceEditorContextValue } from "./editor-context";
import { FlowHealth } from "./flow-health";
import { layoutFlow } from "./lib/flow";
import type { FlowIssue } from "./lib/health";
import { mapQuestion, mapService } from "./lib/ops";
import { IconAction } from "./parts";
import { QuestionFlow } from "./question-flow";
import { ServiceCard } from "./service-card";

/** How long a revealed question stays highlighted. */
const HIGHLIGHT_MS = 1600;

export interface ServiceEditorProps {
  moduleId: ModuleId;
  catalog: ModuleCatalog | undefined;
  service: CalcService;
  rangePct: number;
  issues: readonly FlowIssue[];
  edit: (recipe: (config: CalculatorConfig) => CalculatorConfig) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** Rendered above the service card: the "Preview" toggle on mid-size screens. */
  toolbar?: ReactNode;
}

/**
 * Everything about the selected service: its details, the live flow check and
 * the question flow. Keyed by service, so open cards reset when another one is
 * picked.
 */
export function ServiceEditor({
  moduleId,
  catalog,
  service,
  rangePct,
  issues,
  edit,
  onDuplicate,
  onDelete,
  toolbar,
}: ServiceEditorProps): ReactElement {
  const reduceMotion = useReducedMotion();
  const layout = useMemo(() => layoutFlow(service), [service]);
  const bounds = useMemo(() => priceBounds(service, rangePct), [service, rangePct]);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(
    () => new Set(layout.spine[0] ? [layout.spine[0].question.id] : []),
  );
  const [revealed, setRevealed] = useState<{ id: string; tick: number } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const serviceId = service.id;

  const editService = useCallback(
    (recipe: (current: CalcService) => CalcService) => edit((config) => mapService(config, serviceId, recipe)),
    [edit, serviceId],
  );
  const editQuestion = useCallback(
    (questionId: string, recipe: (question: CalcQuestion) => CalcQuestion) =>
      editService((current) => mapQuestion(current, questionId, recipe)),
    [editService],
  );
  const setOpen = useCallback((questionId: string, open: boolean) => {
    setOpenIds((current) => {
      if (current.has(questionId) === open) return current;
      const next = new Set(current);
      if (open) next.add(questionId);
      else next.delete(questionId);
      return next;
    });
  }, []);
  const reveal = useCallback(
    (questionId: string) => {
      setOpen(questionId, true);
      setRevealed((current) => ({ id: questionId, tick: (current?.tick ?? 0) + 1 }));
    },
    [setOpen],
  );

  // Scroll a revealed question into view once it has rendered (and opened), then let the highlight fade.
  useEffect(() => {
    if (!revealed) return;
    const frame = window.requestAnimationFrame(() => {
      document
        .querySelector(`[data-question-id="${CSS.escape(revealed.id)}"]`)
        ?.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    });
    const timer = window.setTimeout(() => setRevealed(null), HIGHLIGHT_MS);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [revealed, reduceMotion]);

  const context = useMemo<ServiceEditorContextValue>(
    () => ({
      moduleId,
      catalog,
      service,
      layout,
      editService,
      editQuestion,
      isOpen: (questionId) => openIds.has(questionId),
      setOpen,
      reveal,
      highlightId: revealed?.id,
    }),
    [moduleId, catalog, service, layout, editService, editQuestion, openIds, setOpen, reveal, revealed],
  );

  const branches = layout.spine.reduce(
    (count, node) => count + node.routes.filter((route) => route.kind === "branch").length,
    0,
  );
  const name = service.name.trim() || "this service";

  return (
    <ServiceEditorContext value={context}>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs">Editing</p>
            <h2 className="truncate font-semibold text-base tracking-tight">{service.name.trim() || "Untitled service"}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {toolbar}
            <IconAction icon={CopyIcon} label="Duplicate service" onClick={onDuplicate} />
            <IconAction
              className="text-destructive-foreground"
              icon={Trash2Icon}
              label="Delete service"
              onClick={() => setConfirmingDelete(true)}
            />
          </div>
        </div>
        <ServiceCard />
        <FlowHealth bounds={bounds} issues={issues} />
        <PageSection
          className="mt-2"
          description={
            service.questions.length > 0
              ? `${plural(service.questions.length, "question")}${branches > 0 ? ` · ${plural(branches, "branch", "branches")}` : ""} · the order customers answer them`
              : undefined
          }
          title="Question flow"
        >
          <QuestionFlow />
        </PageSection>
      </div>
      <ConfirmDialog
        confirmLabel="Delete service"
        description="Homeowners won’t be able to pick it any more. Leads and estimates it already created stay as they are."
        destructive
        onConfirm={onDelete}
        onOpenChange={setConfirmingDelete}
        open={confirmingDelete}
        title={`Delete ‘${name}’?`}
      />
    </ServiceEditorContext>
  );
}

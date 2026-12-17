import { EyeIcon, LayersIcon, PencilLineIcon, SmartphoneIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type ReactElement, type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { useIsMobile } from "@/hooks/use-media-query";
import { calculatorStats } from "@/lib/calculator";
import { calcServiceInScope, describeScope } from "@/lib/catalog";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { type ModuleCatalog, useCurrentCompany, useWorkspaceActions, useWorkspaceSlice, useWorkspaceStore } from "@/store";
import type { CalculatorConfig } from "@/types";
import { IndustryHeader } from "./industry-header";
import { issuesByService } from "./lib/health";
import {
  blankConfig,
  blankService,
  duplicateService,
  industryDefaults,
  mapService,
  moveVisibleService,
  removeService,
} from "./lib/ops";
import { calculatorLeadStats, estimatorPath } from "./lib/stats";
import { LivePreview } from "./preview-pane";
import { ServiceEditor } from "./service-editor";
import { ServicesPane } from "./services-pane";
import { CalculatorSettingsSheet } from "./settings-sheet";
import { ShareCard } from "./share-card";
import { useElementWidth } from "./use-element-width";

/** Builder widths (its own, not the window's) where the panes change. */
const THREE_PANES = 1056;
const TWO_PANES = 736;

/** Sticky panes sit just under the top bar. */
const STICKY = "sticky top-[calc(var(--shell-top,4rem)+0.75rem)]";

export interface CalculatorBuilderProps {
  /** The page header (title, actions, industry tabs). On wide screens it shares a column with the editor, beside the preview rail. */
  header: ReactNode;
  entry: ModuleCatalog;
  /** Several industries share the page (the share link then names this one). */
  multiIndustry: boolean;
  selectedServiceId: string | undefined;
  onSelectService: (serviceId: string) => void;
}

/** One industry's calculator: its status and numbers, then services · editor · live preview. */
export function CalculatorBuilder({
  header,
  entry,
  multiIndustry,
  selectedServiceId,
  onSelectService,
}: CalculatorBuilderProps): ReactElement {
  const company = useCurrentCompany();
  const calculators = useWorkspaceSlice("calculators");
  const leads = useWorkspaceSlice("leads");
  const actions = useWorkspaceActions();
  const isMobile = useIsMobile();
  const reduceMotion = useReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const editorTop = useRef<HTMLDivElement>(null);
  const width = useElementWidth(frame);
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const mod = entry.module;
  const moduleId = mod.id;
  const stored = calculators[moduleId];
  const config = useMemo(() => stored ?? blankConfig(moduleId), [stored, moduleId]);
  const visible = useMemo(
    () => config.services.filter((service) => calcServiceInScope(company, moduleId, service)),
    [config.services, company, moduleId],
  );
  const scoped = useMemo<CalculatorConfig>(
    () => (visible.length === config.services.length ? config : { ...config, services: visible }),
    [config, visible],
  );
  const service = visible.find((candidate) => candidate.id === selectedServiceId) ?? visible[0];
  const issues = useMemo(() => issuesByService(visible), [visible]);
  const bounds = useMemo(() => calculatorStats(scoped), [scoped]);
  const granted = entry.granted;
  const stats = useMemo(
    () => calculatorLeadStats(leads, moduleId, new Set(granted.map((category) => category.name)), new Date()),
    [leads, moduleId, granted],
  );

  /** Apply a change to the industry's stored config as it is right now — never to a stale copy. */
  const edit = useCallback(
    (recipe: (current: CalculatorConfig) => CalculatorConfig) => {
      const latest = useWorkspaceStore.getState().byCompany[company.id]?.calculators[moduleId] ?? blankConfig(moduleId);
      const next = recipe(latest);
      if (next !== latest) actions.setCalculator(moduleId, next);
    },
    [actions, company.id, moduleId],
  );

  // What customers price, in a sentence: a narrowed module names its one service line.
  const [onlyLine] = entry.granted;
  const workLabel = entry.scoped && entry.granted.length === 1 && onlyLine ? onlyLine.name.toLowerCase() : `${mod.name} work`;

  const setPublished = (published: boolean): void => {
    edit((current) => (current.published === published ? current : { ...current, published }));
    // A suspended workspace's estimate page takes no requests, so publishing then waits for the reactivation.
    if (published && company.status === "suspended") {
      notify.success(`${mod.name} calculator published`, "It goes live on your estimate page once the workspace is reactivated.");
    } else if (published) {
      notify.success(`${mod.name} calculator is live`, `Homeowners can price ${workLabel} at ${estimatorPath(company.slug)}`);
    } else {
      notify.info(`${mod.name} calculator unpublished`, "It no longer appears on your estimate page.");
    }
  };

  const mode = isMobile ? "phone" : width >= THREE_PANES ? "three" : width >= TWO_PANES ? "two" : "one";
  const showEditor = mode !== "phone" || mobileView === "edit";
  const showPreview = mode === "phone" && mobileView === "preview";

  /** Open a service in the editor; when the list sits above the editor, bring the editor into view. */
  const selectService = (serviceId: string): void => {
    onSelectService(serviceId);
    if (mode !== "phone" && mode !== "one") return;
    window.requestAnimationFrame(() =>
      editorTop.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" }),
    );
  };

  const addService = (): void => {
    const created = blankService(moduleId, entry.categories[0]?.id ?? entry.granted[0]?.id);
    edit((current) => ({ ...current, services: [...current.services, created] }));
    setMobileView("edit");
    selectService(created.id);
  };

  const duplicate = (serviceId: string): void => {
    let copyId: string | undefined;
    edit((current) => {
      const result = duplicateService(current, serviceId);
      copyId = result.copyId;
      return result.config;
    });
    if (copyId) selectService(copyId);
  };

  const remove = (serviceId: string): void => {
    const index = visible.findIndex((candidate) => candidate.id === serviceId);
    const neighbour = visible[index + 1] ?? visible[index - 1];
    edit((current) => removeService(current, serviceId));
    if (neighbour) onSelectService(neighbour.id);
  };

  const reset = (): void => {
    edit((current) => industryDefaults(company, current));
    notify.success(`${mod.name} calculator reset`, "The standard services, questions and prices are back.");
  };

  const servicesPane = (
    <ServicesPane
      className={mode === "three" || mode === "two" ? STICKY : undefined}
      issues={issues}
      onAdd={addService}
      onReorder={(activeId, overId) =>
        edit((current) =>
          moveVisibleService(
            current,
            visible.map((candidate) => candidate.id),
            activeId,
            overId,
          ),
        )
      }
      onSelect={selectService}
      onTogglePopular={(serviceId) =>
        edit((current) => mapService(current, serviceId, (target) => ({ ...target, popular: !target.popular })))
      }
      selectedId={service?.id}
      services={visible}
    />
  );

  const previewToggle =
    mode === "two" || mode === "one" ? (
      <Button onClick={() => setPreviewOpen(true)} size="sm" variant="outline">
        <EyeIcon aria-hidden="true" />
        Preview
      </Button>
    ) : undefined;

  const editor = service ? (
    <ServiceEditor
      catalog={entry}
      edit={edit}
      issues={issues.get(service.id) ?? []}
      key={service.id}
      moduleId={moduleId}
      onDelete={() => remove(service.id)}
      onDuplicate={() => duplicate(service.id)}
      rangePct={config.rangePct}
      service={service}
      toolbar={previewToggle}
    />
  ) : (
    <EmptyState
      action={
        <Button onClick={addService}>
          <LayersIcon aria-hidden="true" />
          Add a service
        </Button>
      }
      className="rounded-2xl border border-dashed"
      description={
        entry.scoped
          ? `${describeScope(entry)} — there’s no ready-made flow for that yet. Build one: add a service, then the questions that change its price.`
          : "Add a service, then the questions that change its price. Customers see it as soon as you publish."
      }
      icon={LayersIcon}
      title={`No ${mod.name} services in your calculator`}
    />
  );

  const body = (
    <div className="flex min-w-0 flex-col gap-4">
      {mode === "phone" && (
        <SegmentedControl aria-label="Builder view" className="w-full" role="group">
          {(
            [
              { value: "edit", label: "Edit", icon: PencilLineIcon },
              { value: "preview", label: "Preview", icon: SmartphoneIcon },
            ] as const
          ).map(({ value, label, icon: Icon }) => (
            <SegmentedControlItem
              aria-pressed={mobileView === value}
              className="flex-1"
              data-pressed={mobileView === value ? "" : undefined}
              key={value}
              onClick={() => setMobileView(value)}
            >
              <Icon aria-hidden="true" />
              {label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      )}

      {/* On phones the preview gets the screen to itself: the status card belongs to editing. */}
      {showEditor && (
        <IndustryHeader
          bounds={bounds}
          module={mod}
          onOpenSettings={() => setSettingsOpen(true)}
          onPublishedChange={setPublished}
          onReset={reset}
          paused={company.status === "suspended"}
          published={config.published}
          scopeNote={entry.scoped ? describeScope(entry) : undefined}
          services={visible.length}
          stats={stats}
          workLabel={workLabel}
        />
      )}

      {showPreview && <LivePreview company={company} config={scoped} serviceId={service?.id} variant="screen" />}
      {showEditor && (
        <div
          className={cn(
            "grid min-w-0 items-start gap-4",
            service && (mode === "three" || mode === "two") ? "grid-cols-[16rem_minmax(0,1fr)]" : "grid-cols-1",
          )}
        >
          {/* With no services yet, one empty state explains it — not a list and an editor that are both empty. */}
          {service && servicesPane}
          <div className="flex min-w-0 scroll-mt-[calc(var(--shell-top,4rem)+1rem)] flex-col gap-4" ref={editorTop}>
            {editor}
            <ShareCard moduleId={moduleId} single={!multiIndustry} />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-w-0" ref={frame}>
      {mode === "three" ? (
        // The preview is a rail beside everything else, so the whole device fits under the top bar from the start.
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_22rem] items-start gap-x-6">
          <div className="flex min-w-0 flex-col gap-6">
            {header}
            {body}
          </div>
          <aside aria-label="Live preview" className={STICKY}>
            <LivePreview company={company} config={scoped} serviceId={service?.id} variant="column" />
          </aside>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-6">
          {header}
          {body}
        </div>
      )}

      {(mode === "two" || mode === "one") && (
        <ResponsiveSheet
          description={service ? `${mod.name} · ${service.name}` : mod.name}
          onOpenChange={setPreviewOpen}
          open={previewOpen}
          title="Live preview"
        >
          <LivePreview company={company} config={scoped} serviceId={service?.id} variant="sheet" />
        </ResponsiveSheet>
      )}
      <CalculatorSettingsSheet
        config={config}
        moduleName={mod.name}
        onOpenChange={setSettingsOpen}
        onSave={(settings) => edit((current) => ({ ...current, ...settings }))}
        open={settingsOpen}
      />
    </div>
  );
}

import { useReducedMotion } from "motion/react";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import { paths } from "@/app/paths";
import { Page, PageHeader } from "@/components/shared/page";
import { useCrumb } from "@/components/shell/crumbs";
import { useNow } from "@/components/shell/sync-clock";
import { estimateTotals } from "@/lib/estimate";
import { useCatalog, useCurrentUser, useLookups, useWorkspaceSlice } from "@/store";
import type { EstimateTemplate, ModuleId } from "@/types";
import { linesFromTemplate } from "../lib/lines";
import type { ProposalData } from "../proposal/proposal-document";
import { BUILDER_SECTION, type BuilderSeed, firstErrorSection, validateDraft, validUntilIso } from "./draft";
import { CustomerSection } from "./customer-section";
import { LineItemsSection } from "./line-items/line-items-section";
import { PreviewSheet } from "./preview-sheet";
import { type SummaryActionsProps, SummaryBar, type SummaryData, SummaryPanel, SummarySheet } from "./summary";
import { TemplateSection } from "./template-section";
import { PricingSection, ScopeSection } from "./terms-sections";
import { useEstimateDraft } from "./use-estimate-draft";
import { type SaveIntent, useSaveEstimate } from "./use-save-estimate";

/** Sections land below the sticky top bar when scrolled to. */
const SECTION_ANCHOR = "scroll-mt-[calc(var(--shell-top,0px)+1rem)]";

const NO_ERRORS: ReadonlySet<string> = new Set();

/** Where focus lands when a save attempt finds a problem in a section. */
const FIRST_FIX: Record<string, string> = {
  [BUILDER_SECTION.customer]: 'button[role="combobox"]',
  [BUILDER_SECTION.template]: '[role="radio"]',
  [BUILDER_SECTION.lines]: 'input[aria-invalid="true"], [data-add-lines]',
};

/**
 * The job estimator: a form on the left in five quiet steps, the live summary
 * on the right (a pinned bar and a drawer on narrow screens).
 */
export function EstimateBuilder({ seed }: { seed: BuilderSeed }): ReactElement {
  const { draft, update, lines } = useEstimateDraft(seed.draft);
  const lookups = useLookups();
  const catalog = useCatalog();
  const settings = useWorkspaceSlice("settings");
  const user = useCurrentUser();
  const reduceMotion = useReducedMotion();
  const now = useNow(60_000);
  const save = useSaveEstimate(seed.editing);
  const [showErrors, setShowErrors] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  useCrumb(seed.editing ? `Edit ${seed.editing.number}` : "New estimate");

  const totals = useMemo(() => estimateTotals(draft), [draft]);
  const errors = useMemo(() => validateDraft(draft), [draft]);
  const customer = lookups.customer(draft.customerId);
  const entry = draft.moduleId ? catalog.byModule[draft.moduleId] : undefined;
  const template = entry?.templates.find((candidate) => candidate.id === draft.templateId);

  /** Bring a section into view (after a drawer or sheet has let go of the page), optionally focusing a control in it. */
  const reveal = useCallback(
    (sectionId: string, focusSelector?: string): void => {
      window.requestAnimationFrame(() => {
        const section = document.getElementById(sectionId);
        section?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        if (focusSelector) section?.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
      });
    },
    [reduceMotion],
  );

  const submit = (intent: SaveIntent): void => {
    const problem = firstErrorSection(errors);
    if (problem) {
      setShowErrors(true);
      setSummaryOpen(false);
      setPreviewOpen(false);
      reveal(problem, FIRST_FIX[problem]);
      return;
    }
    save(draft, intent);
  };

  const changeModule = useCallback(
    (moduleId: ModuleId): void => {
      if (moduleId !== draft.moduleId) update({ moduleId, templateId: undefined });
    },
    [draft.moduleId, update],
  );

  const applyTemplate = (chosen: EstimateTemplate): void => {
    lines.replace(linesFromTemplate(chosen));
    update({ templateId: chosen.id, scope: chosen.scope, title: draft.title.trim() ? draft.title : chosen.name });
  };

  const startFromScratch = (): void => {
    lines.replace([]);
    // A template's scope goes with its lines; a scope written by hand stays.
    update({ templateId: undefined, ...(draft.templateId ? { scope: "" } : {}) });
    reveal(BUILDER_SECTION.lines, "[data-add-lines]");
  };

  const label = seed.editing ? `${seed.editing.number} · draft` : "New estimate";
  const summary: SummaryData = { totals, lineItems: draft.lineItems, customer, taxRate: draft.taxRate };
  const actions: SummaryActionsProps = {
    editing: seed.editing !== undefined,
    onPreview: () => {
      setSummaryOpen(false);
      setPreviewOpen(true);
    },
    onSave: () => submit("draft"),
    onSend: () => submit("send"),
  };
  const proposal: ProposalData = {
    number: seed.editing?.number,
    status: "draft",
    origin: seed.editing?.origin ?? "manual",
    title: draft.title.trim() || template?.name || "",
    lineItems: draft.lineItems,
    discount: draft.discount,
    taxRate: draft.taxRate,
    scope: draft.scope,
    terms: draft.terms,
    validUntil: validUntilIso(draft.validUntil),
    issuedAt: new Date(now).toISOString(),
    customer,
    preparedBy: user,
  };
  const priced = totals.subtotal - totals.discount > 0;

  return (
    <Page>
      <PageHeader
        backTo={
          seed.editing
            ? { label: seed.editing.number, to: paths.app.estimate(seed.editing.id) }
            : { label: "Estimates", to: paths.app.estimates }
        }
        description={
          seed.editing
            ? "Change anything before it goes out. Saving keeps it a draft; sending emails the customer."
            : "Pick the customer and a template, adjust the lines, and send a proposal they can accept online."
        }
        title={seed.editing ? `Edit ${seed.editing.number}` : "New estimate"}
      />
      <div className="@container min-w-0">
        <div className="grid min-w-0 gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem] @4xl:gap-6 @6xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className={SECTION_ANCHOR} id={BUILDER_SECTION.customer}>
              <CustomerSection
                draft={draft}
                error={showErrors ? errors.customer : undefined}
                update={update}
              />
            </div>
            <div className={SECTION_ANCHOR} id={BUILDER_SECTION.template}>
              <TemplateSection
                draft={draft}
                error={showErrors ? errors.module : undefined}
                onApply={applyTemplate}
                onModuleChange={changeModule}
                onScratch={startFromScratch}
                serviceCategory={seed.serviceCategory}
              />
            </div>
            <div className={SECTION_ANCHOR} id={BUILDER_SECTION.lines}>
              <LineItemsSection
                draft={draft}
                error={showErrors ? errors.lines : undefined}
                invalid={showErrors ? errors.unnamed : NO_ERRORS}
                ops={lines}
              />
            </div>
            <PricingSection
              defaultTaxRate={settings.taxRate}
              draft={draft}
              subtotal={totals.subtotal}
              update={update}
            />
            <ScopeSection draft={draft} templateName={template?.name} update={update} />
            <SummaryBar
              className="@4xl:hidden"
              lineCount={draft.lineItems.length}
              margin={priced ? totals.margin : undefined}
              onOpen={() => setSummaryOpen(true)}
              total={totals.total}
            />
          </div>
          <aside aria-label="Estimate summary" className="hidden min-w-0 @4xl:block">
            <div className="sticky top-[calc(var(--shell-top,0px)+1rem)]">
              <SummaryPanel actions={actions} data={summary} label={label} />
            </div>
          </aside>
        </div>
      </div>
      <SummarySheet actions={actions} data={summary} label={label} onOpenChange={setSummaryOpen} open={summaryOpen} />
      <PreviewSheet
        onOpenChange={setPreviewOpen}
        onSend={() => submit("send")}
        open={previewOpen}
        proposal={proposal}
      />
    </Page>
  );
}

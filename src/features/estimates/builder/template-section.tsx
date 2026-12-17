import { CheckIcon, FilePlus2Icon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField } from "@/components/shared/form-field";
import { Money } from "@/components/shared/money";
import { ModulePicker } from "@/components/shared/pickers";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge } from "@/components/shared/status-badge";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { describeScope, useCatalog } from "@/store";
import type { EstimateTemplate, ModuleId } from "@/types";
import { templateTotal } from "../lib/lines";
import type { EstimateDraft } from "./draft";
import { StepTitle } from "./step-title";

const TILE =
  "group relative flex min-h-28 min-w-0 flex-col gap-1.5 rounded-xl border bg-background p-3.5 text-start outline-none transition-[background-color,border-color,box-shadow,scale] duration-200 ease-(--ease-out-quint) hover:bg-accent/60 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/24 active:scale-[0.99] aria-pressed:border-primary/40 aria-pressed:bg-accent/60 motion-reduce:active:scale-100 dark:bg-input/32";

function SelectedMark(): ReactElement {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
      <CheckIcon aria-hidden="true" className="size-3" strokeWidth={3} />
    </span>
  );
}

function TemplateTile({
  template,
  selected,
  suggested,
  onSelect,
}: {
  template: EstimateTemplate;
  selected: boolean;
  suggested: boolean;
  onSelect: () => void;
}): ReactElement {
  const items = plural(template.lineItems.length, "item");
  return (
    <button aria-pressed={selected} className={TILE} onClick={onSelect} type="button">
      <span className="flex items-start justify-between gap-3">
        <span className="font-medium text-sm leading-5">{template.name}</span>
        {selected ? <SelectedMark /> : suggested && <ToneBadge tone="info">Suggested</ToneBadge>}
      </span>
      <span className="line-clamp-2 text-pretty text-muted-foreground text-xs leading-4">{template.description}</span>
      <span className="mt-auto flex items-end justify-between gap-3 pt-2 text-xs">
        <span className="text-muted-foreground">
          {template.usageCount > 0 ? `${items} · used ${plural(template.usageCount, "time")}` : items}
        </span>
        <span className="flex flex-col items-end">
          <span className="text-[11px] text-muted-foreground leading-4">Typically</span>
          <Money className="font-medium text-foreground text-sm" value={templateTotal(template)} />
        </span>
      </span>
    </button>
  );
}

export interface TemplateSectionProps {
  draft: EstimateDraft;
  /** The linked lead's service (a category NAME): its templates come first, marked "Suggested". */
  serviceCategory?: string;
  error?: string;
  onModuleChange: (moduleId: ModuleId) => void;
  onApply: (template: EstimateTemplate) => void;
  onScratch: () => void;
}

export function TemplateSection({
  draft,
  serviceCategory,
  error,
  onModuleChange,
  onApply,
  onScratch,
}: TemplateSectionProps): ReactElement {
  const catalog = useCatalog();
  const entry = draft.moduleId ? catalog.byModule[draft.moduleId] : undefined;
  const single = catalog.modules.length === 1;
  const [pending, setPending] = useState<EstimateTemplate | "scratch" | null>(null);

  const { templates, suggested } = useMemo(() => {
    const list = entry?.templates ?? [];
    const categoryId = entry?.categories.find((category) => category.name === serviceCategory)?.id;
    const matches = new Set(list.filter((t) => categoryId !== undefined && t.categoryId === categoryId).map((t) => t.id));
    // A suggestion has to narrow the choice: when every template matches, none is singled out.
    const narrowing = matches.size < list.length ? matches : new Set<string>();
    return {
      templates: [...list].sort((a, b) => Number(narrowing.has(b.id)) - Number(narrowing.has(a.id))),
      suggested: narrowing,
    };
  }, [entry, serviceCategory]);

  const hasLines = draft.lineItems.length > 0;
  const fromScratch = hasLines && draft.templateId === undefined;
  const current = templates.find((t) => t.id === draft.templateId);

  // Anything that would throw lines away asks first.
  const choose = (choice: EstimateTemplate | "scratch"): void => {
    if (choice === "scratch") {
      if (fromScratch) return;
      if (hasLines) setPending("scratch");
      else onScratch();
      return;
    }
    if (choice.id === draft.templateId) return;
    if (hasLines) setPending(choice);
    else onApply(choice);
  };

  let picker: ReactNode = null;
  if (!single) {
    picker = (
      <FormField error={error} label="Trade">
        <ModulePicker onChange={onModuleChange} value={draft.moduleId} />
      </FormField>
    );
  }

  return (
    <SectionCard
      contentClassName="@container flex flex-col gap-5"
      description={
        single
          ? "Start from one of your templates — it fills in the lines and the scope — or from scratch."
          : "Pick the trade, then start from one of its templates or from scratch."
      }
      title={
        <StepTitle done={Boolean(draft.moduleId) && (draft.templateId !== undefined || hasLines)} step={2}>
          {single ? "Template" : "Industry & template"}
        </StepTitle>
      }
    >
      {picker}
      {entry ? (
        <div className="flex flex-col gap-2.5">
          <p className="text-muted-foreground text-xs">
            {entry.module.name}
            {entry.scoped && ` · ${describeScope(entry)}`} · {plural(templates.length, "template")}
          </p>
          <div className="grid gap-2 @lg:grid-cols-2">
            {templates.map((template) => (
              <TemplateTile
                key={template.id}
                onSelect={() => choose(template)}
                selected={template.id === draft.templateId}
                suggested={suggested.has(template.id)}
                template={template}
              />
            ))}
            <button
              aria-pressed={fromScratch}
              className={cn(TILE, "border-dashed")}
              onClick={() => choose("scratch")}
              type="button"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-2 font-medium text-sm leading-5">
                  <FilePlus2Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                  Start from scratch
                </span>
                {fromScratch && <SelectedMark />}
              </span>
              <span className="text-pretty text-muted-foreground text-xs leading-4">
                Pick lines from your price book or write your own.
              </span>
            </button>
          </div>
          {templates.length === 0 && (
            <p className="text-pretty text-muted-foreground text-xs">
              No {entry.module.name} templates yet.{" "}
              <Link
                className="font-medium text-foreground underline-offset-4 hover:underline"
                to={paths.app.settingsTab("templates")}
              >
                Create one in Settings
              </Link>{" "}
              to quote this work in a click next time.
            </p>
          )}
        </div>
      ) : (
        !single && <p className="text-muted-foreground text-sm">Choose a trade to see its templates.</p>
      )}
      <ConfirmDialog
        confirmLabel={pending === "scratch" ? "Clear lines" : "Replace lines"}
        description={
          pending === "scratch"
            ? `This removes the ${plural(draft.lineItems.length, "line")} and the scope${current ? ` from “${current.name}”` : ""}, so you can build it line by line.`
            : `The ${plural(draft.lineItems.length, "line")} and the scope of work are replaced with “${pending?.name ?? ""}”. Your customer, pricing and terms stay as they are.`
        }
        onConfirm={() => {
          if (pending === "scratch") onScratch();
          else if (pending) onApply(pending);
        }}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        open={pending !== null}
        title={pending === "scratch" ? "Start from scratch?" : `Apply “${pending?.name ?? ""}”?`}
      />
    </SectionCard>
  );
}

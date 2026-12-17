import { RefreshCwIcon } from "lucide-react";
import { type ChangeEvent, type ReactElement, useMemo, useState } from "react";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { useSelectPopupPlacement } from "@/components/shared/inputs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Catalog } from "@/lib/catalog";
import { money, percent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { EstimateTemplate, ModuleId } from "@/types";
import { marginClass } from "../price-book/price-book-utils";
import { type LineErrors, TemplateLinesEditor } from "./template-lines-editor";
import { type DraftLine, draftLine, lineTotals, parseQty, priceIndex, toTemplateLine } from "./template-utils";

/** The select value for "not tied to one service". */
const GENERAL = "general";

interface Draft {
  moduleId: ModuleId;
  name: string;
  description: string;
  categoryId: string;
  scope: string;
  lines: DraftLine[];
}

interface Errors {
  name?: string;
  lines?: string;
  lineKeys: LineErrors;
}

const NO_ERRORS: Errors = { lineKeys: { name: new Set(), qty: new Set() } };

export interface TemplateEditorSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalog: Catalog;
  /** The template being edited; a new one when absent. */
  template?: EstimateTemplate;
  /** Industry for a new template. */
  moduleId: ModuleId;
  onSave: (template: Omit<EstimateTemplate, "id" | "usageCount">) => void;
}

/**
 * Create or edit an estimate template. Mount it fresh for each opening (key
 * it): the draft starts from the store as it is then.
 */
export function TemplateEditorSheet({ open, onOpenChange, catalog, template, moduleId, onSave }: TemplateEditorSheetProps): ReactElement {
  const placement = useSelectPopupPlacement();
  const [draft, setDraft] = useState<Draft>(() => ({
    moduleId: template?.moduleId ?? moduleId,
    name: template?.name ?? "",
    description: template?.description ?? "",
    categoryId: template?.categoryId ?? GENERAL,
    scope: template?.scope ?? "",
    lines: (template?.lineItems ?? []).map(draftLine),
  }));
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);
  const entry = catalog.byModule[draft.moduleId];
  const granted = entry?.granted ?? [];
  const index = useMemo(() => priceIndex(entry?.priceBook ?? []), [entry]);

  const totals = lineTotals(
    draft.lines.map((line) => ({
      qty: parseQty(line.qty) ?? 0,
      unitPrice: line.unitPrice ?? 0,
      unitCost: line.unitCost ?? 0,
      optional: line.optional,
    })),
  );
  // Lines whose price no longer matches the price-book item of the same name.
  const stale = draft.lines.filter((line) => {
    const item = index.get(line.name.trim().toLowerCase());
    return item !== undefined && (item.unitPrice !== line.unitPrice || item.unitCost !== line.unitCost);
  });

  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => setDraft((current) => ({ ...current, [key]: value }));

  const refreshPrices = (): void =>
    set(
      "lines",
      draft.lines.map((line) => {
        const item = index.get(line.name.trim().toLowerCase());
        return item ? { ...line, unitPrice: item.unitPrice, unitCost: item.unitCost } : line;
      }),
    );

  const submit = (): boolean => {
    const lineKeys: LineErrors = {
      name: new Set(draft.lines.filter((line) => !line.name.trim()).map((line) => line.key)),
      qty: new Set(draft.lines.filter((line) => !((parseQty(line.qty) ?? 0) > 0)).map((line) => line.key)),
    };
    const found: Errors = {
      name: draft.name.trim() ? undefined : "Name the template the way the office will look for it",
      lines:
        draft.lines.length === 0
          ? "Add at least one line"
          : lineKeys.name.size + lineKeys.qty.size > 0
            ? "Every line needs a name and a quantity above zero"
            : undefined,
      lineKeys,
    };
    setErrors(found);
    if (found.name || found.lines) return false;
    const categoryId = draft.categoryId === GENERAL ? undefined : draft.categoryId;
    onSave({
      moduleId: draft.moduleId,
      name: draft.name.trim(),
      description: draft.description.trim(),
      scope: draft.scope.trim(),
      lineItems: draft.lines.map(toTemplateLine),
      ...(categoryId ? { categoryId } : {}),
    });
    return true;
  };

  const moduleItems = Object.fromEntries(catalog.modules.map((m) => [m.module.id, m.module.name]));
  const serviceItems = {
    [GENERAL]: `Any ${entry?.module.name ?? ""} job`,
    ...Object.fromEntries(granted.map((category) => [category.id, category.name])),
  };

  return (
    <FormSheet
      description={template ? "Changes apply to new estimates started from this template." : "Reusable lines and scope for estimates you write often."}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      size="xl"
      submitLabel={template ? "Save template" : "Create template"}
      title={template ? "Edit template" : "New template"}
    >
      <FormSection title="About">
        <FormField error={errors.name} label="Name">
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              set("name", event.target.value);
              if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
            }}
            placeholder="e.g. Water heater swap, 50-gallon gas"
            value={draft.name}
          />
        </FormField>
        <FormRow>
          {!template && catalog.modules.length > 1 && (
            <FormField label="Industry">
              <Select
                items={moduleItems}
                onValueChange={(next: ModuleId | null) => {
                  // Lines and the service belong to one trade: start them over for another.
                  if (next && next !== draft.moduleId) setDraft((current) => ({ ...current, moduleId: next, categoryId: GENERAL, lines: [] }));
                }}
                value={draft.moduleId}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectPopup {...placement}>
                  {catalog.modules.map((m) => (
                    <SelectItem key={m.module.id} value={m.module.id}>
                      {m.module.name}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </FormField>
          )}
          <FormField hint="Offered first when an estimate is for this service." label="Service">
            <Select items={serviceItems} onValueChange={(next: string | null) => next && set("categoryId", next)} value={draft.categoryId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup {...placement}>
                <SelectItem value={GENERAL}>{serviceItems[GENERAL]}</SelectItem>
                {granted.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </FormField>
        </FormRow>
        <FormField hint="A line for the office: when to use this template." label="Description" optional>
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>) => set("description", event.target.value)}
            value={draft.description}
          />
        </FormField>
      </FormSection>

      <FormSection
        description="Priced from your price book when you add them; adjust quantities and prices to fit the job."
        title="Line items"
      >
        {stale.length > 0 && (
          <div className="flex flex-col gap-2 rounded-xl border border-warning/24 bg-warning/8 px-3.5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between dark:bg-warning/16">
            <span className="text-pretty">
              {plural(stale.length, "line")} {stale.length === 1 ? "is" : "are"} priced differently from your price book.
            </span>
            <Button className="shrink-0" onClick={refreshPrices} size="sm" variant="outline">
              <RefreshCwIcon aria-hidden="true" />
              Use current prices
            </Button>
          </div>
        )}
        <TemplateLinesEditor
          errors={errors.lineKeys}
          lines={draft.lines}
          moduleId={draft.moduleId}
          onChange={(lines) => {
            set("lines", lines);
            if (errors.lines) setErrors(NO_ERRORS);
          }}
        />
        {errors.lines && (
          <p className="text-destructive-foreground text-xs" role="alert">
            {errors.lines}
          </p>
        )}
        <dl className="grid grid-cols-3 gap-3 rounded-xl bg-muted/56 px-4 py-3 dark:bg-muted/40">
          <div>
            <dt className="text-muted-foreground text-xs">Subtotal</dt>
            <dd className="nums font-semibold text-sm">{money(totals.subtotal, { cents: true })}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Cost</dt>
            <dd className="nums text-sm">{money(totals.cost, { cents: true })}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Margin</dt>
            <dd className={cn("nums font-medium text-sm", marginClass(totals.margin))}>
              {totals.margin === undefined ? "—" : percent(totals.margin)}
            </dd>
          </div>
          {totals.optional > 0 && (
            <p className="col-span-3 text-muted-foreground text-xs">
              Plus <span className="nums">{money(totals.optional, { cents: true })}</span> in optional add-ons the customer can choose.
            </p>
          )}
        </dl>
      </FormSection>

      <FormSection title="Scope of work">
        <FormField hint="Printed on the estimate above the line items." label="What the customer gets">
          <Textarea
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) => set("scope", event.target.value)}
            rows={5}
            value={draft.scope}
          />
        </FormField>
      </FormSection>
    </FormSheet>
  );
}

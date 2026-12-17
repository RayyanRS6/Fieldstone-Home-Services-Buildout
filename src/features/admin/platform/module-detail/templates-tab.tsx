import { FileTextIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { estimateTotals, lineTotal } from "@/lib/estimate";
import { money, number, percent, plural } from "@/lib/format";
import type { EstimateLineItem, EstimateTemplate, IndustryModule } from "@/types";

/** "2 × $1,450" — whole dollars unless the unit price carries cents. */
function qtyTimesPrice(item: Pick<EstimateLineItem, "qty" | "unit" | "unitPrice">): string {
  const unitPrice = money(item.unitPrice, { cents: !Number.isInteger(item.unitPrice) });
  const unit = item.unit === "ea" ? "" : ` ${item.unit}`;
  return `${number(item.qty)}${unit} × ${unitPrice}`;
}

function TemplateCard({ template, categoryName }: { template: EstimateTemplate; categoryName?: string }): ReactElement {
  const { lines, totals, optional } = useMemo(() => {
    const withIds: EstimateLineItem[] = template.lineItems.map((item, index) => ({
      ...item,
      id: `${template.id}-${index}`,
    }));
    return {
      lines: withIds,
      totals: estimateTotals({ lineItems: withIds, discount: 0, taxRate: 0 }),
      optional: withIds.filter((item) => item.optional).reduce((sum, item) => sum + lineTotal(item), 0),
    };
  }, [template]);

  return (
    <SectionCard
      action={
        <span className="nums text-muted-foreground text-xs">
          {template.usageCount > 0 ? `Used ${plural(template.usageCount, "time")}` : "Not used yet"}
        </span>
      }
      contentClassName="flex flex-col gap-4"
      description={template.description}
      footer={
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span>
            {percent(totals.margin)} margin
            {optional > 0 && <> · {money(optional)} in optional add-ons</>}
          </span>
          <span className="text-foreground">
            Total <Money className="font-semibold text-base" value={totals.total} />
          </span>
        </div>
      }
      title={template.name}
    >
      {categoryName && (
        <Badge className="w-fit font-normal" variant="secondary">
          {categoryName}
        </Badge>
      )}
      <blockquote className="line-clamp-3 border-s-2 ps-3 text-pretty text-muted-foreground text-sm">
        {template.scope}
      </blockquote>
      <ul className="flex flex-col divide-y text-sm">
        {lines.map((item) => (
          <li className="flex items-baseline justify-between gap-4 py-2 first:pt-0 last:pb-0" key={item.id}>
            <span className="min-w-0">
              <span className="text-pretty">{item.name}</span>
              {item.optional && (
                <Badge className="ms-2 align-middle" size="sm" variant="outline">
                  Optional
                </Badge>
              )}
              <span className="nums block text-muted-foreground text-xs">{qtyTimesPrice(item)}</span>
            </span>
            <Money className={item.optional ? "text-muted-foreground" : "font-medium"} value={lineTotal(item)} />
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/** Estimate templates as a company receives them: scope wording, line items and what the estimate comes to. */
export function TemplatesTab({ module: mod }: { module: IndustryModule }): ReactElement {
  const categoryNames = useMemo(
    () => new Map(mod.serviceCategories.map((category) => [category.id, category.name])),
    [mod.serviceCategories],
  );

  if (mod.estimateTemplates.length === 0) {
    return (
      <SectionCard>
        <EmptyState icon={FileTextIcon} title="No templates yet" />
      </SectionCard>
    );
  }

  return (
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      {mod.estimateTemplates.map((template) => (
        <TemplateCard
          categoryName={template.categoryId ? categoryNames.get(template.categoryId) : undefined}
          key={template.id}
          template={template}
        />
      ))}
    </div>
  );
}

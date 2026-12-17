import { CopyIcon, EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react";
import type { ReactElement } from "react";
import { Money } from "@/components/shared/money";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { number, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { EstimateTemplate } from "@/types";
import type { TemplateSummary } from "./template-utils";

interface TemplateCardProps {
  template: EstimateTemplate;
  summary: TemplateSummary;
  /** What it quotes ("Bathroom remodels", "Any job of the trade"); left out when it would say nothing new. */
  serviceLabel?: string;
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

function usage(count: number): string {
  if (count === 0) return "not used yet";
  return count === 1 ? "used once" : `used ${number(count)} times`;
}

/** One template: what it quotes, what it comes to at today's prices and how often it is used. */
export function TemplateCard({ template, summary, serviceLabel, onOpen, onDuplicate, onDelete }: TemplateCardProps): ReactElement {
  return (
    <Card
      className="group/card relative min-w-0 transition-[background-color,box-shadow] duration-200 ease-(--ease-out-quint) hover:bg-accent/32 has-[[data-slot=card-open]:focus-visible]:ring-2 has-[[data-slot=card-open]:focus-visible]:ring-ring"
      data-testid="template-card"
    >
      {/* The whole card opens the editor; the menu sits above this layer. */}
      <button
        aria-label={`Edit ${template.name}`}
        className="absolute inset-0 rounded-2xl outline-none"
        data-slot="card-open"
        onClick={onOpen}
        type="button"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <h3 className="min-w-0 flex-1 text-pretty font-semibold text-sm leading-5">{template.name}</h3>
          <Menu>
            <Tooltip>
              <TooltipTrigger
                render={
                  <MenuTrigger
                    render={
                      <Button
                        aria-label={`Actions for ${template.name}`}
                        className="relative z-10 -me-2 -mt-1.5"
                        size="icon-sm"
                        variant="ghost"
                      />
                    }
                  />
                }
              >
                <EllipsisIcon aria-hidden="true" />
              </TooltipTrigger>
              <TooltipPopup>Template actions</TooltipPopup>
            </Tooltip>
            <MenuPopup align="end" className={cn("min-w-40", MENU_POPUP)}>
              <MenuItem onClick={onOpen}>
                <PencilIcon aria-hidden="true" />
                Edit
              </MenuItem>
              <MenuItem onClick={onDuplicate}>
                <CopyIcon aria-hidden="true" />
                Duplicate
              </MenuItem>
              <MenuSeparator />
              <MenuItem onClick={onDelete} variant="destructive">
                <Trash2Icon aria-hidden="true" />
                Delete
              </MenuItem>
            </MenuPopup>
          </Menu>
        </div>
        {/* A template written without a description is summed up by its lines. */}
        <p className="line-clamp-2 text-pretty text-[13px] text-muted-foreground leading-5">
          {template.description || template.lineItems.map((line) => line.name).join(" · ") || "No lines yet"}
        </p>
        {(serviceLabel || summary.drifted > 0) && (
          <div className="mt-auto flex min-w-0 flex-wrap items-center gap-1.5">
            {serviceLabel && (
              <Badge className="max-w-full" variant="secondary">
                <span className="truncate">{serviceLabel}</span>
              </Badge>
            )}
            {summary.drifted > 0 && (
              <Badge variant="warning">{plural(summary.drifted, "price")} changed since saved</Badge>
            )}
          </div>
        )}
      </div>
      <div className="flex min-w-0 items-baseline justify-between gap-3 border-t px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <Money className="font-semibold text-base tracking-tight" value={summary.subtotal} />
          <span className="ms-1.5 text-muted-foreground text-xs">at today’s prices</span>
        </div>
        <span className="nums shrink-0 text-muted-foreground text-xs">
          {plural(summary.lines, "line")} · {usage(template.usageCount)}
        </span>
      </div>
    </Card>
  );
}

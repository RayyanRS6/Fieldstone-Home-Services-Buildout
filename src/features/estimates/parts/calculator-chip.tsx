import { CalculatorIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Marks an estimate the customer built themselves in the online price calculator. */
export function CalculatorChip({ className }: { className?: string }): ReactElement {
  return (
    <Badge
      // 12px on phones too: next to a title it is a marker, not a second label.
      className={cn("shrink-0 text-muted-foreground max-sm:h-5 max-sm:text-xs", className)}
      title="Built by the customer in the price calculator"
      variant="outline"
    >
      <CalculatorIcon aria-hidden="true" />
      Calculator
      <span className="sr-only">: built by the customer</span>
    </Badge>
  );
}

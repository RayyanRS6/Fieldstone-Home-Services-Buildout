import type { ReactElement } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { cn } from "@/lib/utils";
import type { Company } from "@/types";

export interface CompanyStackProps {
  companies: readonly Company[];
  /** Avatars shown before a "+N" chip. */
  max?: number;
  className?: string;
}

/**
 * Overlapping company avatars, like an avatar stack. Decorative — the avatars
 * carry their name as a native title, and the text beside the stack says how many.
 */
export function CompanyStack({ companies, max = 5, className }: CompanyStackProps): ReactElement | null {
  if (companies.length === 0) return null;
  const shown = companies.slice(0, max);
  const hidden = companies.length - shown.length;
  return (
    <span aria-hidden="true" className={cn("flex items-center -space-x-1", className)}>
      {shown.map((company) => (
        <CompanyAvatar className="ring-2 ring-card" company={company} key={company.id} size="sm" />
      ))}
      {hidden > 0 && (
        <span className="nums inline-flex size-6 items-center justify-center rounded-md bg-muted font-medium text-[0.625rem] text-muted-foreground ring-2 ring-card">
          +{hidden}
        </span>
      )}
    </span>
  );
}

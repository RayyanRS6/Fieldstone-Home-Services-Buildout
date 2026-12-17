import type { ReactElement } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { IndustryModule } from "@/types";

/**
 * A module's service categories as checkboxes — name, one line about it and
 * how many job types it holds. Shared by the wizard and the company detail.
 */
export function ScopeChecklist({
  module: mod,
  value,
  onChange,
  invalid = false,
  className,
}: {
  module: IndustryModule;
  value: readonly string[];
  onChange: (next: string[]) => void;
  invalid?: boolean;
  className?: string;
}): ReactElement {
  const toggle = (categoryId: string, checked: boolean): void => {
    const next = checked ? [...value, categoryId] : value.filter((id) => id !== categoryId);
    // Keep catalog order, whatever order they were ticked in.
    onChange(mod.serviceCategories.map((category) => category.id).filter((id) => next.includes(id)));
  };

  return (
    <ul aria-label={`${mod.name} service lines`} className={cn("grid gap-1 @lg:grid-cols-2", className)}>
      {mod.serviceCategories.map((category) => {
        const checked = value.includes(category.id);
        return (
          <li key={category.id}>
            <label
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg px-2.5 py-2 transition-colors duration-150 hover:bg-accent/60",
                checked && "bg-accent/40",
              )}
            >
              <Checkbox
                aria-invalid={invalid || undefined}
                checked={checked}
                className="mt-0.5"
                onCheckedChange={(next) => toggle(category.id, next)}
              />
              <span className="flex min-w-0 flex-col">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium text-sm leading-5">{category.name}</span>
                  <span className="nums shrink-0 text-muted-foreground text-xs">
                    {plural(category.jobTypes.length, "job type")}
                  </span>
                </span>
                <span className="line-clamp-1 text-muted-foreground text-xs leading-4">{category.description}</span>
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

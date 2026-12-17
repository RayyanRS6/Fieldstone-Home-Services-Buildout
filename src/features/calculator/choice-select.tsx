import type { LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Select, SelectGroup, SelectGroupLabel, SelectItem, SelectPopup, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface ChoiceItem<V extends string> {
  value: V;
  label: string;
  /** Shown before the label, in the list and on the trigger. */
  icon?: LucideIcon;
  /** Shown instead of `label` inside the open list. */
  content?: ReactNode;
  disabled?: boolean;
}

export interface ChoiceGroup<V extends string> {
  label?: string;
  items: ChoiceItem<V>[];
}

export interface ChoiceSelectProps<V extends string> {
  value: V | undefined;
  onChange: (value: V) => void;
  /** Flat list, or groups separated by hairlines. */
  items: ChoiceItem<V>[] | ChoiceGroup<V>[];
  placeholder?: string;
  id?: string;
  className?: string;
  size?: "sm" | "default";
  "aria-label"?: string;
  /** Shown on the trigger when the value matches no item (a dangling reference). */
  missingLabel?: string;
}

function isGrouped<V extends string>(items: ChoiceItem<V>[] | ChoiceGroup<V>[]): items is ChoiceGroup<V>[] {
  return items.length > 0 && "items" in (items[0] as object);
}

/** A labelled single choice built on the coss Select, for the builder's many small pickers. */
export function ChoiceSelect<V extends string>({
  value,
  onChange,
  items,
  placeholder,
  id,
  className,
  size = "default",
  "aria-label": ariaLabel,
  missingLabel,
}: ChoiceSelectProps<V>): ReactElement {
  const groups: ChoiceGroup<V>[] = isGrouped(items) ? items : [{ items }];
  const current = groups.flatMap((group) => group.items).find((item) => item.value === value);
  const shown = current?.label ?? (value !== undefined && missingLabel ? missingLabel : undefined);
  const CurrentIcon = current?.icon;

  return (
    <Select<V> onValueChange={(next) => next !== null && onChange(next)} value={value ?? null}>
      <SelectTrigger aria-label={ariaLabel} className={cn("min-w-0", className)} id={id} size={size}>
        <SelectValue className={cn("flex min-w-0 items-center gap-1.5", !shown && "text-muted-foreground")}>
          {() => (
            <>
              {CurrentIcon && <CurrentIcon aria-hidden="true" className="text-muted-foreground" />}
              <span className="truncate">{shown ?? placeholder}</span>
            </>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectPopup alignItemWithTrigger={false} className="max-w-[min(26rem,calc(100vw-2rem))]">
        {groups.map((group, index) => (
          <SelectGroup key={group.label ?? index}>
            {index > 0 && <SelectSeparator />}
            {group.label && <SelectGroupLabel>{group.label}</SelectGroupLabel>}
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <SelectItem disabled={item.disabled} key={item.value} value={item.value}>
                  {item.content ??
                    (Icon ? (
                      <span className="flex items-center gap-2">
                        <Icon aria-hidden="true" className="text-muted-foreground" />
                        {item.label}
                      </span>
                    ) : (
                      item.label
                    ))}
                </SelectItem>
              );
            })}
          </SelectGroup>
        ))}
      </SelectPopup>
    </Select>
  );
}

import { CheckIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { ROLE } from "@/data/labels";
import { useEnabledModules } from "@/store";
import type { ModuleId, TeamRole } from "@/types";

/** Role picker whose options explain what each role can do. */
export function RoleSelect({
  value,
  onChange,
  roles,
  disabled = false,
}: {
  value: TeamRole;
  onChange: (role: TeamRole) => void;
  roles: readonly TeamRole[];
  disabled?: boolean;
}): ReactElement {
  return (
    <Select<TeamRole>
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      value={value}
    >
      <SelectTrigger>
        <SelectValue>{(current: TeamRole) => ROLE[current].label}</SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {roles.map((role) => (
          <SelectItem key={role} value={role}>
            <span className="flex flex-col py-0.5">
              <span>{ROLE[role].label}</span>
              <span className="text-muted-foreground text-xs">{ROLE[role].description}</span>
            </span>
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

/**
 * The trades someone works in, as toggles — only the company's own industries.
 * Renders nothing for a single-trade company: the form fills that one in.
 */
export function SkillToggles({
  value,
  onChange,
  id,
}: {
  value: readonly ModuleId[];
  onChange: (skills: ModuleId[]) => void;
  id?: string;
}): ReactElement {
  const modules = useEnabledModules();
  return (
    <div aria-label="Skills" className="flex flex-wrap gap-2" id={id} role="group">
      {modules.map((module) => {
        const pressed = value.includes(module.id);
        return (
          <Toggle
            className="group h-10 gap-2 ps-1.5 pe-3 data-pressed:border-foreground/32 data-pressed:bg-accent sm:h-9"
            key={module.id}
            onPressedChange={(next) =>
              onChange(
                modules
                  .filter((other) => (other.id === module.id ? next : value.includes(other.id)))
                  .map((other) => other.id),
              )
            }
            pressed={pressed}
            variant="outline"
          >
            <ModuleIcon moduleId={module.id} size="sm" />
            {module.name}
            <CheckIcon
              aria-hidden="true"
              className="-me-1 size-3.5 opacity-0 transition-opacity duration-150 group-data-pressed:opacity-100"
            />
          </Toggle>
        );
      })}
    </div>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

/** A US number is complete at ten digits (an empty field is fine where the phone is optional). */
export function isCompletePhone(value: string): boolean {
  return value.replace(/\D/g, "").length === 10;
}

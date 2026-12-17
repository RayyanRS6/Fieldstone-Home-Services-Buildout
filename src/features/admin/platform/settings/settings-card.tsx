import { CheckIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import type { SettingsDraft } from "./use-settings-draft";

/** A section of platform settings: its fields, and a footer that saves them with a quiet confirmation. */
export function SettingsCard<T>({
  title,
  description,
  draft,
  action,
  canSave = true,
  flush = false,
  children,
  testId,
}: {
  title: string;
  description?: string;
  draft?: SettingsDraft<T>;
  action?: ReactNode;
  /** False while a field is invalid. */
  canSave?: boolean;
  /** A table or list running edge to edge, like `SectionCard flush`. */
  flush?: boolean;
  children: ReactNode;
  testId?: string;
}): ReactElement {
  return (
    <section data-testid={testId}>
      <SectionCard
        action={action}
        contentClassName={flush ? undefined : "flex flex-col gap-5"}
        flush={flush}
        description={description}
        footer={
          draft && (
            <div className="flex items-center justify-end gap-3">
              <span aria-live="polite" className="me-auto flex items-center gap-1.5">
                {draft.dirty ? (
                  "Unsaved changes"
                ) : draft.justSaved ? (
                  <>
                    <CheckIcon aria-hidden="true" className="size-3.5 text-success" />
                    Saved
                  </>
                ) : null}
              </span>
              {draft.dirty && (
                <Button onClick={draft.reset} size="sm" variant="ghost">
                  Discard
                </Button>
              )}
              <Button disabled={!draft.dirty || !canSave} onClick={draft.save} size="sm">
                Save
              </Button>
            </div>
          )
        }
        title={title}
      >
        {children}
      </SectionCard>
    </section>
  );
}

/** A label and description on the left, its switch on the right — the settings row for an on/off choice. */
export function SwitchRow({
  id,
  title,
  description,
  control,
}: {
  id: string;
  title: string;
  description: string;
  control: ReactNode;
}): ReactElement {
  return (
    <div className="flex items-start justify-between gap-6">
      <label className="min-w-0 cursor-pointer text-sm" htmlFor={id}>
        <span className="font-medium">{title}</span>
        <span className="mt-0.5 block text-pretty text-muted-foreground text-sm">{description}</span>
      </label>
      <div className="pt-0.5">{control}</div>
    </div>
  );
}

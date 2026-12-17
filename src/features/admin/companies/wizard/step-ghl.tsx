import { CircleCheckIcon, CircleIcon, CircleXIcon, ClockIcon, KeyRoundIcon, LoaderCircleIcon, PlugIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { GhlChip } from "@/components/shared/ghl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { CHOICE_CARD } from "../plan-cards";
import { type GhlMode, type GhlTestState, ghlChecks } from "./draft";
import type { StepProps } from "./step-company";

const MODES: { value: GhlMode; title: string; description: string; icon: typeof PlugIcon }[] = [
  {
    value: "now",
    title: "Connect now",
    description: "Paste the sub-account's location ID and a private integration token.",
    icon: PlugIcon,
  },
  {
    value: "later",
    title: "Connect later",
    description: "The workspace works right away; changes queue until GoHighLevel is connected.",
    icon: ClockIcon,
  },
];

/** Step 4 — link the company's GoHighLevel sub-account now (with a simulated test) or later. */
export function StepGhl({
  draft,
  update,
  errors,
  test,
  onTest,
  onSample,
}: StepProps & { test: GhlTestState; onTest: () => void; onSample: () => void }): ReactElement {
  const checks = ghlChecks(draft);

  return (
    <div className="flex flex-col gap-6">
      <RadioGroup
        aria-label="When to connect"
        className="grid gap-3 @lg:grid-cols-2"
        onValueChange={(value) => update({ ghlMode: value === "now" ? "now" : "later" })}
        value={draft.ghlMode}
      >
        {MODES.map((mode) => (
          <label className={cn(CHOICE_CARD, "items-start gap-3 p-4")} key={mode.value}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <mode.icon aria-hidden="true" className="size-4" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-medium text-sm">{mode.title}</span>
              <span className="text-muted-foreground text-xs leading-4">{mode.description}</span>
            </span>
            <Radio className="mt-0.5" value={mode.value} />
          </label>
        ))}
      </RadioGroup>

      {draft.ghlMode === "now" ? (
        <div className="flex flex-col gap-5">
          <FormRow>
            <FormField
              error={errors.locationId}
              hint="GoHighLevel › Settings › Business profile"
              label="Location ID"
              required
            >
              <Input
                autoComplete="off"
                className="font-mono"
                onChange={(event) => update({ locationId: event.target.value.trim() })}
                placeholder="Qm7XvR2kLp9TzW4sNc8B"
                spellCheck={false}
                value={draft.locationId}
              />
            </FormField>
            <FormField
              error={errors.token}
              hint="Stored encrypted; only the last 4 characters are ever shown"
              label="Private integration token"
              required
            >
              <Input
                autoComplete="off"
                className="font-mono"
                onChange={(event) => update({ token: event.target.value.trim() })}
                placeholder="pit-…"
                spellCheck={false}
                type="password"
                value={draft.token}
              />
            </FormField>
          </FormRow>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={!draft.locationId.trim() || !draft.token.trim()}
              loading={test.status === "testing"}
              onClick={onTest}
              variant="outline"
            >
              <PlugIcon aria-hidden="true" />
              Test connection
            </Button>
            <Button onClick={onSample} variant="ghost">
              <KeyRoundIcon aria-hidden="true" />
              Use a test sub-account
            </Button>
          </div>

          {test.status !== "idle" && (
            <div
              aria-live="polite"
              className={cn(
                "flex flex-col gap-2 rounded-xl border p-4",
                test.status === "passed" && "border-success/32 bg-success/4 dark:bg-success/8",
                test.status === "failed" && "border-destructive/32 bg-destructive/4 dark:bg-destructive/8",
              )}
            >
              <ul className="flex flex-col gap-2">
                {checks.map((check, index) => (
                  <CheckRow index={index} key={check} label={check} test={test} />
                ))}
              </ul>
              {test.status === "failed" && <p className="text-destructive-foreground text-xs">{test.error}</p>}
              {test.status === "passed" && (
                <p className="flex items-center gap-1.5 text-success-foreground text-xs">
                  <GhlChip /> Ready — sync starts the moment the company is created.
                </p>
              )}
            </div>
          )}
          {errors.ghl && (
            <p className="text-destructive-foreground text-sm" role="alert">
              {errors.ghl}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed p-4 text-muted-foreground text-sm">
          The company starts as <span className="font-medium text-foreground">Not connected</span>. Its workspace shows a
          “Connect GoHighLevel” banner, and you can link the sub-account later from its GoHighLevel tab.
        </div>
      )}
    </div>
  );
}

function CheckRow({ index, label, test }: { index: number; label: string; test: GhlTestState }): ReactElement {
  let state: "done" | "running" | "failed" | "waiting" = "waiting";
  if (test.status === "passed") state = "done";
  else if (test.status === "testing") state = index < test.passed ? "done" : index === test.passed ? "running" : "waiting";
  else if (test.status === "failed") state = index < test.passed ? "done" : index === test.passed ? "failed" : "waiting";

  const Icon = { done: CircleCheckIcon, running: LoaderCircleIcon, failed: CircleXIcon, waiting: CircleIcon }[state];
  return (
    <li
      className={cn(
        "flex items-center gap-2 text-sm transition-colors duration-200",
        state === "waiting" ? "text-muted-foreground/72" : "text-foreground",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-4 shrink-0",
          state === "done" && "text-success",
          state === "running" && "animate-spin text-muted-foreground motion-reduce:animate-none",
          state === "failed" && "text-destructive",
        )}
      />
      {label}
    </li>
  );
}

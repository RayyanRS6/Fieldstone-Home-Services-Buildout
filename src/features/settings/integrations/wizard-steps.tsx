/** The steps of the connect wizard and the pieces they share with the token dialog. */
import { ChevronRightIcon, CircleCheckIcon, CircleIcon, EyeIcon, EyeOffIcon, ShieldCheckIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useState } from "react";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { GHL_SCOPES } from "@/data/companies";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CONNECTION_CHECKS, SCOPE_AREAS } from "./constants";
import type { CheckRun } from "./hooks";
import { maskedToken } from "./selectors";

/* ── shared ────────────────────────────────────────────────────────────── */

/** "Settings › Business profile › Location ID" — where to click in GoHighLevel. */
export function WhereToFind({ trail, children }: { trail: string[]; children?: ReactNode }): ReactElement {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-muted/72 px-3.5 py-3 text-[13px]">
      <p className="font-medium text-foreground">Where to find it in GoHighLevel</p>
      <p className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-muted-foreground">
        {trail.map((crumb, index) => (
          <span className="inline-flex items-center gap-1" key={crumb}>
            {index > 0 && <ChevronRightIcon aria-hidden="true" className="size-3.5 opacity-64" />}
            <span className={cn(index === trail.length - 1 && "font-medium text-foreground")}>{crumb}</span>
          </span>
        ))}
      </p>
      {children && <p className="text-pretty text-muted-foreground">{children}</p>}
    </div>
  );
}

export interface TokenInputProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoFocus?: boolean;
}

/** Password-style token field with a reveal toggle. */
export function TokenInput({ value, onChange, error, autoFocus }: TokenInputProps): ReactElement {
  const [revealed, setRevealed] = useState(false);
  const toggleLabel = revealed ? "Hide token" : "Show token";
  return (
    <FormField
      error={error}
      hint="GoHighLevel shows a new token only once — copy it straight from the confirmation screen."
      label="Private Integration Token"
    >
      <InputGroup>
        <InputGroupInput
          autoComplete="off"
          autoFocus={autoFocus}
          className="font-mono"
          onValueChange={(next) => onChange(next)}
          placeholder="pit-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          spellCheck={false}
          type={revealed ? "text" : "password"}
          value={value}
        />
        <InputGroupAddon align="inline-end">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={toggleLabel}
                  aria-pressed={revealed}
                  onClick={() => setRevealed((current) => !current)}
                  size="icon-xs"
                  variant="ghost"
                />
              }
            >
              {revealed ? <EyeOffIcon /> : <EyeIcon />}
            </TooltipTrigger>
            <TooltipPopup>{toggleLabel}</TooltipPopup>
          </Tooltip>
        </InputGroupAddon>
      </InputGroup>
    </FormField>
  );
}

/** The checks of a simulated connection test, ticking one by one. */
export function CheckList({ checks, run }: { checks: readonly string[]; run: CheckRun }): ReactElement {
  return (
    <ol aria-live="polite" className="flex flex-col">
      {checks.map((label, index) => {
        const done = index < run.done;
        const running = run.state === "running" && index === run.done;
        return (
          <li className="flex min-h-10 items-center gap-3 border-b last:border-b-0" key={label}>
            <span className="relative flex size-5 shrink-0 items-center justify-center">
              {done ? (
                <CircleCheckIcon aria-hidden="true" className="size-5 text-success-foreground motion-safe:animate-pop" />
              ) : running ? (
                <Spinner aria-hidden="true" className="size-4 text-muted-foreground" role="presentation" />
              ) : (
                <CircleIcon aria-hidden="true" className="size-4 text-muted-foreground/48" />
              )}
            </span>
            <span className={cn("text-sm transition-colors duration-200", !done && !running && "text-muted-foreground")}>
              {label}
            </span>
            <span className="ms-auto text-muted-foreground text-xs">
              {done ? "Passed" : running ? "Checking…" : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The scopes to tick when creating the token, grouped by area. */
function ScopeNeeds(): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-medium text-sm">Scopes to select · {GHL_SCOPES.length}</p>
      <ul className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        {SCOPE_AREAS.map((area) => (
          <li className="flex min-w-0 flex-col gap-1" key={area.id}>
            <span className="text-muted-foreground text-xs">{area.label}</span>
            <span className="flex flex-wrap gap-1">
              {GHL_SCOPES.filter((scope) => scope.startsWith(area.id)).map((scope) => (
                <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] leading-4" key={scope}>
                  {scope}
                </code>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── steps ─────────────────────────────────────────────────────────────── */

export interface SubAccountStepProps {
  companyName: string;
  locationId: string;
  onChange: (value: string) => void;
  error?: string;
}

export function SubAccountStep({ companyName, locationId, onChange, error }: SubAccountStepProps): ReactElement {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-pretty text-muted-foreground text-sm">
        {companyName} connects to its own GoHighLevel sub-account. Its contacts, opportunities and calendars stay
        there — no other company on Fieldstone can see them.
      </p>
      <FormField error={error} label="Location ID">
        <Input
          autoComplete="off"
          autoFocus
          className="font-mono"
          onValueChange={(next) => onChange(next)}
          placeholder="e.g. V4bHpHs8QyN3jGdK6wTz"
          spellCheck={false}
          value={locationId}
        />
      </FormField>
      <WhereToFind trail={["Sub-account", "Settings", "Business profile", "Location ID"]}>
        It’s a 20-character code under General information, with a copy button next to it.
      </WhereToFind>
    </div>
  );
}

export interface TokenStepProps {
  token: string;
  onChange: (value: string) => void;
  error?: string;
}

export function TokenStep({ token, onChange, error }: TokenStepProps): ReactElement {
  return (
    <div className="flex flex-col gap-5">
      <WhereToFind trail={["Settings", "Private integrations", "Create new integration"]}>
        Name it “Fieldstone”, tick the scopes below and create it.
      </WhereToFind>
      <TokenInput autoFocus error={error} onChange={onChange} value={token} />
      <ScopeNeeds />
    </div>
  );
}

export function TestStep({ run, locationName }: { run: CheckRun; locationName: string }): ReactElement {
  const passed = run.state === "passed";
  return (
    <div className="flex flex-col gap-4">
      <p className="text-pretty text-muted-foreground text-sm">
        A quick round trip to GoHighLevel with the new token — nothing is changed in the sub-account.
      </p>
      <CheckList checks={CONNECTION_CHECKS} run={run} />
      <p
        className={cn(
          "flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] transition-opacity duration-200",
          passed ? "bg-success/8 text-success-foreground opacity-100 dark:bg-success/16" : "opacity-0",
        )}
        role="status"
      >
        <ShieldCheckIcon aria-hidden="true" className="size-4 shrink-0" />
        {passed && (
          <span>
            Connected to “{locationName}” · <span className="nums">{number(run.latencyMs ?? 0)} ms</span> round trip
          </span>
        )}
      </p>
    </div>
  );
}

interface ChoiceSelectProps {
  id: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}

/** A plain select over a list of names. */
function ChoiceSelect({ id, value, options, onChange }: ChoiceSelectProps): ReactElement {
  return (
    <Select<string> onValueChange={(next) => next !== null && onChange(next)} value={value}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectPopup>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

export interface MapStepProps {
  pipeline: string;
  calendar: string;
  pipelines: string[];
  calendars: string[];
  onPipeline: (value: string) => void;
  onCalendar: (value: string) => void;
}

export function MapStep({ pipeline, calendar, pipelines, calendars, onPipeline, onCalendar }: MapStepProps): ReactElement {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-pretty text-muted-foreground text-sm">
        Choose where Fieldstone’s leads and appointments live in GoHighLevel. You can fine-tune stage by stage later.
      </p>
      <FormField
        hint="The 7 Fieldstone stages match this pipeline’s stages by name."
        htmlFor="ghl-wizard-pipeline"
        label="Pipeline"
      >
        <ChoiceSelect id="ghl-wizard-pipeline" onChange={onPipeline} options={pipelines} value={pipeline} />
      </FormField>
      <FormField
        hint="New bookings land here; reschedules on either side move the same appointment."
        htmlFor="ghl-wizard-calendar"
        label="Calendar"
      >
        <ChoiceSelect id="ghl-wizard-calendar" onChange={onCalendar} options={calendars} value={calendar} />
      </FormField>
    </div>
  );
}

export interface DoneSummary {
  locationName: string;
  locationId: string;
  tokenLast4: string;
  pipeline: string;
  calendar: string;
  latencyMs: number | undefined;
}

export function DoneStep({ summary, reconnect }: { summary: DoneSummary; reconnect: boolean }): ReactElement {
  const rows: { label: string; value: ReactNode }[] = [
    { label: "Sub-account", value: summary.locationName },
    { label: "Location ID", value: <span className="break-all font-mono text-[13px]">{summary.locationId}</span> },
    { label: "Token", value: <span className="font-mono text-[13px]">{maskedToken(summary.tokenLast4)}</span> },
    { label: "Scopes", value: `${GHL_SCOPES.length} of ${GHL_SCOPES.length} granted` },
    { label: "Pipeline", value: summary.pipeline },
    { label: "Calendar", value: summary.calendar },
  ];
  if (summary.latencyMs !== undefined) {
    rows.push({ label: "Round trip", value: <span className="nums">{number(summary.latencyMs)} ms</span> });
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-success/8 text-success-foreground dark:bg-success/16">
          <CircleCheckIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-sm leading-5">Ready to {reconnect ? "reconnect" : "connect"}</p>
          <p className="text-pretty text-muted-foreground text-sm">
            {reconnect
              ? "Finish restores the two-way sync and pulls everything that changed in GoHighLevel while it was down."
              : "Finish runs the first sync: contacts, opportunities and appointments come across both ways."}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-xl bg-muted/72 px-4 py-3 text-sm">
        {rows.map((row) => (
          <div className="contents" key={row.label}>
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="min-w-0">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

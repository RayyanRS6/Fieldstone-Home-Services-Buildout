import { ArrowLeftIcon, MoonIcon, SunIcon } from "lucide-react";
import { type CSSProperties, type ReactElement, type ReactNode, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ModuleIcon } from "@/components/shared/module-badge";
import { PhoneFrame } from "@/components/shared/phone-frame";
import {
  CustomerPicker,
  JobPicker,
  JobTypePicker,
  LeadPicker,
  LeadSourcePicker,
  MemberMultiPicker,
  MemberPicker,
  ModulePicker,
  PriceBookPicker,
  PriorityPicker,
  ServiceCategoryPicker,
  StagePicker,
  TemplatePicker,
} from "@/components/shared/pickers";
import { Button } from "@/components/ui/button";
import { Card, CardPanel } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { describeScope } from "@/lib/catalog";
import { plural } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useCatalog, useCompanies, useCurrentCompany, useFieldMember, useSwitchCompany } from "@/store";
import type { LeadSource, LeadStageId, ModuleId, Priority } from "@/types";

/* ── frame ─────────────────────────────────────────────────────────────── */

function echo(value: unknown): string {
  return value === undefined ? "undefined" : JSON.stringify(value);
}

interface DemoProps {
  label: string;
  /** Id of the control the label points at. */
  htmlFor?: string;
  /** What the picker reported, printed under it. */
  output: string;
  className?: string;
  children: ReactNode;
}

/** One picker with its label and the value it reported. */
function Demo({ label, htmlFor, output, className, children }: DemoProps): ReactElement {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <p className="truncate font-mono text-[11px] text-muted-foreground leading-4">→ {output}</p>
    </div>
  );
}

function SectionTitle({ title, parts }: { title: string; parts: string }): ReactElement {
  return (
    <div className="flex flex-col gap-0.5">
      <h2 className="font-semibold text-sm">{title}</h2>
      <p className="font-mono text-muted-foreground text-xs">{parts}</p>
    </div>
  );
}

function Section({ title, parts, children }: { title: string; parts: string; children: ReactNode }): ReactElement {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <SectionTitle parts={parts} title={title} />
      <Card>
        <CardPanel className="grid gap-x-4 gap-y-5 p-4 sm:grid-cols-2 sm:p-6">{children}</CardPanel>
      </Card>
    </section>
  );
}

/* ── header ────────────────────────────────────────────────────────────── */

function CompanySwitcher(): ReactElement {
  const companies = useCompanies();
  const company = useCurrentCompany();
  const switchCompany = useSwitchCompany();
  return (
    <Select<string>
      onValueChange={(next) => {
        if (next !== null) switchCompany(next);
      }}
      value={company.id}
    >
      <SelectTrigger aria-label="Company" className="w-full sm:w-72">
        <SelectValue>{(id: string) => companies.find((c) => c.id === id)?.name}</SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {companies.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            <span className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="shrink-0 text-muted-foreground text-xs nums">{plural(c.modules.length, "module")}</span>
            </span>
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

function ThemeToggle(): ReactElement {
  const { resolved, toggle } = useTheme();
  const label = resolved === "dark" ? "Switch to light theme" : "Switch to dark theme";
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button aria-label={label} onClick={toggle} size="icon" variant="ghost" />}
      >
        {resolved === "dark" ? <SunIcon /> : <MoonIcon />}
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

function PreviewHeader(): ReactElement {
  return (
    <header className="flex flex-col gap-4">
      <Link
        className="inline-flex w-fit items-center gap-1.5 text-muted-foreground text-sm transition-colors hover:text-foreground"
        to={paths.home}
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        Launcher
      </Link>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex max-w-2xl flex-col gap-1">
          <p className="text-muted-foreground text-xs">Form kit</p>
          <h1 className="font-semibold text-xl tracking-tight sm:text-2xl">Pickers</h1>
          <p className="text-muted-foreground text-sm">
            Every picker reads the open company’s workspace and catalog. Switch companies to check a single-trade
            shop, a bathroom-only remodeler and a multi-trade contractor — values are echoed under each picker.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CompanySwitcher />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/** What the open company sells — the scope every catalog picker below is narrowed to. */
function ScopeSummary(): ReactElement {
  const catalog = useCatalog();
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle parts="useCatalog()" title="Service scope" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {catalog.modules.map((entry, index) => (
          <div
            className="flex animate-enter items-center gap-3 rounded-xl border bg-card p-3"
            key={entry.module.id}
            style={{ "--i": index } as CSSProperties}
          >
            <ModuleIcon moduleId={entry.module.id} />
            <div className="min-w-0">
              <p className="truncate font-medium text-sm">
                {entry.module.name}
                <span className="font-normal text-muted-foreground"> · {describeScope(entry)}</span>
              </p>
              <p className="truncate text-muted-foreground text-xs nums">
                {plural(entry.categories.length, "service")} · {plural(entry.templates.length, "template")} ·{" "}
                {plural(entry.priceBook.length, "price-book item")}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── gallery ───────────────────────────────────────────────────────────── */

function PeopleDemos({
  customerId,
  onCustomerChange,
}: {
  customerId: string | undefined;
  onCustomerChange: (customerId: string | undefined) => void;
}): ReactElement {
  const { modules } = useCatalog();
  const skill = modules[0]?.module.id;
  const [created, setCreated] = useState<string>();
  const [techId, setTechId] = useState<string>();
  const [ownerId, setOwnerId] = useState<string>();
  const [crewIds, setCrewIds] = useState<string[]>([]);

  return (
    <Section parts="CustomerPicker · MemberPicker · MemberMultiPicker" title="People">
      <Demo
        className="sm:col-span-2"
        htmlFor="pick-customer"
        label="Customer"
        output={created ? `onCreate(${echo(created)})` : echo(customerId)}
      >
        <CustomerPicker
          id="pick-customer"
          onChange={(next) => {
            setCreated(undefined);
            onCustomerChange(next);
          }}
          onCreate={setCreated}
          value={customerId}
        />
      </Demo>
      <Demo htmlFor="pick-tech" label="Technician" output={echo(techId)}>
        <MemberPicker
          id="pick-tech"
          onChange={setTechId}
          placeholder="Assign a technician"
          roles={["technician"]}
          skill={skill}
          value={techId}
        />
      </Demo>
      <Demo htmlFor="pick-owner" label="Lead owner" output={echo(ownerId)}>
        <MemberPicker id="pick-owner" onChange={setOwnerId} roles={["owner", "admin", "sales"]} value={ownerId} />
      </Demo>
      <Demo className="sm:col-span-2" htmlFor="pick-crew" label="Crew (up to 4)" output={echo(crewIds)}>
        <MemberMultiPicker
          id="pick-crew"
          max={4}
          onChange={setCrewIds}
          placeholder="Add crew members"
          roles={["technician"]}
          skill={skill}
          value={crewIds}
        />
      </Demo>
    </Section>
  );
}

function ServiceDemos(): ReactElement {
  const catalog = useCatalog();
  const [moduleId, setModuleId] = useState<ModuleId>();
  const [category, setCategory] = useState<string>();
  const [jobType, setJobType] = useState<string>();
  const [templateId, setTemplateId] = useState<string>();
  const [picked, setPicked] = useState<string[]>([]);
  const lastPicked = catalog.priceBook.find((item) => item.id === picked[picked.length - 1]);

  return (
    <Section parts="ModulePicker · ServiceCategoryPicker · JobTypePicker · TemplatePicker · PriceBookPicker" title="Services">
      <Demo
        className="sm:col-span-2"
        label="Trade"
        output={catalog.modules.length === 1 ? `${echo(moduleId)} (single trade — chosen for you, nothing rendered)` : echo(moduleId)}
      >
        <ModulePicker
          onChange={(next) => {
            setModuleId(next);
            setCategory(undefined);
            setJobType(undefined);
          }}
          value={moduleId}
        />
      </Demo>
      <Demo htmlFor="pick-service" label="Service" output={echo(category)}>
        <ServiceCategoryPicker
          id="pick-service"
          moduleId={moduleId}
          onChange={(next) => {
            setCategory(next);
            setJobType(undefined);
          }}
          value={category}
        />
      </Demo>
      <Demo htmlFor="pick-job-type" label="Job type" output={echo(jobType)}>
        <JobTypePicker
          categoryName={category}
          id="pick-job-type"
          moduleId={moduleId}
          onChange={setJobType}
          value={jobType}
        />
      </Demo>
      <Demo className="sm:col-span-2" htmlFor="pick-template" label="Estimate template (every trade)" output={echo(templateId)}>
        <TemplatePicker id="pick-template" onChange={setTemplateId} value={templateId} />
      </Demo>
      <Demo
        className="sm:col-span-2"
        htmlFor="pick-price-book"
        label="Add a line from the price book"
        output={
          lastPicked ? `onPick(${echo(lastPicked.name)}) · ${plural(picked.length, "line")} added` : "onPick — nothing yet"
        }
      >
        <PriceBookPicker id="pick-price-book" onPick={(item) => setPicked((lines) => [...lines, item.id])} />
      </Demo>
    </Section>
  );
}

function RecordDemos({ customerId }: { customerId: string | undefined }): ReactElement {
  const [leadId, setLeadId] = useState<string>();
  const [jobId, setJobId] = useState<string>();
  const [stage, setStage] = useState<LeadStageId>("new");
  const [priority, setPriority] = useState<Priority>("medium");
  const [source, setSource] = useState<LeadSource>("website");

  return (
    <Section parts="LeadPicker · JobPicker · StagePicker · PriorityPicker · LeadSourcePicker" title="Records">
      <Demo
        className="sm:col-span-2"
        htmlFor="pick-lead"
        label={customerId ? "Lead (of the customer above)" : "Lead"}
        output={echo(leadId)}
      >
        <LeadPicker customerId={customerId} id="pick-lead" onChange={setLeadId} value={leadId} />
      </Demo>
      <Demo className="sm:col-span-2" htmlFor="pick-job" label="Job" output={echo(jobId)}>
        <JobPicker id="pick-job" onChange={setJobId} value={jobId} />
      </Demo>
      <div className="grid gap-x-4 gap-y-5 sm:col-span-2 sm:grid-cols-3">
        <Demo htmlFor="pick-stage" label="Stage" output={echo(stage)}>
          <StagePicker id="pick-stage" onChange={setStage} value={stage} />
        </Demo>
        <Demo htmlFor="pick-priority" label="Priority" output={echo(priority)}>
          <PriorityPicker id="pick-priority" onChange={setPriority} value={priority} />
        </Demo>
        <Demo htmlFor="pick-source" label="Source" output={echo(source)}>
          <LeadSourcePicker id="pick-source" onChange={setSource} value={source} />
        </Demo>
      </div>
    </Section>
  );
}

/* ── phone ─────────────────────────────────────────────────────────────── */

/** A technician-app screen: the same pickers, with popups kept inside the phone. */
function FieldScreen(): ReactElement {
  const me = useFieldMember();
  const [jobId, setJobId] = useState<string>();
  const [customerId, setCustomerId] = useState<string>();
  const [moduleId, setModuleId] = useState<ModuleId>();
  const [category, setCategory] = useState<string>();
  const [helperId, setHelperId] = useState<string>();
  const [priority, setPriority] = useState<Priority>("medium");

  return (
    <div className="flex flex-col gap-5 px-5 pt-3 pb-8">
      <div className="flex flex-col gap-0.5">
        <p className="text-muted-foreground text-xs">On site</p>
        <h2 className="font-semibold text-lg tracking-tight">Log a lead</h2>
      </div>
      <Demo htmlFor="field-job" label="My job" output={echo(jobId)}>
        <JobPicker activeOnly id="field-job" memberId={me.id} onChange={setJobId} value={jobId} />
      </Demo>
      <Demo htmlFor="field-customer" label="Customer" output={echo(customerId)}>
        <CustomerPicker id="field-customer" onChange={setCustomerId} value={customerId} />
      </Demo>
      <Demo label="Trade" output={echo(moduleId)}>
        <ModulePicker
          onChange={(next) => {
            setModuleId(next);
            setCategory(undefined);
          }}
          value={moduleId}
        />
      </Demo>
      <Demo htmlFor="field-service" label="Service" output={echo(category)}>
        <ServiceCategoryPicker id="field-service" moduleId={moduleId} onChange={setCategory} value={category} />
      </Demo>
      <Demo htmlFor="field-helper" label="Hand off to" output={echo(helperId)}>
        <MemberPicker id="field-helper" onChange={setHelperId} roles={["sales", "owner"]} value={helperId} />
      </Demo>
      <Demo htmlFor="field-priority" label="Priority" output={echo(priority)}>
        <PriorityPicker id="field-priority" onChange={setPriority} value={priority} />
      </Demo>
    </div>
  );
}

/** The phone rail: it stays in view (sticky) beside the gallery on wide screens. */
function PhoneSection(): ReactElement {
  return (
    <section
      className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6"
      // Room for the heading above the device when it scales to the window height.
      style={{ "--phone-offset": "13rem" } as CSSProperties}
    >
      <div className="flex flex-col gap-3">
        <SectionTitle parts="usePhoneFramePortal()" title="Inside the technician app" />
        <p className="text-muted-foreground text-sm">
          Popups open inside the phone’s screen — no extra props. “My job” lists the field technician’s own active
          work.
        </p>
      </div>
      <PhoneFrame label="Technician app">
        <FieldScreen />
      </PhoneFrame>
    </section>
  );
}

/* ── page ──────────────────────────────────────────────────────────────── */

function Gallery(): ReactElement {
  const [customerId, setCustomerId] = useState<string>();
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <PeopleDemos customerId={customerId} onCustomerChange={setCustomerId} />
        <ServiceDemos />
        <RecordDemos customerId={customerId} />
      </div>
      <PhoneSection />
    </div>
  );
}

export default function PreviewPickers(): ReactElement {
  const company = useCurrentCompany();
  return (
    <div className="min-h-svh bg-background text-foreground">
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <PreviewHeader />
        <ScopeSummary />
        {/* Keyed by company: ids picked in one workspace mean nothing in another. */}
        <Gallery key={company.id} />
      </main>
    </div>
  );
}

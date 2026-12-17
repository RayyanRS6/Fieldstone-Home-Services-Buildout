import { FolderInputIcon } from "lucide-react";
import { type ReactElement, useId } from "react";
import { FormField } from "@/components/shared/form-field";
import { MoneyInput } from "@/components/shared/inputs";
import { SectionCard } from "@/components/shared/section-card";
import { STAGE_BY_ID } from "@/data/pipeline";
import { Switch } from "@/components/ui/switch";
import { ChoiceSelect } from "./choice-select";
import { useServiceEditor } from "./editor-context";
import { CommitInput, CommitTextarea } from "./fields";
import { LineExample } from "./parts";

/** Name, pitch and base price of the selected service, and the category its leads are filed under. */
export function ServiceCard(): ReactElement {
  const { service, catalog, editService } = useServiceEditor();
  const id = useId();
  const categories = catalog?.granted ?? [];
  const category = categories.find((candidate) => candidate.id === service.categoryId);
  const switchedOff = category !== undefined && !catalog?.categories.some((candidate) => candidate.id === category.id);
  const Icon = service.icon;

  return (
    <SectionCard
      action={
        <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
          <Icon className="size-4" />
        </span>
      }
      contentClassName="@container/service flex flex-col gap-4"
      description="What homeowners pick first, and where their request lands."
      title="Service"
    >
      <FormField label="Name">
        <CommitInput
          onCommit={(name) => editService((current) => ({ ...current, name }))}
          placeholder="e.g. Replace my water heater"
          value={service.name}
        />
      </FormField>
      <FormField label="Description">
        <CommitTextarea
          onCommit={(description) => editService((current) => ({ ...current, description }))}
          placeholder="What’s included, in a sentence or two"
          rows={2}
          value={service.description}
        />
      </FormField>

      <div className="grid min-w-0 grid-cols-1 gap-3 @[22rem]/service:grid-cols-2">
        <FormField label="Base price">
          <MoneyInput
            cents={false}
            onChange={(basePrice) => editService((current) => ({ ...current, basePrice: basePrice ?? 0 }))}
            value={service.basePrice}
          />
        </FormField>
        <FormField label="Base line label">
          <CommitInput
            onCommit={(baseLabel) => editService((current) => ({ ...current, baseLabel }))}
            placeholder="e.g. Standard installation"
            value={service.baseLabel}
          />
        </FormField>
      </div>
      <LineExample
        caption="First line of every estimate"
        line={{ label: service.baseLabel.trim() || "Base price", amount: Math.round(service.basePrice) }}
      />

      <div className="grid min-w-0 grid-cols-1 gap-3 @[22rem]/service:grid-cols-2">
        <FormField label="Duration">
          <CommitInput
            onCommit={(duration) => editService((current) => ({ ...current, duration }))}
            placeholder="e.g. 1–2 days"
            value={service.duration}
          />
        </FormField>
        <FormField htmlFor={`${id}category`} label="Filed under">
          <ChoiceSelect
            id={`${id}category`}
            items={categories.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
            onChange={(categoryId) => editService((current) => ({ ...current, categoryId }))}
            placeholder="Pick a service category"
            value={service.categoryId}
          />
        </FormField>
      </div>
      <div className="flex min-w-0 items-start gap-2.5 rounded-lg bg-muted/64 px-3 py-2 text-[13px] leading-5 dark:bg-muted/40">
        <FolderInputIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p className="min-w-0 text-pretty text-muted-foreground">
          {category ? (
            <>
              Each request becomes a lead in <span className="text-foreground">Pipeline › {STAGE_BY_ID.new.name}</span> and
              an estimate, both filed under <span className="text-foreground">{category.name}</span>.
              {switchedOff && " You’ve switched this category off in Settings, so customers don’t see this service right now."}
            </>
          ) : (
            "Pick the category this service sells — its leads and estimates are filed there."
          )}
        </p>
      </div>

      <label className="flex cursor-pointer items-start justify-between gap-4" htmlFor={`${id}popular`}>
        <span className="min-w-0">
          <span className="block font-medium text-sm">Popular</span>
          <span className="block text-pretty text-muted-foreground text-xs">
            Shown with a “Most popular” tag, so it stands out on the first screen.
          </span>
        </span>
        <Switch
          checked={service.popular ?? false}
          className="mt-0.5"
          id={`${id}popular`}
          onCheckedChange={(popular) => editService((current) => ({ ...current, popular }))}
        />
      </label>
    </SectionCard>
  );
}

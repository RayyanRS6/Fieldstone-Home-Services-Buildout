import { CalculatorIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { DateField } from "@/components/shared/date-fields";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { FormField, FormRow } from "@/components/shared/form-field";
import { TagInput } from "@/components/shared/inputs";
import { ModuleBadge } from "@/components/shared/module-badge";
import { MemberPicker, PriorityPicker } from "@/components/shared/pickers";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LEAD_SOURCE } from "@/data/labels";
import { dateTime, relativeTime } from "@/lib/format";
import { useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { Lead } from "@/types";
import { isOpenStage } from "../lib/selectors";

/** Every tag the company already uses, most common first, so one idea keeps one spelling. */
function useTagSuggestions(): string[] {
  const leads = useWorkspaceSlice("leads");
  return useMemo(() => {
    const counts = new Map<string, number>();
    for (const lead of leads) for (const tag of lead.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag);
  }, [leads]);
}

/** Next step for an open lead: what, and by when. The label saves when the field loses focus. */
function NextActionFields({ lead }: { lead: Lead }): ReactElement {
  const actions = useWorkspaceActions();
  const due = lead.nextAction ? new Date(lead.nextAction.dueAt) : undefined;

  const save = (label: string, dueAt: Date | undefined): void => {
    const text = label.trim();
    if (!text) {
      if (lead.nextAction) actions.updateLead(lead.id, { nextAction: undefined });
      return;
    }
    const when = (dueAt ?? new Date()).toISOString();
    if (text === lead.nextAction?.label && when === lead.nextAction.dueAt) return;
    actions.updateLead(lead.id, { nextAction: { label: text, dueAt: when } });
  };

  return (
    <FormRow className="@sm:grid-cols-[minmax(0,1fr)_11rem]">
      <FormField label="Next action">
        <Input
          // A draft until it loses focus; the sheet body remounts per lead, so it never leaks between leads. The key
          // remounts it when the action changes elsewhere (the stage stepper sets the new stage's action), so a stale
          // draft is never saved back over it on blur.
          defaultValue={lead.nextAction?.label ?? ""}
          key={lead.nextAction?.label ?? ""}
          onBlur={(event) => save(event.target.value, due)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          placeholder="e.g. Call back about financing"
        />
      </FormField>
      <FormField label="Due">
        <DateField
          onChange={(next) => {
            if (next) save(lead.nextAction?.label ?? "Follow up", next);
          }}
          value={due}
        />
      </FormField>
    </FormRow>
  );
}

export interface OverviewTabProps {
  lead: Lead;
  showModule: boolean;
}

/** What the lead is, who owns it, what happens next and the office's notes. */
export function OverviewTab({ lead, showModule }: OverviewTabProps): ReactElement {
  const actions = useWorkspaceActions();
  const suggestions = useTagSuggestions();

  return (
    <div className="flex flex-col gap-6">
      <DetailList>
        <DetailItem label="Service">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            {showModule && <ModuleBadge moduleId={lead.moduleId} size="sm" withIcon />}
            {lead.serviceCategory}
          </span>
        </DetailItem>
        <DetailItem label="Source">
          <span className="inline-flex items-center gap-1.5">
            {lead.source === "calculator" && <CalculatorIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />}
            {LEAD_SOURCE[lead.source]}
          </span>
        </DetailItem>
        <DetailItem label="Created">{dateTime(lead.createdAt)}</DetailItem>
        <DetailItem label="Last updated">{relativeTime(lead.updatedAt)}</DetailItem>
        {lead.stage === "lost" && lead.lostReason && <DetailItem label="Lost reason">{lead.lostReason}</DetailItem>}
      </DetailList>

      <FormRow>
        <FormField label="Owner">
          <MemberPicker
            onChange={(ownerId) => {
              if (ownerId && ownerId !== lead.ownerId) actions.updateLead(lead.id, { ownerId });
            }}
            roles={["owner", "admin", "sales", "dispatcher"]}
            value={lead.ownerId}
          />
        </FormField>
        <FormField label="Priority">
          <PriorityPicker
            onChange={(priority) => {
              if (priority !== lead.priority) actions.updateLead(lead.id, { priority });
            }}
            value={lead.priority}
          />
        </FormField>
      </FormRow>

      {isOpenStage(lead.stage) && <NextActionFields lead={lead} />}

      <FormField label="Tags" optional>
        <TagInput
          onChange={(tags) => actions.updateLead(lead.id, { tags }, { silent: true })}
          suggestions={suggestions}
          value={lead.tags}
        />
      </FormField>

      <FormField hint="Saved when you click away." label="Notes">
        <Textarea
          defaultValue={lead.notes}
          onBlur={(event) => {
            const notes = event.target.value;
            if (notes !== lead.notes) actions.updateLead(lead.id, { notes }, { silent: true });
          }}
          placeholder="What the customer asked for, access notes, anything the next person should know."
          rows={4}
        />
      </FormField>
    </div>
  );
}

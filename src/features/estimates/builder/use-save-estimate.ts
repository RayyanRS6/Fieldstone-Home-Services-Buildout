import { useCallback } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { notify } from "@/lib/notify";
import { useCatalog, useLookups, useWorkspaceActions } from "@/store";
import type { EstimateLineItem } from "@/types";
import { type EstimateDraft, validUntilIso } from "./draft";

export type SaveIntent = "draft" | "send";

function cleanLines(lines: EstimateLineItem[]): EstimateLineItem[] {
  return lines.map((line) => ({
    ...line,
    name: line.name.trim(),
    description: line.description?.trim() || undefined,
  }));
}

/**
 * Save the draft through the store, then open the saved estimate. Sending
 * saves first and then marks it sent — the store moves the linked lead to
 * "Estimate sent", syncs GoHighLevel and starts the follow-up workflow.
 * Call only with a valid draft.
 */
export function useSaveEstimate(editing: { id: string; number: string } | undefined): (
  draft: EstimateDraft,
  intent: SaveIntent,
) => void {
  const actions = useWorkspaceActions();
  const navigate = useNavigate();
  const lookups = useLookups();
  const catalog = useCatalog();

  return useCallback(
    (draft, intent) => {
      const customer = lookups.customer(draft.customerId);
      const entry = draft.moduleId ? catalog.byModule[draft.moduleId] : undefined;
      if (!customer || !entry) return;
      const template = entry.templates.find((candidate) => candidate.id === draft.templateId);
      const title = draft.title.trim() || template?.name || `${entry.module.name} estimate`;
      const lineItems = cleanLines(draft.lineItems);
      const fields = {
        title,
        customerId: customer.id,
        moduleId: entry.module.id,
        leadId: draft.leadId,
        templateId: draft.templateId,
        lineItems,
        discount: draft.discount,
        taxRate: draft.taxRate,
        scope: draft.scope.trim(),
        terms: draft.terms.trim(),
        validUntil: validUntilIso(draft.validUntil),
      };

      let saved: { id: string; number: string };
      if (editing) {
        // A saved draft can be re-linked: the store moves the lead's estimate link with it.
        actions.updateEstimate(editing.id, fields);
        saved = editing;
      } else {
        saved = actions.addEstimate({ ...fields, status: "draft" });
      }

      if (intent === "send") actions.setEstimateStatus(saved.id, "sent");
      else notify.success(editing ? `${saved.number} updated` : `${saved.number} saved as a draft`, `For ${customer.name}`);
      navigate(paths.app.estimate(saved.id));
    },
    [actions, catalog, editing, lookups, navigate],
  );
}

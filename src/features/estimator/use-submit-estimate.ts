/**
 * Turns a finished estimate and the customer's details into the same records
 * the seeded calculator leads have: a customer, a "new" lead and a sent
 * estimate, linked both ways. Quiet: the person acting is a homeowner, so no
 * "Synced to GoHighLevel" toast — the sync log, activity feed and the office's
 * "New estimate request" notification still record it all.
 */
import { useCallback } from "react";
import { calculatorLeadNotes, calculatorScope, resultToLineItems } from "@/lib/calculator";
import { useCatalogFor, useWorkspaceActionsFor } from "@/store";
import type { Address, CalcAnswers, CalcResult, CalcService, CalculatorConfig, Company } from "@/types";

export type ContactTime = "anytime" | "morning" | "afternoon" | "evening";

export interface ContactDetails {
  name: string;
  phone: string;
  email: string;
  address: Address;
  time: ContactTime;
  notes: string;
}

export interface SubmitInput {
  config: CalculatorConfig;
  service: CalcService;
  answers: CalcAnswers;
  result: CalcResult;
  contact: ContactDetails;
}

const TIME_NOTE: Record<ContactTime, string | undefined> = {
  anytime: undefined,
  morning: "Prefers a call in the morning.",
  afternoon: "Prefers a call in the afternoon.",
  evening: "Prefers a call in the evening.",
};

/** Records the submission and returns the new lead and estimate. */
export function useSubmitEstimate(
  company: Company,
): (input: SubmitInput) => { leadId: string; estimateId: string; reference: string } {
  const actions = useWorkspaceActionsFor(company.id, undefined, { quiet: true });
  const catalog = useCatalogFor(company.id);

  return useCallback(
    ({ config, service, answers, result, contact }) => {
      const customer = actions.addCustomer({
        name: contact.name.trim(),
        email: contact.email.trim(),
        phone: contact.phone,
        address: { ...contact.address, line1: contact.address.line1.trim(), city: contact.address.city.trim() },
        source: "calculator",
      });

      // Filed under the category the flow sells; a flow without one goes to the trade's first line in scope.
      const entry = catalog?.byModule[config.moduleId];
      const category =
        entry?.granted.find((c) => c.id === service.categoryId) ?? entry?.categories[0] ?? entry?.granted[0];

      const note = [TIME_NOTE[contact.time], contact.notes.trim()].filter(Boolean).join(" ");
      const lead = actions.addLead({
        customerId: customer.id,
        title: service.name,
        moduleId: config.moduleId,
        serviceCategory: category?.name ?? entry?.module.name ?? service.name,
        value: result.total,
        source: "calculator",
        stage: "new",
        notes: calculatorLeadNotes(service, answers, note),
      });

      // Created with the lead's id, so the estimate points at the lead and the lead at the estimate.
      const estimate = actions.addEstimate({
        title: service.name,
        customerId: customer.id,
        moduleId: config.moduleId,
        leadId: lead.id,
        lineItems: resultToLineItems(result),
        scope: calculatorScope(service, answers),
        origin: "calculator",
        status: "sent",
      });

      return { leadId: lead.id, estimateId: estimate.id, reference: estimate.number };
    },
    [actions, catalog],
  );
}

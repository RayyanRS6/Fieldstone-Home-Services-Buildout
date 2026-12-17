import { firstName } from "@/lib/format";
import type { Customer } from "@/types";

/** "Emailed to dana@…", or a text message when there is no email on file. */
export function deliveredTo(customer: Customer | undefined): string | undefined {
  if (!customer) return undefined;
  return customer.email ? `Emailed to ${customer.email}` : `Texted to ${customer.phone}`;
}

/** How copy refers to the customer: "Dana" for a homeowner, "Tarrytown Fitness" for a business. */
export function shortName(customer: Customer | undefined): string {
  if (!customer) return "the customer";
  return customer.type === "commercial" ? customer.name : firstName(customer.name);
}

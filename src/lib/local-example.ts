/**
 * Placeholder contact details that look local to a company — what a form
 * shows greyed out before anyone types. Austin examples on a Scottsdale or
 * Denver page read as copied from somewhere else.
 */
import { metroFor } from "@/data/gen/geo";
import type { Company } from "@/types";

export interface LocalExample {
  line1: string;
  city: string;
  zip: string;
  /** In the company's area code, in the 555-01xx block kept for fiction, and never the company's own number. */
  phone: string;
}

export type LocalTo = Pick<Company, "city" | "state" | "phone">;

/** A street and ZIP in the company's metro and a phone number in its area code. Pure. */
export function localExample(company: LocalTo): LocalExample {
  const metro = metroFor(company);
  const place = metro.places[0];
  const [low, high] = metro.numbers;
  // An even house number about a quarter of the way into the area's range.
  const number = Math.round((low + (high - low) * 0.27) / 2) * 2;
  const own = company.phone.replace(/\D/g, "").slice(-4);
  const line = own === "0187" ? "0164" : "0187";
  return {
    line1: `${number} ${metro.streets[0]}`,
    city: place?.city ?? company.city,
    zip: place?.zips[0] ?? "",
    phone: `(${metro.areaCodes[0]}) 555-${line}`,
  };
}

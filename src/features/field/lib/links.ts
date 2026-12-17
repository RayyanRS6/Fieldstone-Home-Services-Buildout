/**
 * Links that hand off to the phone: maps, the dialer and messages.
 *
 * @example
 * <a href={directionsHref(stop.address)} target="_blank" rel="noreferrer">Navigate</a>
 * <a href={telHref(customer.phone)}>Call</a>
 * <a href={smsHref(customer.phone, "On my way!")}>Message</a>
 */
import { fullAddress } from "@/lib/format";
import type { Address } from "@/types";

/** "(512) 555-0142" → "+15125550142": what tel: and sms: links dial. US numbers get their country code. */
export function dialable(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return digits;
}

/** Opens the dialer. */
export function telHref(phone: string): string {
  return `tel:${dialable(phone)}`;
}

/** Opens Messages, optionally with a drafted text (the `?&body=` form works on iOS and Android). */
export function smsHref(phone: string, body?: string): string {
  const to = `sms:${dialable(phone)}`;
  return body ? `${to}?&body=${encodeURIComponent(body)}` : to;
}

/** Turn-by-turn directions — Google Maps opens its app on phones that have it. Open in a new tab. */
export function directionsHref(address: Address): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullAddress(address))}`;
}

import { type LucideIcon, MessageSquareTextIcon, NavigationIcon, PhoneIcon } from "lucide-react";
import type { ReactElement } from "react";
import { directionsHref, smsHref, telHref } from "@/features/field/lib/links";
import { cn } from "@/lib/utils";
import type { Address } from "@/types";

const TILE =
  "flex h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-muted/72 font-medium text-[13px] text-foreground outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96] active:bg-accent dark:bg-muted/48 [&_svg]:size-5 [&_svg]:shrink-0";

function Tile({
  href,
  icon: Icon,
  label,
  external = false,
}: {
  href: string | undefined;
  icon: LucideIcon;
  label: string;
  external?: boolean;
}): ReactElement {
  if (!href) {
    return (
      <span aria-disabled="true" className={cn(TILE, "pointer-events-none opacity-48")}>
        <Icon aria-hidden="true" />
        {label}
      </span>
    );
  }
  return (
    <a className={TILE} href={href} {...(external ? { rel: "noreferrer", target: "_blank" } : {})}>
      <Icon aria-hidden="true" />
      {label}
    </a>
  );
}

export interface HandOffTilesProps {
  /** Where to drive to — Navigate is off without it. */
  address?: Address;
  /** The customer's phone — Call and Text are off without it. */
  phone?: string;
  /** A drafted text for the Text tile. */
  smsBody?: string;
  className?: string;
}

/**
 * Navigate · Call · Text — three thumb-sized tiles that hand off to the phone's
 * maps, dialer and messages.
 *
 * @example
 * <HandOffTiles address={job.address} phone={customer.phone} smsBody={`Hi ${firstName(customer.name)}…`} />
 */
export function HandOffTiles({ address, phone, smsBody, className }: HandOffTilesProps): ReactElement {
  return (
    <div className={cn("grid grid-cols-3 gap-2", className)}>
      <Tile external href={address?.line1 ? directionsHref(address) : undefined} icon={NavigationIcon} label="Navigate" />
      <Tile href={phone ? telHref(phone) : undefined} icon={PhoneIcon} label="Call" />
      <Tile href={phone ? smsHref(phone, smsBody) : undefined} icon={MessageSquareTextIcon} label="Text" />
    </div>
  );
}

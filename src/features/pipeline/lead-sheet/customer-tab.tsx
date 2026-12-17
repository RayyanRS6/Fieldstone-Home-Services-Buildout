import { ChevronRightIcon, MailIcon, MessageSquareIcon, PhoneIcon, type LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { MapPreview } from "@/components/shared/map-preview";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { smsHref, telHref } from "@/features/field/lib/links";
import { LEAD_SOURCE } from "@/data/labels";
import { money, plural, relativeTime, shortDate } from "@/lib/format";
import type { Customer } from "@/types";

function ContactAction({ label, href, icon: Icon }: { label: string; href: string; icon: LucideIcon }): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-label={label} render={<a href={href} />} size="icon-sm" variant="outline" />}>
        <Icon />
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

function ContactRow({ icon: Icon, label, value, children }: { icon: LucideIcon; label: string; value: string; children: ReactNode }): ReactElement {
  return (
    <li className="flex min-w-0 items-center gap-3 py-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-muted-foreground text-xs">{label}</span>
        <span className="truncate text-sm">{value}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">{children}</span>
    </li>
  );
}

/** Who the customer is and how to reach them: call, text or email in one tap, the address on a map. */
export function CustomerTab({ customer }: { customer: Customer | undefined }): ReactElement {
  if (!customer) {
    return <p className="text-muted-foreground text-sm">This lead's customer record is no longer available.</p>;
  }
  const { address } = customer;

  return (
    <div className="flex flex-col gap-6">
      <ul className="-my-2.5 flex flex-col divide-y">
        <ContactRow icon={PhoneIcon} label="Phone" value={customer.phone}>
          <ContactAction href={telHref(customer.phone)} icon={PhoneIcon} label={`Call ${customer.name}`} />
          <ContactAction href={smsHref(customer.phone)} icon={MessageSquareIcon} label={`Text ${customer.name}`} />
        </ContactRow>
        <ContactRow icon={MailIcon} label="Email" value={customer.email}>
          <ContactAction href={`mailto:${customer.email}`} icon={MailIcon} label={`Email ${customer.name}`} />
        </ContactRow>
      </ul>

      <div className="flex flex-col gap-3">
        <MapPreview
          className="aspect-auto h-36 rounded-xl"
          label={address.line1}
          sublabel={`${address.city}, ${address.state} ${address.zip}`}
        />
        {customer.property && <p className="text-pretty text-muted-foreground text-xs">{customer.property}</p>}
      </div>

      <DetailList>
        <DetailItem label="Customer since">{shortDate(customer.createdAt)}</DetailItem>
        <DetailItem label="Came from">{LEAD_SOURCE[customer.source]}</DetailItem>
        <DetailItem label="Last contact">{relativeTime(customer.lastContactAt)}</DetailItem>
        <DetailItem label="Lifetime value">
          <span className="nums">{money(customer.lifetimeValue)}</span>
          <span className="text-muted-foreground"> · {plural(customer.jobsCount, "job")}</span>
        </DetailItem>
      </DetailList>

      <Button className="self-start" render={<Link to={paths.app.customer(customer.id)} />} size="sm" variant="outline">
        Open customer profile
        <ChevronRightIcon aria-hidden="true" className="-me-1 opacity-60" />
      </Button>
    </div>
  );
}

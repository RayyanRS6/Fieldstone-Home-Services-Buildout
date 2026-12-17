import {
  MailIcon,
  MapPinIcon,
  MegaphoneIcon,
  NotebookTextIcon,
  PencilIcon,
  PhoneIcon,
  TagIcon,
} from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { DetailItem, DetailList } from "@/components/shared/detail-list";
import { MapPreview } from "@/components/shared/map-preview";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { LEAD_SOURCE } from "@/data/labels";
import { telHref } from "@/features/field/lib/links";
import { fullAddress } from "@/lib/format";
import type { Customer } from "@/types";
import { TagList } from "../customer-badges";
import { hasAddress } from "../customer-form";
import { CopyButton } from "./copy-button";

function Missing({ children }: { children: ReactNode }): ReactElement {
  return <span className="text-muted-foreground">{children}</span>;
}

/** A value with its copy button at the row's end. */
function Copyable({ children, value, label }: { children: ReactNode; value: string; label: string }): ReactElement {
  return (
    <span className="flex min-w-0 items-start justify-between gap-2">
      <span className="min-w-0">{children}</span>
      <CopyButton className="-my-1 shrink-0 text-muted-foreground hover:text-foreground" label={label} value={value} />
    </span>
  );
}

export interface ContactCardProps {
  customer: Customer;
  onEdit: () => void;
  className?: string;
}

/**
 * The left rail: how to reach the customer, where the work is, what the crew
 * should know about the property, where they came from and how they are tagged.
 * Lays itself out by its own width — one column in the rail, details beside the
 * map when it spans the page, no map on a phone.
 */
export function ContactCard({ customer, onEdit, className }: ContactCardProps): ReactElement {
  const { address } = customer;
  const located = hasAddress(address);
  const place = [address.city, [address.state, address.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <SectionCard
      action={
        <Button className="-me-2 text-muted-foreground hover:text-foreground" onClick={onEdit} size="sm" variant="ghost">
          <PencilIcon aria-hidden="true" />
          Edit
        </Button>
      }
      className={className}
      contentClassName="@container"
      title="Contact details"
    >
      <div className="grid min-w-0 gap-5 @xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] @xl:gap-8">
        <DetailList columns={2}>
          <DetailItem className="col-span-full" icon={PhoneIcon} label="Phone">
            {customer.phone ? (
              <Copyable label="Copy phone number" value={customer.phone}>
                <a
                  className="nums rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  href={telHref(customer.phone)}
                >
                  {customer.phone}
                </a>
              </Copyable>
            ) : (
              <Missing>No phone on file</Missing>
            )}
          </DetailItem>
          <DetailItem className="col-span-full" icon={MailIcon} label="Email">
            {customer.email ? (
              <Copyable label="Copy email" value={customer.email}>
                {customer.email}
              </Copyable>
            ) : (
              <Missing>No email on file</Missing>
            )}
          </DetailItem>
          <DetailItem className="col-span-full" icon={MapPinIcon} label="Service address">
            {located ? (
              <Copyable label="Copy address" value={fullAddress(address)}>
                <span className="block">
                  {address.line1}
                  {address.line2 ? `, ${address.line2}` : ""}
                </span>
                <span className="block text-muted-foreground">{place}</span>
              </Copyable>
            ) : (
              <Missing>No address on file</Missing>
            )}
          </DetailItem>
          <DetailItem className="col-span-full" icon={MegaphoneIcon} label="Source">
            {LEAD_SOURCE[customer.source]}
          </DetailItem>
          <DetailItem className="col-span-full" icon={NotebookTextIcon} label="Property notes">
            {customer.property ? (
              <span className="text-pretty">{customer.property}</span>
            ) : (
              <Missing>Nothing noted yet</Missing>
            )}
          </DetailItem>
          {/* The header already shows the tags on a phone, where this card keeps to the essentials. */}
          <DetailItem className="col-span-full max-sm:hidden" icon={TagIcon} label="Tags">
            {customer.tags.length > 0 ? <TagList tags={customer.tags} /> : <Missing>No tags</Missing>}
          </DetailItem>
        </DetailList>
        {located && (
          <MapPreview
            // A letterbox under the details; the usual 16:10 beside them.
            className="aspect-[2/1] max-sm:hidden @xl:aspect-[16/10] @xl:self-start"
            label={address.line1}
            sublabel={place}
          />
        )}
      </div>
    </SectionCard>
  );
}

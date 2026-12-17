import { HomeIcon, MailIcon, MapPinIcon, PhoneIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { PersonAvatar } from "@/components/shared/person";
import { HandOffTiles } from "@/features/field/jobs/hand-off-tiles";
import { firstName, fullAddress, shortDate } from "@/lib/format";
import { useCurrentCompany, useFieldMember } from "@/store";
import type { Customer } from "@/types";

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }): ReactElement {
  return (
    <li className="flex min-w-0 items-start gap-3 text-sm leading-5">
      <span className="mt-0.5 flex shrink-0 text-muted-foreground [&_svg]:size-4">{icon}</span>
      <span className="min-w-0 flex-1 text-pretty break-words">{children}</span>
    </li>
  );
}

/** Who the lead is for and how to reach them: Call / Text / Navigate, plus what we know about the property. */
export function LeadCustomerCard({ customer }: { customer: Customer }): ReactElement {
  const company = useCurrentCompany();
  const member = useFieldMember();
  const smsBody = `Hi ${firstName(customer.name)}, it's ${firstName(member.name)} from ${company.name}.`;

  return (
    <div className="flex animate-enter flex-col gap-4 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5">
      <div className="flex min-w-0 items-center gap-3">
        <PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate font-semibold text-base leading-6">{customer.name}</p>
          <p className="truncate text-muted-foreground text-sm leading-5">
            {customer.type === "commercial" ? "Business" : "Homeowner"} · customer since {shortDate(customer.createdAt)}
          </p>
        </div>
      </div>

      <ul className="flex flex-col gap-2.5">
        {customer.phone && (
          <Line icon={<PhoneIcon aria-hidden="true" />}>
            <span className="nums">{customer.phone}</span>
          </Line>
        )}
        {customer.email && <Line icon={<MailIcon aria-hidden="true" />}>{customer.email}</Line>}
        <Line icon={<MapPinIcon aria-hidden="true" />}>{fullAddress(customer.address)}</Line>
        {customer.property && (
          <Line icon={<HomeIcon aria-hidden="true" />}>
            <span className="text-muted-foreground">{customer.property}</span>
          </Line>
        )}
      </ul>

      <HandOffTiles address={customer.address} phone={customer.phone} smsBody={smsBody} />
    </div>
  );
}

import { CheckIcon, CopyIcon, type LucideIcon, MailIcon, MapPinIcon, PhoneIcon } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { Money } from "@/components/shared/money";
import { PersonAvatar } from "@/components/shared/person";
import { Badge } from "@/components/ui/badge";
import { fullAddress, humanize, plural, shortDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { Customer } from "@/types";
import { IconButton } from "./icon-button";

const MAX_TAGS = 4;

/** Who the customer is and how to reach them — the top of the context panel. */
export function CustomerCard({ customer }: { customer: Customer }): ReactElement {
  const tags = customer.tags.slice(0, MAX_TAGS);
  const hiddenTags = customer.tags.length - tags.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="lg" />
        <div className="flex min-w-0 flex-col">
          <p className="truncate font-semibold text-sm leading-5">{customer.name}</p>
          <p className="truncate text-muted-foreground text-xs leading-4">
            {humanize(customer.type)} · since {shortDate(customer.createdAt)}
          </p>
        </div>
      </div>
      {customer.lifetimeValue > 0 && (
        <p className="text-muted-foreground text-xs">
          <Money className="font-medium text-foreground" value={customer.lifetimeValue} /> lifetime
          <span aria-hidden="true"> · </span>
          <span className="nums">{plural(customer.jobsCount, "job")}</span>
        </p>
      )}
      {tags.length > 0 && (
        <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li key={tag}>
              <Badge variant="outline">{tag}</Badge>
            </li>
          ))}
          {hiddenTags > 0 && (
            <li>
              <Badge className="nums" variant="secondary">
                +{hiddenTags}
              </Badge>
            </li>
          )}
        </ul>
      )}
      <ul className="flex flex-col gap-1">
        <ContactRow copyLabel="phone number" icon={PhoneIcon} value={customer.phone} />
        <ContactRow copyLabel="email address" icon={MailIcon} value={customer.email} />
        <ContactRow icon={MapPinIcon} value={fullAddress(customer.address)} />
      </ul>
    </div>
  );
}

function ContactRow({
  icon: Icon,
  value,
  copyLabel,
}: {
  icon: LucideIcon;
  value: string;
  /** Adds a copy button: "phone number" → "Copy phone number". */
  copyLabel?: string;
}): ReactElement {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      notify.error("Couldn't copy", "Your browser blocked the clipboard. Select the text instead.");
    }
  };

  return (
    <li className="group/contact flex min-h-8 items-start gap-2.5 text-sm">
      <Icon aria-hidden="true" className="mt-1.5 size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 break-words py-1 leading-5">{value}</span>
      {copyLabel && (
        <IconButton
          className="shrink-0 text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 group-hover/contact:opacity-100 pointer-coarse:opacity-100 data-[copied]:opacity-100"
          data-copied={copied || undefined}
          icon={copied ? CheckIcon : CopyIcon}
          label={copied ? "Copied" : `Copy ${copyLabel}`}
          onClick={() => void copy()}
          size="icon-xs"
        />
      )}
    </li>
  );
}

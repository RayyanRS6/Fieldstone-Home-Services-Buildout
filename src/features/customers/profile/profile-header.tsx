import {
  ArrowLeftIcon,
  CalendarPlusIcon,
  ChevronDownIcon,
  FilePlusIcon,
  MessageSquareIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  TargetIcon,
} from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { GhlChip, SyncedHint } from "@/components/shared/ghl";
import { PersonAvatar } from "@/components/shared/person";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuLinkItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { telHref } from "@/features/field/lib/links";
import { fullDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Customer } from "@/types";
import { ContactSyncLine, TagList } from "../customer-badges";
import type { ContactSync } from "../selectors";

/** On phones the actions are a row of equal tiles, icon over label; from `sm` they are ordinary buttons. */
const TILE = "max-sm:h-auto max-sm:min-h-14 max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:py-2 max-sm:text-xs";

export interface ProfileHeaderProps {
  customer: Customer;
  sync: ContactSync;
  /** Last time this contact was known to be in step with GoHighLevel. */
  syncedAt: string | undefined;
  onEdit: () => void;
  onNewLead: () => void;
}

function ProfileActions({ customer, onEdit, onNewLead }: Omit<ProfileHeaderProps, "sync" | "syncedAt">): ReactElement {
  const canCall = customer.phone.replace(/\D/g, "") !== "";
  return (
    <div className="grid grid-cols-4 gap-2 sm:flex sm:shrink-0 sm:flex-wrap sm:items-center" data-slot="page-header-actions">
      {/* A tel: link when there is a number to dial; otherwise a disabled button. */}
      <Button
        className={TILE}
        disabled={!canCall}
        render={canCall ? <a href={telHref(customer.phone)} /> : undefined}
        variant="outline"
      >
        <PhoneIcon aria-hidden="true" />
        Call
      </Button>
      <Button className={TILE} render={<Link to={paths.app.inboxFor(customer.id)} />} variant="outline">
        <MessageSquareIcon aria-hidden="true" />
        Message
      </Button>
      <Button className={TILE} onClick={onEdit} variant="outline">
        <PencilIcon aria-hidden="true" />
        Edit
      </Button>
      <Menu>
        <MenuTrigger render={<Button className={TILE} />}>
          <PlusIcon aria-hidden="true" />
          New
          <ChevronDownIcon aria-hidden="true" className="-ms-0.5 opacity-72 max-sm:hidden" />
        </MenuTrigger>
        <MenuPopup align="end" className={cn("w-52", MENU_POPUP)}>
          <MenuItem onClick={onNewLead}>
            <TargetIcon />
            New lead
          </MenuItem>
          <MenuLinkItem render={<Link to={paths.app.appointmentNew({ customerId: customer.id })} />}>
            <CalendarPlusIcon />
            Schedule visit
          </MenuLinkItem>
          <MenuLinkItem render={<Link to={paths.app.estimateFor({ customerId: customer.id })} />}>
            <FilePlusIcon />
            Create estimate
          </MenuLinkItem>
        </MenuPopup>
      </Menu>
    </div>
  );
}

/**
 * Who this is and what you can do with them: the avatar, name, type, tags and
 * customer-since date, the GoHighLevel contact it mirrors, and the quick actions.
 */
export function ProfileHeader({ customer, sync, syncedAt, onEdit, onNewLead }: ProfileHeaderProps): ReactElement {
  return (
    <header className="flex min-w-0 flex-col gap-5" data-slot="page-header">
      <Link
        className="group relative -ms-0.5 -mb-1 inline-flex w-fit items-center gap-1 rounded-sm text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2"
        to={paths.app.customers}
      >
        <ArrowLeftIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-200 ease-(--ease-out-quint) group-hover:-translate-x-0.5"
        />
        Customers
      </Link>
      <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-start md:justify-between md:gap-6">
        <div className="flex min-w-0 items-start gap-4">
          <PersonAvatar
            className="shrink-0 max-sm:[--avatar-size:--spacing(12)]"
            hue={customer.hue}
            initials={customer.initials}
            name={customer.name}
            size="xl"
          />
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="min-w-0">
              <h1 className="text-pretty font-semibold text-xl tracking-tight sm:text-2xl">{customer.name}</h1>
              <p className="text-muted-foreground text-sm">
                {customer.type === "commercial" ? "Commercial" : "Residential"} · Customer since{" "}
                <span className="whitespace-nowrap">{fullDate(customer.createdAt)}</span>
              </p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              <TagList tags={customer.tags} />
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <GhlChip className="max-w-full">
                  Contact <span className="truncate font-mono">{customer.ghlContactId}</span>
                </GhlChip>
                {sync === "synced" ? <SyncedHint at={syncedAt} /> : <ContactSyncLine state={sync} />}
              </span>
            </div>
          </div>
        </div>
        <ProfileActions customer={customer} onEdit={onEdit} onNewLead={onNewLead} />
      </div>
    </header>
  );
}

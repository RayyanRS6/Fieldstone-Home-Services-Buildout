import { parseISO } from "date-fns";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AuditEvent } from "@/types";
import { AUDIT_KIND, type AuditKind } from "../platform/activity/audit-kinds";
import { companyTabHref, type LatestInvoice } from "./metrics";

/** The company's entries of an audit log (`usePlatformStore().auditEvents`), newest first. */
export function auditFor(events: readonly AuditEvent[], companyId: string): AuditEvent[] {
  return events.filter((event) => event.companyId === companyId);
}

/**
 * The newest invoice a company's billing entries in the audit log mention, so the Billing tab dates its invoices
 * as the Activity tab does ("Invoice paid INV-1096 · Sat, Nov 14"). It was issued at the first entry naming it:
 * an unpaid invoice is retried under the same number.
 */
export function latestInvoice(events: readonly AuditEvent[], companyId: string): LatestInvoice | undefined {
  const named = events.flatMap((event) => {
    if (event.companyId !== companyId || event.kind !== "billing") return [];
    const match = /INV-(\d+)/.exec(event.target);
    return match ? [{ number: Number(match[1]), at: parseISO(event.at) }] : [];
  });
  if (named.length === 0) return undefined;
  const newest = named.reduce((latest, entry) => (entry.at > latest.at ? entry : latest));
  const issuedAt = named
    .filter((entry) => entry.number === newest.number)
    .reduce((first, entry) => (entry.at < first.at ? entry : first)).at;
  return { number: newest.number, issuedAt };
}

/** The round kind icon used in audit rows. */
export function AuditKindIcon({ kind, className }: { kind: AuditKind; className?: string }): ReactElement {
  const Icon = AUDIT_KIND[kind].icon;
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-3.5",
        className,
      )}
    >
      <Icon aria-label={AUDIT_KIND[kind].label} role="img" />
    </span>
  );
}

/**
 * The platform audit log as a timeline: what happened, to whom, by whom.
 * Company entries link to that company's activity tab. Rows draw their hover
 * fill 8px past their edges, so give the list 8px of room (`px-2`) inside a scroller.
 */
export function AuditFeed({ events, className }: { events: readonly AuditEvent[]; className?: string }): ReactElement {
  return (
    <ol className={cn("flex min-w-0 flex-col", className)}>
      {events.map((event, index) => {
        const isLast = index === events.length - 1;
        const row = (
          <>
            <AuditKindIcon kind={event.kind} />
            <span className="flex min-w-0 flex-1 flex-col pt-0.5">
              <span className="truncate font-medium text-sm leading-5">{event.action}</span>
              <span className="text-pretty text-muted-foreground text-xs leading-4">
                {event.target}
                <span className="whitespace-nowrap"> · {event.actor}</span>
              </span>
            </span>
            <time className="nums shrink-0 whitespace-nowrap pt-0.5 text-muted-foreground text-xs leading-5" dateTime={event.at}>
              {relativeTime(event.at)}
            </time>
          </>
        );
        return (
          <li className={cn("relative", !isLast && "pb-3.5")} key={event.id}>
            {!isLast && (
              <span aria-hidden="true" className="absolute top-7 bottom-0 left-3.5 w-px -translate-x-1/2 bg-border" />
            )}
            {event.companyId ? (
              <Link
                className="relative flex min-w-0 items-start gap-3 outline-none before:absolute before:-inset-x-2 before:-inset-y-1 before:rounded-lg before:transition-colors before:duration-150 hover:before:bg-accent focus-visible:before:bg-accent focus-visible:before:ring-2 focus-visible:before:ring-ring *:relative"
                to={companyTabHref(event.companyId, "activity")}
              >
                {row}
              </Link>
            ) : (
              <div className="flex min-w-0 items-start gap-3">{row}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

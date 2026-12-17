import { ChevronRightIcon, CircleCheckIcon } from "lucide-react";
import { type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { ToneDot } from "@/components/shared/status-badge";
import { useNow } from "@/components/shell/sync-clock";
import { CardScroll } from "@/features/dashboard/card-parts";
import { plural } from "@/lib/format";
import { useCompanies } from "@/store";
import { type AttentionItem, attentionCompanyIds, attentionItems, companyTabHref } from "../metrics";

/** Accounts that need someone on our side: billing, connections, trials, onboarding. */
export function AttentionCard({ className }: { className?: string }): ReactElement {
  const companies = useCompanies();
  const now = useNow(60_000);
  const items = useMemo(() => attentionItems(companies, new Date(now)), [companies, now]);
  const accounts = attentionCompanyIds(items).size;

  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col"
      description={
        items.length > 0
          ? `${plural(items.length, "issue")} across ${plural(accounts, "account")}`
          : "Every account is paid up and syncing"
      }
      flush={items.length > 0}
      title="Needs attention"
    >
      {items.length > 0 ? (
        <CardScroll className="max-h-[24rem] flex-1">
          <ul className="flex flex-col py-1.5">
            {items.map((item) => (
              <AttentionRow item={item} key={item.id} />
            ))}
          </ul>
        </CardScroll>
      ) : (
        <EmptyState
          className="my-auto"
          compact
          description="No past-due invoices, expiring trials or GoHighLevel connection problems."
          icon={CircleCheckIcon}
          title="All clear"
        />
      )}
    </SectionCard>
  );
}

export function AttentionRow({ item }: { item: AttentionItem }): ReactElement {
  return (
    <li>
      <Link
        className="group flex min-h-14 items-center gap-3 px-4 py-2 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
        to={companyTabHref(item.company.id, item.tab)}
      >
        <CompanyAvatar company={item.company} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-medium text-sm leading-5">{item.company.name}</span>
          {/* The detail is the point of the row: it wraps to a second line instead of trailing off. */}
          <span className="line-clamp-2 text-pretty text-muted-foreground text-xs leading-4">
            <ToneDot className="me-1.5 size-1.5" tone={item.tone} />
            <span className="font-medium text-foreground/80">{item.badge}</span> · {item.detail}
          </span>
        </span>
        <ChevronRightIcon
          aria-hidden="true"
          className="-me-1 size-4 shrink-0 text-muted-foreground/64 transition-transform duration-150 ease-(--ease-out-quint) group-hover:translate-x-0.5"
        />
      </Link>
    </li>
  );
}

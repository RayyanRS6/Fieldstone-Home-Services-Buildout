import type { LucideIcon } from "lucide-react";
import { createContext, type ReactElement, type ReactNode, useContext } from "react";
import { cn } from "@/lib/utils";

type DetailLayout = "inline" | "stacked";

const DetailLayoutContext = createContext<DetailLayout>("inline");

export interface DetailListProps {
  children: ReactNode;
  className?: string;
  /**
   * 1 (default) = property rows, label left of the value — side panels and sheets; long values wrap.
   * 2 = a two-up grid with the label above the value — short facts on profile and summary cards.
   */
  columns?: 1 | 2;
}

/**
 * Label / value pairs with one consistent rhythm.
 *
 * @example
 * <DetailList>
 *   <DetailItem icon={PhoneIcon} label="Phone">{customer.phone}</DetailItem>
 *   <DetailItem icon={MapPinIcon} label="Address">{fullAddress(customer.address)}</DetailItem>
 * </DetailList>
 *
 * <DetailList columns={2}>
 *   <DetailItem label="Contract value"><Money value={job.revenue} /></DetailItem>
 *   <DetailItem label="Status"><JobStatusBadge status={job.status} /></DetailItem>
 * </DetailList>
 */
export function DetailList({ children, className, columns = 1 }: DetailListProps): ReactElement {
  const layout: DetailLayout = columns === 2 ? "stacked" : "inline";
  return (
    <DetailLayoutContext.Provider value={layout}>
      <dl
        className={cn(
          "grid min-w-0",
          layout === "stacked"
            ? // Two columns while each can stay ≥ 9rem, otherwise one — follows the container, not the viewport.
              "grid-cols-[repeat(auto-fill,minmax(max(9rem,calc(50%-0.75rem)),1fr))] gap-x-6 gap-y-4"
            : "grid-cols-1 gap-y-2.5",
          className,
        )}
        data-slot="detail-list"
      >
        {children}
      </dl>
    </DetailLayoutContext.Provider>
  );
}

export interface DetailItemProps {
  label: ReactNode;
  /** The value: text, a badge, `<Money />`, a `<PersonCell />`… */
  children: ReactNode;
  icon?: LucideIcon;
  className?: string;
}

/**
 * One label / value pair inside a `DetailList`.
 *
 * @example
 * <DetailItem icon={MailIcon} label="Email">{customer.email}</DetailItem>
 */
export function DetailItem({ label, children, icon: Icon, className }: DetailItemProps): ReactElement {
  const layout = useContext(DetailLayoutContext);
  return (
    <div
      className={cn(
        "min-w-0",
        layout === "inline" ? "grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] items-start gap-x-4" : "flex flex-col gap-1",
        className,
      )}
      data-slot="detail-item"
    >
      {/* leading-5 on both sides keeps a 12px label on the baseline grid of a 14px value. */}
      <dt className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs leading-5">
        {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0 opacity-80" />}
        <span className="truncate">{label}</span>
      </dt>
      <dd className="min-w-0 text-foreground text-sm leading-5 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

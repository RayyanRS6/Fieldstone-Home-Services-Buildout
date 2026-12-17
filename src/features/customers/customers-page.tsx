import { CableIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { linkParams, paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Page, PageHeader } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { number, plural } from "@/lib/format";
import { useCurrentCompany } from "@/store";
import type { GhlStatus } from "@/types";
import { CustomerList } from "./customer-list";
import { AddCustomerSheet } from "./customer-sheets";
import { CustomerStatStrip } from "./customer-stats";
import type { CustomerSummary } from "./selectors";
import { useCustomerSummaries } from "./use-customer-summaries";

/** "90 contacts in two-way sync with GoHighLevel · 14 with work under way" */
function describeList(summaries: CustomerSummary[], ghl: GhlStatus, suspended: boolean): string {
  if (summaries.length === 0) {
    return ghl === "pending"
      ? "Everyone you work for or quote, synced with GoHighLevel once it’s connected."
      : "Everyone you work for or quote, kept in two-way sync with GoHighLevel.";
  }
  const contacts = plural(summaries.length, "contact");
  const busy = summaries.filter((summary) => summary.activeJobs > 0).length;
  // A suspension pauses sync whatever the connection's health: say why it is paused, not that it broke.
  const sync =
    ghl === "pending"
      ? `${contacts} · they sync to GoHighLevel once it’s connected`
      : suspended
        ? `${contacts} · sync paused while the workspace is suspended`
        : ghl === "disconnected"
          ? `${contacts} · sync paused while GoHighLevel is disconnected`
          : `${contacts} in two-way sync with GoHighLevel`;
  return busy > 0 ? `${sync} · ${number(busy)} with work under way` : sync;
}

function NoCustomers({ ghl, onAdd }: { ghl: GhlStatus; onAdd: () => void }): ReactElement {
  return (
    <SectionCard>
      <EmptyState
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={onAdd} variant="outline">
              <UserPlusIcon aria-hidden="true" />
              Add a customer
            </Button>
            {ghl === "pending" && (
              <Button render={<Link to={paths.app.settingsTab("integrations")} />} variant="ghost">
                <CableIcon aria-hidden="true" />
                Connect GoHighLevel
              </Button>
            )}
          </div>
        }
        description={
          ghl === "pending"
            ? "Add the people and businesses you work for, or connect GoHighLevel and your existing contacts come across on their own."
            : "Add the people and businesses you work for. New leads from the price calculator and GoHighLevel land here too."
        }
        icon={UsersIcon}
        title="No customers yet"
      />
    </SectionCard>
  );
}

/** The deep-link value of `?new=` that opens the add sheet (`/app/customers?new=customer`). */
const NEW_CUSTOMER = "customer";

/** Opens the add sheet for `?new=customer` once, then clears the param so a refresh or Back does not reopen it. */
function useNewCustomerLink(open: (value: boolean) => void): void {
  const [params, setParams] = useSearchParams();
  const requested = params.get(linkParams.new) === NEW_CUSTOMER;
  useEffect(() => {
    if (!requested) return;
    open(true);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(linkParams.new);
        return next;
      },
      { replace: true },
    );
  }, [requested, open, setParams]);
}

export default function CustomersPage(): ReactElement {
  const navigate = useNavigate();
  const company = useCurrentCompany();
  const ghl = company.ghl.status;
  const suspended = company.status === "suspended";
  const { summaries, now } = useCustomerSummaries();
  const [adding, setAdding] = useState(false);
  useNewCustomerLink(setAdding);

  return (
    <>
      <Page>
        <PageHeader
          actions={
            <Button data-testid="customers-add" onClick={() => setAdding(true)}>
              <UserPlusIcon aria-hidden="true" />
              Add customer
            </Button>
          }
          description={describeList(summaries, ghl, suspended)}
          title="Customers"
        />
        <CustomerStatStrip now={now} summaries={summaries} />
        {summaries.length > 0 ? (
          <CustomerList now={now} summaries={summaries} />
        ) : (
          <NoCustomers ghl={ghl} onAdd={() => setAdding(true)} />
        )}
      </Page>
      <AddCustomerSheet
        onCreated={(customer) => navigate(paths.app.customer(customer.id))}
        onOpenChange={setAdding}
        open={adding}
      />
    </>
  );
}

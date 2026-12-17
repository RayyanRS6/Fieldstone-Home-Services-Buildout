import { type ReactElement, useMemo } from "react";
import { PersonAvatar } from "@/components/shared/person";
import { useWorkspaceSlice } from "@/store";
import type { Customer } from "@/types";
import { OptionText, PickerCombobox, PickerValue } from "./parts";
import { type PickerGroup, searchIndex } from "./search";

const customerLabel = (customer: Customer): string => customer.name;

const customerIndex = (customer: Customer): string =>
  searchIndex(customer.name, customer.phone, customer.email, customer.address.city);

function CustomerOption({ customer }: { customer: Customer }): ReactElement {
  return (
    <>
      <PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="md" />
      <OptionText primary={customer.name} secondary={`${customer.address.city} · ${customer.phone}`} />
    </>
  );
}

const renderOption = (customer: Customer): ReactElement => <CustomerOption customer={customer} />;

const renderValue = (customer: Customer): ReactElement => (
  <PickerValue
    leading={<PersonAvatar hue={customer.hue} initials={customer.initials} name={customer.name} size="xs" />}
  >
    {customer.name}
  </PickerValue>
);

export interface CustomerPickerProps {
  /** Customer id. */
  value: string | undefined;
  onChange: (customerId: string | undefined) => void;
  placeholder?: string;
  /** When set, a search that matches nobody offers 'Create "<query>"' and passes the typed name here. */
  onCreate?: (name: string) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Choose one of the current company's customers. Searches name, phone
 * (however it is typed), email and city.
 *
 * @example
 * const [customerId, setCustomerId] = useState<string>();
 * <Label htmlFor="customer">Customer</Label>
 * <CustomerPicker id="customer" value={customerId} onChange={setCustomerId} />
 *
 * // Offer to add someone new from the search text:
 * <CustomerPicker value={customerId} onChange={setCustomerId} onCreate={(name) => openNewCustomer(name)} />
 */
export function CustomerPicker({
  value,
  onChange,
  placeholder = "Select a customer",
  onCreate,
  disabled,
  className,
  id,
}: CustomerPickerProps): ReactElement {
  const customers = useWorkspaceSlice("customers");
  const groups = useMemo(
    (): PickerGroup<Customer>[] => [
      { label: "", items: customers.toSorted((a, b) => a.name.localeCompare(b.name)) },
    ],
    [customers],
  );

  return (
    <PickerCombobox
      className={className}
      createHint="Add as a new customer"
      disabled={disabled}
      emptyHint="Search by name, phone, email or city."
      getLabel={customerLabel}
      getSearchIndex={customerIndex}
      groups={groups}
      id={id}
      noun="customers"
      onChange={onChange}
      onCreate={onCreate}
      placeholder={placeholder}
      renderOption={renderOption}
      renderValue={renderValue}
      searchPlaceholder="Search customers…"
      value={value}
    />
  );
}

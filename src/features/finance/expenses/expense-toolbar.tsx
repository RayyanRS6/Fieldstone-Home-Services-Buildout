import type { ReactElement } from "react";
import { PersonAvatar } from "@/components/shared/person";
import { FilterSelect, SearchInput, Toolbar } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { EXPENSE_CATEGORY, EXPENSE_STATUS } from "@/data/labels";
import { EXPENSE_KIND, type ExpenseKind } from "@/features/finance/labels";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  type ExpenseFilters,
  isFiltered,
  NO_FILTERS,
} from "@/features/finance/model/expenses";

const CATEGORY_OPTIONS = EXPENSE_CATEGORIES.map((value) => ({ value, label: EXPENSE_CATEGORY[value].label }));
const STATUS_OPTIONS = EXPENSE_STATUSES.map((value) => ({ value, label: EXPENSE_STATUS[value].label }));
const KIND_OPTIONS: Array<{ value: ExpenseKind; label: string }> = [
  { value: "job", label: EXPENSE_KIND.job },
  { value: "overhead", label: EXPENSE_KIND.overhead },
];

export interface ExpenseToolbarProps {
  filters: ExpenseFilters;
  onChange: (filters: ExpenseFilters) => void;
  /** Everyone who logged an expense in the period. */
  members: ReadonlyArray<{ id: string; name: string }>;
}

/** Search plus one filter per question an office asks of its expenses. */
export function ExpenseToolbar({ filters, onChange, members }: ExpenseToolbarProps): ReactElement {
  const set = (patch: Partial<ExpenseFilters>): void => onChange({ ...filters, ...patch });
  return (
    <Toolbar>
      <SearchInput
        className="flex-[1_1_14rem] lg:w-64 lg:flex-none"
        onChange={(query) => set({ query })}
        placeholder="Search vendor or description"
        value={filters.query}
      />
      <FilterSelect
        allLabel="All"
        label="Category"
        onChange={(category) => set({ category })}
        options={CATEGORY_OPTIONS}
        value={filters.category}
      />
      <FilterSelect
        allLabel="Any"
        label="Status"
        onChange={(status) => set({ status })}
        options={STATUS_OPTIONS}
        value={filters.status}
      />
      <FilterSelect
        allLabel="All"
        label="Type"
        onChange={(kind) => set({ kind })}
        options={KIND_OPTIONS}
        value={filters.kind}
      />
      <FilterSelect
        allLabel="Anyone"
        label="Logged by"
        onChange={(memberId) => set({ memberId })}
        options={members.map((member) => ({
          value: member.id,
          label: member.name,
          icon: <PersonAvatar name={member.name} size="xs" />,
        }))}
        value={filters.memberId}
      />
      {isFiltered(filters) && (
        <Button className="text-muted-foreground" onClick={() => onChange(NO_FILTERS)} size="sm" variant="ghost">
          Clear filters
        </Button>
      )}
    </Toolbar>
  );
}

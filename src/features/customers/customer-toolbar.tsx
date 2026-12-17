import type { ReactElement } from "react";
import { FilterSelect, SearchInput, Toolbar } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { LEAD_SOURCE } from "@/data/labels";
import type { LeadSource } from "@/types";
import { type CustomerFacets, type CustomerFilters, hasFilters } from "./selectors";

const TYPE_OPTIONS = [
  { value: "residential", label: "Residential" },
  { value: "commercial", label: "Commercial" },
] as const;

export interface CustomerToolbarProps {
  filters: CustomerFilters;
  /** Only what the book actually uses — a filter with a single choice is left out. */
  facets: CustomerFacets;
  onChange: (patch: Partial<CustomerFilters>) => void;
  onClear: () => void;
}

/** Search plus the type, tag and source filters. */
export function CustomerToolbar({ filters, facets, onChange, onClear }: CustomerToolbarProps): ReactElement {
  // Keep a chosen tag selectable even after the last customer carrying it lost it.
  const tags =
    filters.tag !== "all" && !facets.tags.includes(filters.tag) ? [...facets.tags, filters.tag] : facets.tags;
  const filtering = hasFilters(filters);
  const showTypes = facets.types.length > 1;
  const showSources = facets.sources.length > 1;

  return (
    <Toolbar>
      <SearchInput
        className="sm:flex-[1_1_16rem] lg:w-80 lg:flex-none"
        onChange={(query) => onChange({ query })}
        placeholder="Search name, phone, email, address"
        value={filters.query}
      />
      {(showTypes || tags.length > 0 || showSources || filtering) && (
        // One sideways-scrolling row on a phone; from `sm` the filters join the toolbar's own wrapping row.
        <div className="no-scrollbar -mx-4 -my-1 flex min-w-0 gap-2 overflow-x-auto px-4 py-1 *:shrink-0 max-sm:mask-fade-x sm:contents">
          {showTypes && (
            <FilterSelect
              allLabel="All"
              label="Type"
              onChange={(type) => onChange({ type })}
              options={[...TYPE_OPTIONS]}
              value={filters.type}
            />
          )}
          {tags.length > 0 && (
            <FilterSelect
              allLabel="Any"
              label="Tag"
              onChange={(tag) => onChange({ tag })}
              options={tags.map((tag) => ({ value: tag, label: tag }))}
              value={filters.tag}
            />
          )}
          {showSources && (
            <FilterSelect<LeadSource>
              allLabel="Any"
              label="Source"
              onChange={(source) => onChange({ source })}
              options={facets.sources.map((source) => ({ value: source, label: LEAD_SOURCE[source] }))}
              value={filters.source}
            />
          )}
          {filtering && (
            <Button className="text-muted-foreground hover:text-foreground" onClick={onClear} variant="ghost">
              Clear
            </Button>
          )}
        </div>
      )}
    </Toolbar>
  );
}

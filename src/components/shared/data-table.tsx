import { ArrowDownIcon, ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, ChevronsUpDownIcon } from "lucide-react";
import {
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useMemo,
  useState,
} from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { useMediaQuery } from "@/hooks/use-media-query";
import { number } from "@/lib/format";
import { cn } from "@/lib/utils";

export type DataTableBreakpoint = "sm" | "md" | "lg" | "xl";
export type SortDirection = "asc" | "desc";

export interface DataTableSort {
  /** A column `id`. */
  id: string;
  direction: SortDirection;
}

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Makes the column sortable. Return a number for numeric order, a string for A–Z. */
  sortValue?: (row: T) => string | number;
  align?: "left" | "right" | "center";
  /** Applied to the header cell and every body cell — widths, `max-w-0 truncate`, … */
  className?: string;
  /** Hide the column below this breakpoint. */
  hideBelow?: DataTableBreakpoint;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /**
   * Makes rows interactive: hover, pointer, Enter / Space. Clicks on links,
   * buttons and other controls inside a row do not count; mark anything else
   * that should not open the row with `data-row-click="ignore"`.
   */
  onRowClick?: (row: T) => void;
  initialSort?: { id: string; direction?: SortDirection };
  /** Paginate client-side. The footer appears once there is more than one page. */
  pageSize?: number;
  /** Shown instead of the table when `rows` is empty. */
  empty?: ReactNode;
  /** Below `sm`, render each row as this card in a divided list instead of the table. */
  mobileCard?: (row: T) => ReactNode;
  /** 40px rows instead of 52px. Keep cells to one line (`<PersonCell size="xs" />`). */
  dense?: boolean;
  /** Root classes. With `stickyHeader`, set the height here (e.g. "max-h-96"). */
  className?: string;
  /** Pin the header while the body scrolls inside the table's own height. */
  stickyHeader?: boolean;
  /**
   * A totals row under the body, keyed by column `id`: each cell lines up with
   * (and is aligned and hidden like) its column; columns without an entry stay
   * empty. On phones with `mobileCard` it becomes a closing row of
   * "header value" pairs. Compute it from the same rows you pass in.
   */
  footer?: Partial<Record<string, ReactNode>>;
  /**
   * A full-width detail row under a row (an event's payload, a line's notes).
   * Return null for rows without one. On phones it renders under the row's card.
   */
  renderExpanded?: (row: T) => ReactNode;
  /** Extra classes for one row (a freshly added row's tint, a muted cancelled row). */
  rowClassName?: (row: T) => string | undefined;
}

const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

const HIDE_BELOW: Record<DataTableBreakpoint, string> = {
  sm: "max-sm:hidden",
  md: "max-md:hidden",
  lg: "max-lg:hidden",
  xl: "max-xl:hidden",
};

/* Edge gutters match SectionCard (16px, 20px from `sm`). A column becomes the
   visual edge whenever every column outside it is hidden, so the gutter is
   applied per breakpoint rather than with :first-child / :last-child. */
const EDGE_START: Record<DataTableBreakpoint | "always", string> = {
  always: "ps-4 sm:ps-5",
  sm: "max-sm:ps-4",
  md: "max-md:ps-4 sm:max-md:ps-5",
  lg: "max-lg:ps-4 sm:max-lg:ps-5",
  xl: "max-xl:ps-4 sm:max-xl:ps-5",
};
const EDGE_END: Record<DataTableBreakpoint | "always", string> = {
  always: "pe-4 sm:pe-5",
  sm: "max-sm:pe-4",
  md: "max-md:pe-4 sm:max-md:pe-5",
  lg: "max-lg:pe-4 sm:max-lg:pe-5",
  xl: "max-xl:pe-4 sm:max-xl:pe-5",
};
const BREAKPOINT_ORDER: DataTableBreakpoint[] = ["sm", "md", "lg", "xl"];

/** The widest viewport range in which all of `columns` are hidden; null when one of them never hides. */
function hiddenTogetherBelow<T>(columns: DataTableColumn<T>[]): DataTableBreakpoint | "always" | null {
  let result: DataTableBreakpoint | "always" = "always";
  for (const column of columns) {
    if (!column.hideBelow) return null;
    if (result === "always" || BREAKPOINT_ORDER.indexOf(column.hideBelow) < BREAKPOINT_ORDER.indexOf(result)) {
      result = column.hideBelow;
    }
  }
  return result;
}

/** Alignment, visibility, edge gutter and the column's own classes — shared by its header and body cells. */
function columnClassName<T>(columns: DataTableColumn<T>[], index: number): string {
  const column = columns[index];
  const start = hiddenTogetherBelow(columns.slice(0, index));
  const end = hiddenTogetherBelow(columns.slice(index + 1));
  return cn(
    ALIGN[column.align ?? "left"],
    column.hideBelow && HIDE_BELOW[column.hideBelow],
    start && EDGE_START[start],
    end && EDGE_END[end],
    column.className,
  );
}

function compareValues(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

const NESTED_CONTROL =
  "a, button, input, select, textarea, label, summary, [role='button'], [role='link'], [role='checkbox'], [role='switch'], [role='menuitem'], [role='combobox'], [data-row-click='ignore']";

/** True when a click should not open the row: it came from a control inside it, a portaled popup, or a text selection. */
function isForeignClick(event: MouseEvent<HTMLElement>): boolean {
  const { target, currentTarget } = event;
  // React bubbles events out of portals (menus, dialogs opened from the row) even though the DOM does not.
  if (!(target instanceof Element) || !currentTarget.contains(target)) return true;
  const control = target.closest(NESTED_CONTROL);
  if (control && control !== currentTarget && currentTarget.contains(control)) return true;
  return window.getSelection()?.isCollapsed === false;
}

interface RowActivation {
  tabIndex?: number;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}

function rowActivation<T>(row: T, onRowClick: ((row: T) => void) | undefined): RowActivation {
  if (!onRowClick) return {};
  return {
    tabIndex: 0,
    onClick: (event) => {
      if (!isForeignClick(event)) onRowClick(row);
    },
    onKeyDown: (event) => {
      // Keys pressed in a control inside the row belong to that control.
      if (event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onRowClick(row);
      }
    },
  };
}

/* coss TableRow tints every row on hover (and its tint is invisible on a dark
   card), so the same variant chain is restated here: off by default, a visible
   muted fill when the row is clickable. */
const ROW_STATIC =
  "not-in-data-[variant=card]:hover:bg-transparent dark:not-in-data-[variant=card]:hover:bg-transparent";
const ROW_CLICKABLE =
  "cursor-pointer transition-colors not-in-data-[variant=card]:hover:bg-muted/72 dark:not-in-data-[variant=card]:hover:bg-muted/72";

/* An inset outline rather than a ring: box-shadows are unreliable on table rows.
   (No `outline-none` alongside it — in Tailwind 4 that would also switch this outline off.) */
const ROW_FOCUS =
  "focus-visible:bg-muted/72 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

function SortGlyph({ direction }: { direction: SortDirection | undefined }): ReactElement {
  if (direction === "asc") return <ArrowUpIcon aria-hidden="true" className="size-3 shrink-0" />;
  if (direction === "desc") return <ArrowDownIcon aria-hidden="true" className="size-3 shrink-0" />;
  // Always takes its space, so a header never shifts when the hint appears.
  return (
    <ChevronsUpDownIcon
      aria-hidden="true"
      className="size-3 shrink-0 opacity-0 transition-opacity group-hover/sort:opacity-64 group-focus-visible/sort:opacity-64"
    />
  );
}

function PageButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button aria-label={label} disabled={disabled} onClick={onClick} size="icon-sm" variant="outline" />}
      >
        {children}
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

/**
 * The standard table: sortable headers, clickable rows, optional pagination,
 * an empty slot and a card layout for phones. Sits flush inside a
 * `<SectionCard flush>` — its edge gutters match the card header.
 *
 * @example
 * const columns: DataTableColumn<Job>[] = [
 *   { id: "job", header: "Job", cell: (j) => j.title, sortValue: (j) => j.title },
 *   { id: "status", header: "Status", cell: (j) => <JobStatusBadge status={j.status} />, hideBelow: "md" },
 *   { id: "value", header: "Value", align: "right", cell: (j) => <Money value={j.revenue} />, sortValue: (j) => j.revenue },
 * ];
 *
 * <SectionCard title="Open jobs" flush>
 *   <DataTable
 *     columns={columns}
 *     rows={jobs}
 *     getRowId={(j) => j.id}
 *     onRowClick={(j) => navigate(paths.app.job(j.id))}
 *     initialSort={{ id: "value", direction: "desc" }}
 *     pageSize={10}
 *     mobileCard={(j) => <JobRowCard job={j} />}
 *     empty={<EmptyState compact icon={HammerIcon} title="No open jobs" />}
 *   />
 * </SectionCard>
 */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  onRowClick,
  initialSort,
  pageSize,
  empty,
  mobileCard,
  dense = false,
  className,
  stickyHeader = false,
  footer,
  renderExpanded,
  rowClassName,
}: DataTableProps<T>): ReactElement {
  const [sort, setSort] = useState<DataTableSort | null>(
    initialSort ? { id: initialSort.id, direction: initialSort.direction ?? "asc" } : null,
  );
  const [page, setPage] = useState(0);
  const isPhone = useMediaQuery("max-sm");

  const sortedRows = useMemo(() => {
    const sortValue = sort ? columns.find((column) => column.id === sort.id)?.sortValue : undefined;
    if (!sort || !sortValue) return rows;
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => factor * compareValues(sortValue(a), sortValue(b)));
  }, [rows, columns, sort]);

  const total = sortedRows.length;
  const paginated = pageSize !== undefined && pageSize > 0 && total > pageSize;
  const pageCount = paginated ? Math.ceil(total / pageSize) : 1;
  // Clamp instead of resetting in an effect: filtering can shrink the list under the current page.
  const currentPage = Math.min(page, pageCount - 1);
  const start = paginated ? currentPage * pageSize : 0;
  const visibleRows = paginated ? sortedRows.slice(start, start + pageSize) : sortedRows;

  const toggleSort = (id: string): void => {
    // asc → desc → back to the order the rows came in.
    setSort((current) => {
      if (current?.id !== id) return { id, direction: "asc" };
      return current.direction === "asc" ? { id, direction: "desc" } : null;
    });
    setPage(0);
  };

  const rootClassName = cn("flex min-w-0 flex-col", className);

  if (total === 0) {
    return (
      <div className={rootClassName} data-slot="data-table">
        {empty ?? <EmptyState compact description="Try a different search or filter." title="Nothing to show" />}
      </div>
    );
  }

  const pagination = paginated && (
    <div
      className={cn("flex items-center justify-between gap-3 border-t px-4 sm:px-5", dense ? "py-2" : "py-2.5")}
      data-slot="data-table-pagination"
    >
      <span className="nums text-muted-foreground text-xs">
        {number(start + 1)}–{number(start + visibleRows.length)} of {number(total)}
      </span>
      <div className="flex items-center gap-1.5">
        <PageButton disabled={currentPage === 0} label="Previous page" onClick={() => setPage(currentPage - 1)}>
          <ChevronLeftIcon />
        </PageButton>
        <PageButton
          disabled={currentPage >= pageCount - 1}
          label="Next page"
          onClick={() => setPage(currentPage + 1)}
        >
          <ChevronRightIcon />
        </PageButton>
      </div>
    </div>
  );

  if (mobileCard && isPhone) {
    const totals = footer ? columns.filter((column) => footer[column.id] != null) : [];
    return (
      <div className={rootClassName} data-slot="data-table">
        <ul className="divide-y">
          {visibleRows.map((row) => {
            const id = getRowId(row);
            const expanded = renderExpanded?.(row);
            return (
              <li
                className={cn(
                  "min-w-0 px-4",
                  dense ? "py-2.5" : "py-3",
                  onRowClick && ["cursor-pointer transition-colors hover:bg-muted/72 active:bg-muted", ROW_FOCUS],
                  rowClassName?.(row),
                )}
                data-row-id={id}
                key={id}
                {...rowActivation(row, onRowClick)}
              >
                {mobileCard(row)}
                {expanded != null && <div className="mt-2.5 min-w-0">{expanded}</div>}
              </li>
            );
          })}
        </ul>
        {footer && totals.length > 0 && (
          // The first entry is the row's label ("Total · 48 expenses"); the figures after it carry their column's name.
          <div
            className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 border-t px-4 py-3 font-medium text-sm"
            data-slot="data-table-footer"
          >
            <span className="min-w-0">{footer[totals[0].id]}</span>
            {totals.length > 1 && (
              <span className="flex flex-wrap items-baseline justify-end gap-x-4 gap-y-1">
                {totals.slice(1).map((column) => (
                  <span className="flex items-baseline gap-1.5" key={column.id}>
                    <span className="font-normal text-muted-foreground text-xs">{column.header}</span>
                    {footer[column.id]}
                  </span>
                ))}
              </span>
            )}
          </div>
        )}
        {pagination}
      </div>
    );
  }

  const columnClasses = columns.map((_, index) => columnClassName(columns, index));
  const headClasses = columnClasses.map((columnClass) =>
    cn(
      "px-3 text-xs",
      dense ? "h-9" : "h-10",
      // Collapsed borders do not travel with a sticky cell, so the hairline is drawn as a shadow.
      stickyHeader && "sticky top-0 z-10 bg-card shadow-[inset_0_-1px_var(--border)]",
      columnClass,
    ),
  );
  const cellClasses = columnClasses.map((columnClass) =>
    cn(
      // leading-5 (coss uses leading-none) so truncated text keeps its descenders.
      "px-3 leading-5",
      dense ? "h-10 py-1.5 text-[13px]" : "h-13 py-2",
      columnClass,
    ),
  );

  return (
    <div className={rootClassName} data-slot="data-table">
      <Table
        // The container is the scroller: sideways always, vertically too when the header is pinned.
        render={<div className={cn(stickyHeader && "min-h-0 flex-1 overflow-y-auto")} />}
      >
        {/* A pinned header draws its own hairline (the cell shadow above), so the row border steps aside. */}
        <TableHeader className={stickyHeader ? "[&_tr]:border-b-0" : undefined}>
          <TableRow className={ROW_STATIC}>
            {columns.map((column, index) => {
              const direction = sort?.id === column.id ? sort.direction : undefined;
              return (
                <TableHead
                  aria-sort={
                    column.sortValue
                      ? direction === "asc"
                        ? "ascending"
                        : direction === "desc"
                          ? "descending"
                          : "none"
                      : undefined
                  }
                  className={headClasses[index]}
                  key={column.id}
                  scope="col"
                >
                  {column.sortValue ? (
                    <button
                      className={cn(
                        "group/sort -my-1 inline-flex h-7 items-center gap-1 rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                        // Glyph on the inside so a right-aligned label stays flush with its numbers.
                        column.align === "right" && "flex-row-reverse",
                        direction && "text-foreground",
                      )}
                      onClick={() => toggleSort(column.id)}
                      type="button"
                    >
                      {column.header}
                      <SortGlyph direction={direction} />
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visibleRows.map((row) => {
            const id = getRowId(row);
            const expanded = renderExpanded?.(row);
            const extra = rowClassName?.(row);
            const main = (
              <TableRow
                className={cn(
                  onRowClick ? cn(ROW_CLICKABLE, ROW_FOCUS) : ROW_STATIC,
                  // The detail row below draws the divider for both.
                  expanded != null && "border-b-0",
                  extra,
                )}
                data-row-id={id}
                key={id}
                {...rowActivation(row, onRowClick)}
              >
                {columns.map((column, index) => (
                  <TableCell className={cellClasses[index]} key={column.id}>
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            );
            if (expanded == null) return main;
            return (
              <Fragment key={id}>
                {main}
                <TableRow className={cn(ROW_STATIC, extra)} data-row-detail={id}>
                  {/* Spans every column, hidden ones included: the cell simply ends at the table's edge. */}
                  <TableCell className="whitespace-normal px-4 pt-0 pb-3 leading-5 sm:px-5" colSpan={columns.length}>
                    {expanded}
                  </TableCell>
                </TableRow>
              </Fragment>
            );
          })}
        </TableBody>
        {footer && (
          <TableFooter>
            <TableRow className={ROW_STATIC}>
              {columns.map((column, index) => (
                <TableCell className={cellClasses[index]} key={column.id}>
                  {footer[column.id]}
                </TableCell>
              ))}
            </TableRow>
          </TableFooter>
        )}
      </Table>
      {pagination}
    </div>
  );
}

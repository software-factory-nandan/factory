// A searchable, sortable, paged DataTable in a bordered frame with its pagination: as tall as its rows, but no taller
// than its page has room for (then the rows scroll). Columns have fixed widths and every row is one line (long text ends
// in an ellipsis, its full text as a tooltip), so paging never shifts the layout.
import { useState, type ReactNode } from 'react';
import {
  DataTable, DataTableSkeleton, Pagination, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow,
  Search,
} from '@carbon/react';
import { EmptyState } from './EmptyState.tsx';

/** A column. `width` is a CSS length; the one column without it takes the rest. */
export interface Column { key: string; header: string; width?: string }

interface Props<R extends { id: string }> {
  columns: Column[];
  /** Rows with a plain value per column, which search and sorting use. */
  rows: R[] | undefined;
  /** Rich content for a cell; without it the plain value shows. */
  cell?: (row: R, key: string) => ReactNode;
  /** Shown in the table's body when there are no rows at all: an EmptyState. */
  empty: ReactNode;
  /** The empty state's title when a search matches nothing, e.g. "No runs match". */
  noMatch: string;
  /** Filters beside the search. */
  toolbar?: ReactNode;
  /** What the search holds when the table opens. */
  search?: string;
}

const PAGE_SIZES = [10, 20, 50];

export function ListTable<R extends { id: string }>({ columns, rows: all, cell, empty, noMatch, toolbar, search = '' }: Props<R>) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [q, setQ] = useState(search);
  // The search matches any column's plain value, ignoring case.
  const needle = q.trim().toLowerCase();
  const rows = needle ? all?.filter((r) => columns.some((c) => String((r as Record<string, unknown>)[c.key] ?? '').toLowerCase().includes(needle))) : all;
  if (!rows) return <DataTableSkeleton columnCount={columns.length} rowCount={4} showHeader={false} showToolbar={false} />;
  const bar = (search: ReactNode) => (
    // A plain row, not Carbon's TableToolbar: that resizes everything in it to its own large size.
    <div className="toolbar list-table__toolbar">{search}{toolbar}</div>
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  return (
    // DataTable's row type wants string-indexed cells; ours are typed records.
    <DataTable rows={rows as unknown as Record<string, string>[] & { id: string }[]} headers={columns} isSortable size="lg">
      {({ rows: table, headers, getHeaderProps, getRowProps, getTableProps }) => {
        // DataTable takes new rows into its state a render late: for that render it still lists the old ones, so only
        // the rows we were given show (a filter switch otherwise rendered rows that were gone, and threw).
        const view = table.filter((r) => byId.has(r.id));
        // A search or filter that leaves fewer pages lands on the last one.
        const current = Math.min(page, Math.max(1, Math.ceil(view.length / pageSize)));
        const shown = view.slice((current - 1) * pageSize, current * pageSize);
        return (
          <TableContainer className="list-table">
            {bar(<Search size="md" labelText="Filter table" placeholder="Filter table" className="toolbar__search" closeButtonLabelText="Clear search"
              value={q} onChange={(e) => setQ(e.target.value)} />)}
            <Table {...getTableProps()}>
              <colgroup>{columns.map((c) => <col key={c.key} style={c.width ? { inlineSize: c.width } : undefined} />)}</colgroup>
              <TableHead>
                <TableRow>
                  {headers.map((h) => { const { key, ...props } = getHeaderProps({ header: h }); return <TableHeader key={key} {...props}>{h.header}</TableHeader>; })}
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((row) => {
                  const { key, ...props } = getRowProps({ row });
                  return (
                    <TableRow key={key} {...props}>
                      {row.cells.map((c) => (
                        <TableCell key={c.id}>
                          <div className="one-line" title={typeof c.value === 'string' ? c.value : undefined}>
                            {cell?.(byId.get(row.id)!, c.info.header) ?? c.value}
                          </div>
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
                {/* A short last page keeps the table's height: empty rows fill it out. */}
                {view.length > pageSize && Array.from({ length: pageSize - shown.length }, (_, i) => (
                  <TableRow key={`filler-${i}`} className="list-table__filler" aria-hidden="true">
                    <TableCell colSpan={columns.length}><div className="one-line">&nbsp;</div></TableCell>
                  </TableRow>
                ))}
                {/* Nothing to show fills the body, a page of rows tall (ten at most), so the toolbar, header and
                    pagination stay put. */}
                {view.length === 0 && (
                  <TableRow className="list-table__empty">
                    <TableCell colSpan={columns.length} style={{ blockSize: `calc(${Math.min(pageSize, 10)} * 3rem)` }}>
                      <div className="empty-wrap empty-wrap--fill">
                        {all?.length && needle ? (
                          <EmptyState kind="not-found" title={noMatch} subtitle="Clear the search to see them all, or try another word."
                            action={{ text: 'Clear search', onClick: () => setQ('') }} />
                        ) : empty}
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Pagination size="lg" page={current} pageSize={pageSize} pageSizes={PAGE_SIZES} totalItems={view.length}
              backwardText="Previous page" forwardText="Next page" onChange={({ page: p, pageSize: size }) => { setPage(p); setPageSize(size); }} />
          </TableContainer>
        );
      }}
    </DataTable>
  );
}

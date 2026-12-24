import type { ReactNode } from 'react';
import { CARD_CLASS } from './surface';

/** A data table's cell, and its column head's: the head small and `muted`, as the Ledger's. */
export const DATA_CELL_CLASS = 'px-3 py-2 text-left align-top';
export const DATA_HEAD_CLASS = `${DATA_CELL_CLASS} font-medium`;
/** A column shown from `sm` up only: a phone keeps the columns that tell rows apart. */
export const DATA_WIDE_CLASS = 'hidden sm:table-cell';
/** A row's second line, shown on a phone only, carrying what the hidden columns hold. */
export const DATA_PHONE_LINE_CLASS = 'text-xs text-muted sm:hidden';

interface DataTableProps {
  /** The table's accessible name. */
  label: string;
  /** The column heads (`<th>`s, with DATA_HEAD_CLASS). */
  head: ReactNode;
  children: ReactNode;
}

/**
 * A table of records in a card (the Account page's Imports, Manual transactions and Balance
 * snapshots): column heads in `muted` over a hairline, rows divided by `rule`, as the Ledger lays
 * out its own. On a phone, columns marked DATA_WIDE_CLASS fold into a row's second line.
 */
export function DataTable({ label, head, children }: DataTableProps) {
  return (
    <div className={`${CARD_CLASS} relative overflow-x-auto`}>
      <table aria-label={label} className="w-full text-sm">
        <thead className="border-b border-rule text-xs text-muted">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-rule">{children}</tbody>
      </table>
    </div>
  );
}

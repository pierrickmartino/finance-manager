import { Children, type ReactNode } from 'react';
import { CARD_CLASS, GROUP_LABEL_CLASS } from './surface';

const CELL_BASE = 'px-3 py-2 align-middle';
/** A cell of words. */
export const DATA_CELL_CLASS = `${CELL_BASE} text-left`;
/** A record's date: first, quiet and on one line. */
export const DATA_DATE_CLASS = `${CELL_BASE} text-left whitespace-nowrap text-muted tabular-nums`;
/** An amount or a count, right-aligned so a column compares at a glance. */
export const DATA_NUMBER_CLASS = `${CELL_BASE} text-right whitespace-nowrap tabular-nums`;
/** What a row is named by: it takes the width the others leave, its text cut rather than wrapped. */
export const DATA_NAME_CLASS = `${CELL_BASE} w-full max-w-0 text-left`;
/** A column head, over words and over numbers. */
export const DATA_HEAD_CLASS = `${CELL_BASE} text-left ${GROUP_LABEL_CLASS}`;
export const DATA_NUMBER_HEAD_CLASS = `${CELL_BASE} text-right ${GROUP_LABEL_CLASS}`;
/** A column shown from `sm` up only: a phone keeps the columns that tell rows apart. */
export const DATA_WIDE_CLASS = 'hidden sm:table-cell';
/** A row's second line, shown on a phone only, carrying what the hidden columns hold. */
export const DATA_PHONE_LINE_CLASS = 'text-xs text-muted sm:hidden';
/** A row that opens its record wherever it is pressed: its link wears `DATA_ROW_LINK_CLASS`. */
export const DATA_LINK_ROW_CLASS = 'group relative hover:bg-sunken';
export const DATA_ROW_LINK_CLASS = 'after:absolute after:inset-0';

/** A link among others in a row, 24px tall at least on a touch screen: 44px would reach the next one. */
export const DATA_LINK_CLASS = 'pointer-coarse:inline-block pointer-coarse:py-1';

interface DataTableProps {
  /** The table's accessible name. */
  label: string;
  /** The column heads (`<th>`s, with DATA_HEAD_CLASS or DATA_NUMBER_HEAD_CLASS). */
  head: ReactNode;
  /** Said in the table's place when it has no row. */
  empty: string;
  /** Without a card of its own, for a table already inside one. */
  isPlain?: boolean;
  /** The total row's cells, under the last record; none when left out. */
  foot?: ReactNode;
  /** The rows: a `<tr>` a record. */
  children: ReactNode;
}

/**
 * Every table of records (docs/design-system.md, Tables): in a card, column heads in `muted` over
 * a hairline, rows divided by `rule`. On a phone, columns marked DATA_WIDE_CLASS fold into a row's
 * second line, so the table never scrolls sideways.
 */
export function DataTable({ label, head, empty, isPlain = false, foot, children }: DataTableProps) {
  if (Children.toArray(children).length === 0) {
    return <p className="text-sm text-muted">{empty}</p>;
  }
  return (
    <div className={`relative overflow-x-auto ${isPlain ? '' : CARD_CLASS}`}>
      <table aria-label={label} className="w-full text-sm">
        <thead className="border-b border-rule">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-rule">{children}</tbody>
        {foot && (
          <tfoot className="border-t border-rule font-medium">
            <tr>{foot}</tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

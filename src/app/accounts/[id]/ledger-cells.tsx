import type { ReactNode } from 'react';
import { accountHref } from '@/lib/accounts/links';

/**
 * The Ledger table's cells. From `sm` up it has five columns (Date, Transaction, Money in, Money
 * out, Balance); on a phone two (the Transaction, its amount), so it never scrolls sideways. A
 * cell shown on one layout only is `WIDE` or `PHONE`; a cell without either shows on both, as the
 * row's first or last column.
 */
export const CELL = 'px-3 py-2 align-top';
export const AMOUNT_CELL = `${CELL} text-right whitespace-nowrap tabular-nums`;
export const WIDE = 'hidden sm:table-cell';
export const PHONE = 'sm:hidden';
/** Rows carry their own solid fill, so the dense list stays crisp. */
export const ROW_CLASS = 'bg-surface';
/**
 * From `sm` up the column heads and the open month stay in view while the page scrolls. The card
 * clips instead of scrolling there (`overflow-clip`), or it would hold them to itself.
 */
export const STICKY_HEAD_CLASS = 'sm:sticky sm:top-0 sm:z-20 sm:bg-surface';
/** Under the heads (a `text-xs` line in `py-2`: 2rem), a pixel up so no row shows between them. */
export const STICKY_MONTH_CLASS = 'sm:sticky sm:top-[calc(2rem-1px)] sm:z-10';
/** Where a linked row comes to rest: clear of the sticky heads and month. */
export const ROW_ANCHOR_CLASS = 'scroll-mt-20';

interface SpanningCellProps {
  /** The columns it spans on the wide table, and on the phone's. */
  wide: number;
  phone: number;
  /** A row or row group heading (`th`) with this scope; a plain cell (`td`) without one. */
  scope?: 'row' | 'rowgroup';
  className?: string;
  children: ReactNode;
}

/**
 * A cell spanning a different number of columns on each layout: two cells, one shown at a time
 * (the hidden one is out of the accessibility tree too).
 */
export function SpanningCell({ wide, phone, scope, className = '', children }: SpanningCellProps) {
  const Tag = scope ? 'th' : 'td';
  return (
    <>
      <Tag colSpan={wide} scope={scope} className={`${WIDE} ${className}`}>
        {children}
      </Tag>
      <Tag colSpan={phone} scope={scope} className={`${PHONE} ${className}`}>
        {children}
      </Tag>
    </>
  );
}

/** An amount's tone: `positive` for money in above zero, `muted` for a zero. */
export function amountTone(minor: number, positive = ''): string {
  if (minor === 0) return 'text-muted';
  return minor > 0 ? positive : '';
}

/** A section of the Manage tab: its Import form, or its Balance snapshots. */
export function manageSectionHref(
  accountId: string,
  section: 'import-file' | 'balance-snapshots',
): string {
  return `${accountHref(accountId, { tab: 'manage' })}#${section}`;
}

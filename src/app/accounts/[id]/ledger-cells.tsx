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

/** Where the Manage tab fills the Ledger: its Import form, or its Manual transactions. */
export function manageSectionHref(
  accountId: string,
  section: 'import-file' | 'manual-transactions',
): string {
  return `${accountHref(accountId, { tab: 'manage' })}#${section}`;
}

import { daysBetween } from '@/lib/dates';
import { directionOf, type Direction } from '@/lib/reporting/recent-transactions';
import type { TransactionListItem } from '@/server/services/transactions';
import { categoryText, transactionName } from '../../../../transactions/transaction-display';

/** A Transaction as Recent transactions lists it. */
export interface RecentTransactionRow {
  id: string;
  name: string;
  category: string;
  bookingDate: string;
  /** Calendar days since the booking date, from the Swiss date: 0 is today. */
  daysAgo: number;
  amountMinor: number;
  currency: string;
  /** Which way its money moved, from its Transfer marker and sign (`directionOf`). */
  direction: Direction;
}

/**
 * A Transaction as a row of Recent transactions, on Analytics and the Dashboard Story alike. How
 * long ago it was booked counts from `today` (the Swiss date, worked out on the server), so the
 * page reads the same on the server and in the browser.
 */
export function recentTransactionRow(
  transaction: TransactionListItem,
  today: string,
): RecentTransactionRow {
  return {
    id: transaction.id,
    name: transactionName(transaction),
    category: categoryText(transaction),
    bookingDate: transaction.bookingDate,
    daysAgo: daysBetween(transaction.bookingDate, today),
    amountMinor: transaction.amountMinor,
    currency: transaction.currency,
    direction: directionOf(transaction),
  };
}

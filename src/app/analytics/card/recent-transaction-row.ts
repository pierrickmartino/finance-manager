import { daysBetween } from '@/lib/dates';
import { directionOf, type Direction } from '@/lib/reporting/recent-transactions';
import { logoUrl } from '@/lib/website';
import type { RecentTransaction } from '@/server/services/analytics';
import {
  categoryText,
  classificationKind,
  transactionName,
  type ClassificationKind,
} from '@/app/transactions/transaction-display';

/** A Transaction as Recent transactions lists it. */
export interface RecentTransactionRow {
  id: string;
  name: string;
  /** Its Payee's logo, from the Payee's website; null with none (its monogram shows). */
  logoUrl: string | null;
  category: string;
  /** What its Category's words are: a Transfer and Unclassified stand out, as in the list. */
  kind: ClassificationKind;
  bookingDate: string;
  /** Calendar days since the booking date, from the Swiss date: 0 is today. */
  daysAgo: number;
  amountMinor: number;
  currency: string;
  /** Which way its money moved, from its Transfer marker and sign (`directionOf`). */
  direction: Direction;
}

/**
 * A Transaction as a row of Recent transactions, on Analytics. How
 * long ago it was booked counts from `today` (the Swiss date, worked out on the server), so the
 * page reads the same on the server and in the browser.
 */
export function recentTransactionRow(
  transaction: RecentTransaction,
  today: string,
): RecentTransactionRow {
  return {
    id: transaction.id,
    name: transactionName(transaction),
    logoUrl: logoUrl(transaction.payeeWebsite),
    category: categoryText(transaction),
    kind: classificationKind(transaction),
    bookingDate: transaction.bookingDate,
    daysAgo: daysBetween(transaction.bookingDate, today),
    amountMinor: transaction.amountMinor,
    currency: transaction.currency,
    direction: directionOf(transaction),
  };
}

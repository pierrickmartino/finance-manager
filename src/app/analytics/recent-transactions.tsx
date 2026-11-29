import { direction } from '@/lib/reporting/recent-activity';
import type { RecentTransactions } from '@/server/services/analytics';
import { daysBetween } from '@/server/services/fx/dates';
import {
  RecentActivityCard,
  type RecentActivity,
} from '../dashboards/(dashboard)/[id]/overview/overview-row';
import { categoryText, transactionName } from '../transactions/transaction-display';

export { RECENT_TRANSACTIONS } from '@/lib/reporting/recent-activity';

interface RecentTransactionsSectionProps {
  recent: Promise<RecentTransactions>;
  /** Today's Swiss date, which "how long ago" counts from. */
  today: string;
}

/**
 * Analytics' Recent transactions, once they arrive, drawn as the same card as the Dashboard
 * Story's: a row per Transaction, newest first, each opening its Transaction.
 */
export async function RecentTransactionsSection({ recent, today }: RecentTransactionsSectionProps) {
  const activity: RecentActivity[] = (await recent).map((transaction) => ({
    id: transaction.id,
    name: transactionName(transaction),
    category: categoryText(transaction),
    bookingDate: transaction.bookingDate,
    daysAgo: daysBetween(transaction.bookingDate, today),
    amountMinor: transaction.amountMinor,
    currency: transaction.currency,
    direction: direction(transaction),
  }));
  return <RecentActivityCard recent={activity} />;
}

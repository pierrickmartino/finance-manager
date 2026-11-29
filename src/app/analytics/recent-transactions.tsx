import type { RecentTransactions } from '@/server/services/analytics';
import { RecentTransactionsCard } from './card/overview-row';
import { recentTransactionRow } from './card/recent-transaction-row';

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
  const rows = (await recent).map((transaction) => recentTransactionRow(transaction, today));
  return <RecentTransactionsCard recent={rows} />;
}

import type { ServiceContext } from '../context';
import { listTransactions, type TransactionListItem } from '../transactions';

/**
 * Analytics' Recent transactions: the latest Transactions, newest first, as the Recent transactions
 * Recent transactions lists them. They don't depend on the Period.
 */

/** How many Transactions Recent transactions lists (the card's count). */
export const RECENT_TRANSACTION_COUNT = 6;

export type RecentTransactions = TransactionListItem[];

export async function recentTransactions(ctx: ServiceContext): Promise<RecentTransactions> {
  const page = await listTransactions(ctx, { pageSize: RECENT_TRANSACTION_COUNT });
  return page.transactions;
}

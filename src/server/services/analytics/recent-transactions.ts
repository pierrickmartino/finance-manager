import type { ServiceContext } from '../context';
import { listTransactions, type TransactionListItem } from '../transactions';

/**
 * Analytics' Recent transactions: the latest Transactions, newest first, each with its Payee's
 * website, where its logo comes from. They don't depend on the Period.
 */

/** How many Transactions Recent transactions lists (the card's count). */
export const RECENT_TRANSACTION_COUNT = 10;

/** A Transaction as Recent transactions lists it: with its Payee's website, null when none. */
export type RecentTransaction = TransactionListItem & { payeeWebsite: string | null };

export type RecentTransactions = RecentTransaction[];

/** The websites of these Payees, by id: one query for the whole card. */
async function payeeWebsites(
  ctx: ServiceContext,
  payeeIds: readonly string[],
): Promise<Map<string, string | null>> {
  if (payeeIds.length === 0) return new Map();
  const result = await ctx.db.query<{ id: string; website: string | null }>(
    'SELECT id, website FROM payee WHERE id = ANY($1::uuid[])',
    [payeeIds],
  );
  return new Map(result.rows.map((row) => [row.id, row.website]));
}

export async function recentTransactions(ctx: ServiceContext): Promise<RecentTransactions> {
  const page = await listTransactions(ctx, { pageSize: RECENT_TRANSACTION_COUNT });
  const ids = [...new Set(page.transactions.flatMap((t) => (t.payee ? [t.payee.id] : [])))];
  const websites = await payeeWebsites(ctx, ids);
  return page.transactions.map((transaction) => ({
    ...transaction,
    payeeWebsite: transaction.payee ? (websites.get(transaction.payee.id) ?? null) : null,
  }));
}

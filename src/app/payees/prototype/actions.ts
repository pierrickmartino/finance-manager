'use server';

/* PROTOTYPE, throwaway: reads only. */
import { getServiceContext } from '@/server/app-context';
import { listTransactions, type TransactionListItem } from '@/server/services/transactions';

export async function readRecent(payeeId: string): Promise<TransactionListItem[]> {
  const ctx = await getServiceContext();
  return (await listTransactions(ctx, { payeeId, pageSize: 6 })).transactions;
}

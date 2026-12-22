import { searchValues, transactionsHref } from '@/lib/transactions/links';

/** The Transactions list filtered to a Payee, and to some days if given (inclusive). */
export function payeeTransactionsHref(
  payeeId: string,
  days?: { from: string; to: string },
): string {
  const dates = days ? { from: days.from, to: days.to } : {};
  return transactionsHref(searchValues({ ...dates, payeeId }));
}

import { searchValues, transactionsHref } from '@/lib/transactions/links';

/** The Transactions list filtered to a Category, and to some days if given (inclusive). */
export function categoryTransactionsHref(
  categoryId: string,
  days?: { from: string; to: string },
): string {
  const dates = days ? { from: days.from, to: days.to } : {};
  return transactionsHref(searchValues({ ...dates, categoryId }));
}

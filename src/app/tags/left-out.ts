import { searchValues, transactionsHref } from '@/lib/transactions/links';
import type { TagLeftOut } from '@/server/services/tags';

/**
 * The Transactions list showing exactly the ones a Tag total leaves out over `dates` for want of an
 * FX rate. Transfers are excluded, as a tagged Transfer side is left out for being one, whatever
 * its FX rate.
 */
export function unconvertedTagHref(tagId: string, { from, to }: TagLeftOut['dates']): string {
  return transactionsHref(
    searchValues({ from, to, tagId, transfer: 'exclude', fxRate: 'missing' }),
  );
}

/** "3 tagged Transfer sides are not counted." */
export function transferSidesLeftOut(count: number): string {
  return count === 1
    ? '1 tagged Transfer side is not counted.'
    : `${count} tagged Transfer sides are not counted.`;
}

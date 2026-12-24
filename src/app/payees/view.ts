import type { Payee } from '@/server/services/payees';
import { payeesHref, type PayeesLocation } from './location';

/** What the page shows for a Payee with nothing in the Period. */
export const NO_PAYEE_TOTAL = '—';

/**
 * What a tile's count of Transactions means, for its description: the Payee total's
 * Transactions in the Period (a split one counted once).
 */
export function payeeCountText(transactionCount: number): string {
  return `${transactionCount} Transaction${transactionCount === 1 ? '' : 's'} in the Period`;
}

/** Lower case, accents removed, so "Café" matches "cafe". */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** The Payees whose name contains the query (ignoring case and accents); all for a blank one. */
export function filterPayees<Item extends Pick<Payee, 'name'>>(
  payees: readonly Item[],
  query: string,
): readonly Item[] {
  const needle = fold(query.trim());
  return needle ? payees.filter((payee) => fold(payee.name).includes(needle)) : payees;
}

/** The Payees page with this Payee open, keeping the map's filter and Period. */
export function payeeHref(payeeId: string, location: PayeesLocation): string {
  return payeesHref({ ...location, payeeId });
}

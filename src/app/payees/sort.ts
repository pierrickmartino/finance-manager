import type { Payee, PayeeTotal } from '@/server/services/payees';

/** The Payees list's order: A-Z under initial headings (the default), or largest spend in the Period. */
export type PayeeSort = 'name' | 'spend';

/** The order a `?sort=` value names: "spend", else A-Z. */
export function parsePayeeSort(value: unknown): PayeeSort {
  return value === 'spend' ? 'spend' : 'name';
}

/**
 * The Payees by money out over the Period, largest first: the most negative Payee total at the
 * top, then the Payees with a zero or positive total, then those with nothing in the Period. Payees
 * that spent the same keep their A-Z order. `payees` must come A-Z.
 */
export function orderBySpend(
  payees: readonly Payee[],
  totals: ReadonlyMap<string, Pick<PayeeTotal, 'totalMinor'>>,
): Payee[] {
  // Spenders by their (negative) total, then every other active Payee at 0, then the empty at 1.
  const rankOf = (payee: Payee): number => {
    const totalMinor = totals.get(payee.id)?.totalMinor ?? null;
    if (totalMinor === null) return 1;
    return Math.min(totalMinor, 0);
  };
  // A stable sort: equal ranks keep the A-Z order.
  return [...payees].sort((a, b) => rankOf(a) - rankOf(b));
}

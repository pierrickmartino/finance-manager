import type { Payee, PayeeTotal } from '@/server/services/payees';

/** The Payees list's order: A-Z under initial headings (the default), or largest 12-month spend. */
export type PayeeSort = 'name' | 'spend';

/** The order a `?sort=` value names: "spend", else A-Z. */
export function parsePayeeSort(value: unknown): PayeeSort {
  return value === 'spend' ? 'spend' : 'name';
}

/**
 * The Payees by money out, largest first: the most negative Payee total at the top, then the
 * Payees with a zero or positive total and those with none (inactive), keeping their A-Z order.
 * Payees that spent the same keep their A-Z order too. `payees` must come A-Z.
 */
export function orderBySpend(
  payees: readonly Payee[],
  totals: ReadonlyMap<string, Pick<PayeeTotal, 'totalMinor'>>,
): Payee[] {
  const spendOf = (payee: Payee): number => {
    const totalMinor = totals.get(payee.id)?.totalMinor ?? null;
    return totalMinor !== null && totalMinor < 0 ? totalMinor : 0;
  };
  // A stable sort: equal spend (zero for every non-spender) keeps the A-Z order.
  return [...payees].sort((a, b) => spendOf(a) - spendOf(b));
}

export interface PayeesLocation {
  /** The Payee the detail pane opens. */
  payeeId?: string;
  /** The list's filter (`?q=`). */
  query?: string;
  sort?: PayeeSort;
}

/** The Payees page with this Payee, filter and order; the defaults stay out of the URL. */
export function payeesHref({ payeeId, query, sort }: PayeesLocation): string {
  const params = new URLSearchParams();
  if (payeeId) params.set('payee', payeeId);
  if (query) params.set('q', query);
  if (sort === 'spend') params.set('sort', sort);
  const search = params.toString();
  return search ? `/payees?${search}` : '/payees';
}

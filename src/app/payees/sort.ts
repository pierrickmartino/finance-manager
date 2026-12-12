import type { Payee, PayeeTotal } from '@/server/services/payees';
import { DEFAULT_PERIOD, isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';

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

export interface PayeesLocation {
  /** The Payee the detail pane opens. */
  payeeId?: string;
  /** The list's filter (`?q=`). */
  query?: string;
  sort?: PayeeSort;
  /** The page's own Period (`?period=`), apart from Analytics'; Last 12 months when absent. */
  period?: PeriodPreset;
}

/** The Period the Payees page opens on: Last 12 months, as Analytics. */
export const DEFAULT_PAYEES_PERIOD: PeriodPreset = DEFAULT_PERIOD.preset;

/** The Payees page with this Payee, filter, order and Period; the defaults stay out of the URL. */
export function payeesHref({ payeeId, query, sort, period }: PayeesLocation): string {
  const params = new URLSearchParams();
  if (payeeId) params.set('payee', payeeId);
  if (query) params.set('q', query);
  if (sort === 'spend') params.set('sort', sort);
  if (period && period !== DEFAULT_PAYEES_PERIOD) params.set('period', period);
  const search = params.toString();
  return search ? `/payees?${search}` : '/payees';
}

/** Where the Payees page stands, every part read: the Payee if any, the filter, order and Period. */
export interface PayeesPageLocation extends PayeesLocation {
  query: string;
  sort: PayeeSort;
  period: PeriodPreset;
}

/** The Payees page's search parameters, as Next gives them. */
export type PayeesParams = Readonly<Record<string, string | string[] | undefined>>;

/**
 * The location the Payees page's URL names: a missing, unknown or repeated part reads as its
 * default (no Payee, no filter, A-Z, Last 12 months).
 */
export function payeesLocationOf(params: PayeesParams): PayeesPageLocation {
  const { payee, q, sort, period } = params;
  return {
    payeeId: typeof payee === 'string' ? payee : undefined,
    query: typeof q === 'string' ? q : '',
    sort: parsePayeeSort(sort),
    period: isPeriodPreset(period) ? period : DEFAULT_PAYEES_PERIOD,
  };
}

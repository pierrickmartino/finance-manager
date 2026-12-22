import { DEFAULT_PERIOD, isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import { parseListOrder, type ListOrder } from '@/lib/spend-order';

/**
 * Where the Payees page stands, as its URL names it: the Payee the detail pane opens, the list's
 * filter and order, and the page's own Period.
 */

export interface PayeesLocation {
  /** The Payee the detail pane opens. */
  payeeId?: string;
  /** The list's filter (`?q=`). */
  query?: string;
  sort?: ListOrder;
  /** The page's own Period (`?period=`), apart from Analytics'; Last 12 months when absent. */
  period?: PeriodPreset;
}

/** The Period the Payees page opens on: Last 12 months, as Analytics. */
export const DEFAULT_PAYEES_PERIOD: PeriodPreset = DEFAULT_PERIOD.preset;

/** The URL parameters of this Payee, filter, order and Period; the defaults are left out. */
export function payeesSearchParams({
  payeeId,
  query,
  sort,
  period,
}: PayeesLocation): URLSearchParams {
  const params = new URLSearchParams();
  if (payeeId) params.set('payee', payeeId);
  if (query) params.set('q', query);
  if (sort === 'spend') params.set('sort', sort);
  if (period && period !== DEFAULT_PAYEES_PERIOD) params.set('period', period);
  return params;
}

/** The Payees page with this Payee, filter, order and Period; the defaults stay out of the URL. */
export function payeesHref(location: PayeesLocation): string {
  const search = payeesSearchParams(location).toString();
  return search ? `/payees?${search}` : '/payees';
}

/** Where the Payees page stands, every part read: the Payee if any, the filter, order and Period. */
export interface PayeesPageLocation extends PayeesLocation {
  query: string;
  sort: ListOrder;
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
    sort: parseListOrder(sort),
    period: isPeriodPreset(period) ? period : DEFAULT_PAYEES_PERIOD,
  };
}

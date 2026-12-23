import { DEFAULT_PERIOD, type PeriodPreset } from '@/lib/analytics/period';
import {
  listLocationOf,
  listSearchParams,
  singleParam,
  type ListLocation,
  type ListPageLocation,
  type PageParams,
} from '@/lib/list-location';
import { withQuery } from '@/lib/transactions/links';

/**
 * Where the Payees page stands, as its URL names it: the Payee open, the map's filter, and the
 * page's own Period (Last 12 months when absent). The map has no order to keep: size is its order.
 */
export interface PayeesLocation extends Omit<ListLocation, 'sort'> {
  /** The Payee open; the map when absent. */
  payeeId?: string;
}

/** Where the Payees page stands, every part read: the Payee if any, the filter and Period. */
export interface PayeesPageLocation extends Omit<ListPageLocation, 'sort'> {
  payeeId?: string;
}

/** A URL parameter of the Payees page's location. */
export type PayeesLocationField = 'payee' | 'q' | 'period';

/** The Period the Payees page opens on: Last 12 months, as Analytics. */
export const DEFAULT_PAYEES_PERIOD: PeriodPreset = DEFAULT_PERIOD.preset;

/** The URL parameters of this Payee, filter and Period; the defaults are left out. */
export function payeesSearchParams({ payeeId, ...list }: PayeesLocation): URLSearchParams {
  return listSearchParams(['payee', payeeId], list, {
    sort: 'name',
    period: DEFAULT_PAYEES_PERIOD,
  });
}

/** The Payees page with this Payee, filter and Period; the defaults stay out of the URL. */
export function payeesHref(location: PayeesLocation): string {
  return withQuery('/payees', payeesSearchParams(location));
}

/**
 * The location the Payees page's URL names: a missing, unknown or repeated part reads as its
 * default (no Payee, no filter, Last 12 months).
 */
export function payeesLocationOf(params: PageParams): PayeesPageLocation {
  const { query, period } = listLocationOf(params, DEFAULT_PAYEES_PERIOD);
  return { payeeId: singleParam(params.payee), query, period };
}

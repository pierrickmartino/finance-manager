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
 * Where the Payees page stands, as its URL names it: the Payee the detail pane opens, the list's
 * filter and order, and the page's own Period (Last 12 months when absent).
 */
export interface PayeesLocation extends ListLocation {
  /** The Payee the detail pane opens. */
  payeeId?: string;
}

/** Where the Payees page stands, every part read: the Payee if any, the filter, order and Period. */
export interface PayeesPageLocation extends ListPageLocation {
  payeeId?: string;
}

/** A URL parameter of the Payees page's location. */
export type PayeesLocationField = 'payee' | 'q' | 'sort' | 'period';

/** The Period the Payees page opens on: Last 12 months, as Analytics. */
export const DEFAULT_PAYEES_PERIOD: PeriodPreset = DEFAULT_PERIOD.preset;

/** The URL parameters of this Payee, filter, order and Period; the defaults are left out. */
export function payeesSearchParams({ payeeId, ...list }: PayeesLocation): URLSearchParams {
  return listSearchParams(['payee', payeeId], list, {
    sort: 'name',
    period: DEFAULT_PAYEES_PERIOD,
  });
}

/** The Payees page with this Payee, filter, order and Period; the defaults stay out of the URL. */
export function payeesHref(location: PayeesLocation): string {
  return withQuery('/payees', payeesSearchParams(location));
}

/**
 * The location the Payees page's URL names: a missing, unknown or repeated part reads as its
 * default (no Payee, no filter, A-Z, Last 12 months).
 */
export function payeesLocationOf(params: PageParams): PayeesPageLocation {
  return { payeeId: singleParam(params.payee), ...listLocationOf(params, DEFAULT_PAYEES_PERIOD) };
}

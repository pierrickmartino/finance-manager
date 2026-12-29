import type { CardId } from '@/lib/analytics/cards';
import {
  analyticsHref,
  type AnalyticsPage,
  type Period,
  unpinnedPage,
} from '@/lib/analytics/period';
import { accountsHref } from '@/lib/accounts/links';
import { drillUrl, type DrillTarget } from '@/lib/reporting/drill-link';
import { analyticsDrillOrigin } from '@/lib/reporting/drill-origin';
import type { CellRef } from '@/server/services/reporting/cell-ref';
import type { ReportQuery } from '@/server/services/reporting/query';

/**
 * A query's Drill-downs, opened from Analytics: leading back to the page it was opened on, with
 * its Period and every Card's pin.
 */
export function analyticsDrill(page: AnalyticsPage, query: ReportQuery): DrillTarget {
  return { query, origin: analyticsDrillOrigin(page) };
}

/** The Accounts on a date, opened from Analytics and linking back to it, as a Drill-down does. */
export function analyticsAccountsHref(page: AnalyticsPage, date: string): string {
  return accountsHref({ date, origin: analyticsDrillOrigin(page) });
}

/** One figure's Drill-down on Analytics, linking back to the page it was opened on. */
export function analyticsDrillUrl(page: AnalyticsPage, query: ReportQuery, cell: CellRef): string {
  return drillUrl(analyticsDrill(page, query), cell);
}

/** A Card's title on Analytics: what names its tile, and where a link to the Card lands. */
export const cardTitleId = (id: CardId): string => `card-analytics-${id}`;

/** One of Analytics' Cards, opened from another page over the same Period. */
export const analyticsCardHref = (period: Period, id: CardId): string =>
  `${analyticsHref(unpinnedPage(period))}#${cardTitleId(id)}`;

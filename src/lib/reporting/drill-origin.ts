import {
  analyticsHref,
  cardPeriodsFromParams,
  categoriesPerIntervalHref,
  intervalFromParams,
  PINNABLE_SECTIONS,
  periodFromParams,
  periodToParams,
  type AnalyticsPage,
  unpinnedPage,
  type IntervalGrain,
  type Period,
  type PresetPeriod,
} from '@/lib/analytics/period';
import { FINANCIAL_HEALTH, financialHealthHref } from '@/lib/financial-health/links';
import {
  TAGS_FIELDS,
  tagsHref,
  tagsLocationOf,
  tagsSearchParams,
  type TagsPageLocation,
} from '@/lib/tags/location';
import type { UrlParams } from './report-params';

/**
 * Where a Drill-down was opened from, so it can link back there: the Recurring payments page
 * (a Recurring payment's charges), Analytics over a Period with its Cards' pins, Categories
 * per interval or Financial health over its Period, or the Tags page as it stood. It travels in the URL as a type (`origin=recurringPayment`) or a
 * Period and its pins, their parameters prefixed `origin`
 * (`origin=analytics&originPeriod=year-to-date`; `originSpendingByCategory=rolling-24-months` for a
 * pin; `origin=categoriesPerInterval&originPeriod=year-to-date`;
 * `origin=tags&originTag=<id>&originPeriod=year-to-date`), never as a path, so a forged
 * or former value (a Dashboard's, a Widget's) can only ever fall back to Analytics over the
 * default Period.
 */
export type DrillOrigin =
  | { kind: 'recurringPayment' }
  /** Analytics: its page's Period and its Card Periods (GLOSSARY). */
  | { kind: 'analytics'; page: AnalyticsPage }
  /** Categories per interval (GLOSSARY): its page's Period, and any Interval chosen. */
  | { kind: 'categoriesPerInterval'; period: PresetPeriod; interval?: IntervalGrain }
  /** Financial health (GLOSSARY): its page's Period. */
  | { kind: 'financialHealth'; period: Period }
  /** The Tags page: every part of its location (its Tag, its list, its Period). */
  | { kind: 'tags'; location: TagsPageLocation };

/** A Recurring payment's charges, opened from the Recurring payments page. */
export const RECURRING_PAYMENT: DrillOrigin = { kind: 'recurringPayment' };

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

/**
 * A page parameter's name in an origin: `period` travels as `originPeriod`, and a pin's
 * `spending-by-category` as `originSpendingByCategory`.
 */
const originName = (name: string) =>
  `origin${name.replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase())}`;

/** The parameters of `names` an origin carries, each by its own name, read from their `origin` twins. */
function originParams(names: readonly string[], params: UrlParams): UrlParams {
  return Object.fromEntries(names.map((name) => [name, params[originName(name)]]));
}

/**
 * Analytics as an origin: its page's Period and every Card's pin. Financial health instead, over
 * the same Period, when that is where its figures are read (`readOn`).
 */
export function analyticsDrillOrigin(page: AnalyticsPage): DrillOrigin {
  return page.readOn === 'financialHealth'
    ? { kind: 'financialHealth', period: page.period }
    : { kind: 'analytics', page };
}

/** Categories per interval as an origin: its page's Period, and any Interval chosen. */
export function categoriesPerIntervalDrillOrigin(
  period: PresetPeriod,
  interval?: IntervalGrain,
): DrillOrigin {
  return interval
    ? { kind: 'categoriesPerInterval', period, interval }
    : { kind: 'categoriesPerInterval', period };
}

/** The Tags page as an origin, as it stands: the way back returns to the same place on it. */
export function tagsDrillOrigin(location: TagsPageLocation): DrillOrigin {
  return { kind: 'tags', location };
}

/**
 * The `origin` parameter of an origin, and for Analytics its Period and pins, for Categories per
 * interval and Financial health their Period, for the Tags page what its own URL carries.
 */
export function originToParams(origin: DrillOrigin): URLSearchParams {
  const params = new URLSearchParams({ origin: origin.kind });
  if (origin.kind === 'analytics') {
    for (const [name, value] of periodToParams(origin.page)) {
      params.set(originName(name), value);
    }
  }
  if (origin.kind === 'financialHealth') {
    for (const [name, value] of periodToParams(unpinnedPage(origin.period))) {
      params.set(originName(name), value);
    }
  }
  if (origin.kind === 'categoriesPerInterval') {
    params.set(originName('period'), origin.period.preset);
    if (origin.interval) params.set(originName('interval'), origin.interval);
  }
  if (origin.kind === 'tags') {
    for (const [name, value] of tagsSearchParams(origin.location)) {
      params.set(originName(name), value);
    }
  }
  return params;
}

/** The pages whose figures open pages other than a Drill-down, as an origin names them. */
const OPENING_PAGES: readonly string[] = ['analytics', 'financialHealth'];

/** The page whose figure opened this one, read from its URL; null when none did. */
export function openingPageOf(params: UrlParams): DrillOrigin | null {
  const { origin } = params;
  return typeof origin === 'string' && OPENING_PAGES.includes(origin)
    ? originFromParams(params)
    : null;
}

/** A link of the app with an origin, if any, added to its parameters, before its `#section`. */
export function withOrigin(href: string, origin: DrillOrigin | null): string {
  if (origin === null) return href;
  const { pathname, searchParams, hash } = new URL(href, 'http://page');
  const params = new URLSearchParams([...searchParams, ...originToParams(origin)]);
  return `${pathname}?${params.toString()}${hash}`;
}

/** Reads an origin back; any other type is Analytics over the default Period. */
export function originFromParams(params: UrlParams): DrillOrigin {
  if (first(params.origin) === 'recurringPayment') return RECURRING_PAYMENT;
  if (first(params.origin) === 'financialHealth') {
    const period = periodFromParams({ period: params[originName('period')] });
    return { kind: 'financialHealth', period };
  }
  if (first(params.origin) === 'categoriesPerInterval') {
    return categoriesPerIntervalDrillOrigin(
      periodFromParams({ period: params[originName('period')] }),
      intervalFromParams({ interval: params[originName('interval')] }),
    );
  }
  if (first(params.origin) === 'tags')
    return tagsDrillOrigin(tagsLocationOf(originParams(TAGS_FIELDS, params)));
  const analytics =
    first(params.origin) === 'analytics'
      ? originParams(['period', ...PINNABLE_SECTIONS], params)
      : {};
  return analyticsDrillOrigin({
    period: periodFromParams(analytics),
    cardPeriods: cardPeriodsFromParams(analytics),
  });
}

export interface BackLink {
  href: string;
  /** Where it returns to, by name: "Analytics". */
  place: string;
}

/** The Drill-down's way back to where it was opened from. */
export function backLink(origin: DrillOrigin): BackLink {
  switch (origin.kind) {
    case 'recurringPayment':
      return { href: '/recurring-payments', place: 'Recurring payments' };
    case 'analytics':
      return { href: analyticsHref(origin.page), place: 'Analytics' };
    case 'financialHealth':
      return { href: financialHealthHref(origin.period), place: FINANCIAL_HEALTH };
    case 'categoriesPerInterval':
      return {
        href: categoriesPerIntervalHref(origin.period, origin.interval),
        place: 'Categories per interval',
      };
    case 'tags':
      return { href: tagsHref(origin.location), place: 'Tags' };
  }
}

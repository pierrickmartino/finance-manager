import {
  tagsHref,
  tagsLocationOf,
  tagsSearchParams,
  type TagsPageLocation,
} from '@/app/tags/location';
import {
  analyticsHref,
  cardPeriodsFromParams,
  categoriesPerIntervalHref,
  intervalFromParams,
  PINNABLE_SECTIONS,
  periodFromParams,
  periodToParams,
  type AnalyticsPage,
  type IntervalGrain,
  type PresetPeriod,
} from '@/lib/analytics/period';
import type { UrlParams } from './report-params';

/**
 * Where a Drill-down was opened from, so it can link back there: the Recurring payments page
 * (a Recurring payment's charges), Analytics over a Period with its Cards' pins, Categories
 * per interval over its Period, or the Tags page as it stood. It travels in the URL as a type (`origin=recurringPayment`) or a
 * Period and its pins, their parameters prefixed `origin`
 * (`origin=analytics&originPeriod=year-to-date`; `originSpendingByCategory=rolling-90-days` for a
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
  /** The Tags page: every part of its location (its Tag, its list, its Period). */
  | { kind: 'tags'; location: TagsPageLocation };

/** A Recurring payment's charges, opened from the Recurring payments page. */
export const RECURRING_PAYMENT: DrillOrigin = { kind: 'recurringPayment' };

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

/**
 * An Analytics parameter's name in an origin: `period` travels as `originPeriod`, and a pin's
 * `spending-by-category` as `originSpendingByCategory`.
 */
const originName = (name: string) =>
  `origin${name.replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase())}`;

/** The Analytics parameters an origin carries, each by its own name, read from their `origin` twins. */
function analyticsParams(params: UrlParams): Record<string, string | string[] | undefined> {
  return Object.fromEntries(
    ['period', ...PINNABLE_SECTIONS].map((name) => [name, params[originName(name)]]),
  );
}

/** Every parameter an origin carries, by the name its page gives it (`originTag` is `tag`). */
function originParams(params: UrlParams): UrlParams {
  return Object.fromEntries(
    Object.entries(params).flatMap(([name, value]) => {
      const carried = /^origin([A-Z]\w*)$/.exec(name)?.[1];
      if (!carried) return [];
      return [[carried.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).slice(1), value]];
    }),
  );
}

/** Analytics as an origin: its page's Period and every Card's pin. */
export function analyticsDrillOrigin(page: AnalyticsPage): DrillOrigin {
  return { kind: 'analytics', page };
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
 * interval its Period, for the Tags page what its own URL carries.
 */
export function originToParams(origin: DrillOrigin): URLSearchParams {
  const params = new URLSearchParams({ origin: origin.kind });
  if (origin.kind === 'analytics') {
    for (const [name, value] of periodToParams(origin.page)) {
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

/** Reads an origin back; any other type is Analytics over the default Period. */
export function originFromParams(params: UrlParams): DrillOrigin {
  if (first(params.origin) === 'recurringPayment') return RECURRING_PAYMENT;
  if (first(params.origin) === 'categoriesPerInterval') {
    return categoriesPerIntervalDrillOrigin(
      periodFromParams({ period: params[originName('period')] }),
      intervalFromParams({ interval: params[originName('interval')] }),
    );
  }
  if (first(params.origin) === 'tags') return tagsDrillOrigin(tagsLocationOf(originParams(params)));
  const analytics = first(params.origin) === 'analytics' ? analyticsParams(params) : {};
  return analyticsDrillOrigin({
    period: periodFromParams(analytics),
    cardPeriods: cardPeriodsFromParams(analytics),
  });
}

export interface BackLink {
  href: string;
  label: string;
}

/** The Drill-down's way back to where it was opened from. */
export function backLink(origin: DrillOrigin): BackLink {
  switch (origin.kind) {
    case 'recurringPayment':
      return { href: '/recurring-payments', label: 'Back to Recurring payments' };
    case 'analytics':
      return { href: analyticsHref(origin.page), label: 'Back to Analytics' };
    case 'categoriesPerInterval':
      return {
        href: categoriesPerIntervalHref(origin.period, origin.interval),
        label: 'Back to Categories per interval',
      };
    case 'tags':
      return { href: tagsHref(origin.location), label: 'Back to Tags' };
  }
}

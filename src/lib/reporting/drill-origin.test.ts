import { describe, expect, it } from 'vitest';
import { DEFAULT_PERIOD, presetPeriod, unpinnedPage } from '@/lib/analytics/period';
import { DEFAULT_REPORT_QUERY, queryToParams } from './report-params';
import {
  backLink,
  originFromParams,
  openingPageOf,
  originToParams,
  RECURRING_PAYMENT,
  tagsDrillOrigin,
  withOrigin,
  type DrillOrigin,
} from './drill-origin';

const OLD_ID = '0b6f4c1e-3a52-4d8e-9a7e-1f2d3c4b5a60';

/** Analytics over its default Period, unpinned: where an unknown origin leads back to. */
const DEFAULT_ANALYTICS: DrillOrigin = { kind: 'analytics', page: unpinnedPage(DEFAULT_PERIOD) };

describe('Drill-down origin', () => {
  it('round-trips Recurring payments through URL parameters', () => {
    const params = Object.fromEntries(originToParams(RECURRING_PAYMENT));

    expect(params).toEqual({ origin: 'recurringPayment' });
    expect(originFromParams(params)).toEqual(RECURRING_PAYMENT);
  });

  it('round-trips Financial health with its Period, and leads back to it', () => {
    const origin: DrillOrigin = {
      kind: 'financialHealth',
      period: presetPeriod('year-to-date'),
    };
    const params = Object.fromEntries(originToParams(origin));

    expect(params).toEqual({ origin: 'financialHealth', originPeriod: 'year-to-date' });
    expect(originFromParams(params)).toEqual(origin);
    expect(backLink(origin)).toEqual({
      href: '/financial-health?period=year-to-date',
      place: 'Financial health',
    });
  });

  it('reads Financial health over the default Period when its Period is unknown', () => {
    expect(originFromParams({ origin: 'financialHealth', originPeriod: 'soon' })).toEqual({
      kind: 'financialHealth',
      period: DEFAULT_PERIOD,
    });
  });

  it('never shares a parameter with the report query, so a fixed range keeps its dates', () => {
    const query = {
      ...DEFAULT_REPORT_QUERY,
      dateRange: { kind: 'fixed', from: '2025-01-01', to: '2025-03-31' },
    } as const;
    const params = queryToParams(query);
    const origin = originToParams({
      kind: 'analytics',
      page: {
        period: presetPeriod('year-to-date'),
        cardPeriods: { 'spending-by-category': 'year-to-date' },
      },
    });

    for (const name of origin.keys()) expect(params.has(name)).toBe(false);
  });

  it('falls back to Analytics over the default Period on no, an unknown or a former origin', () => {
    for (const params of [
      {},
      { origin: 'admin', originId: OLD_ID },
      { origin: 'dashboard', originId: OLD_ID },
      { origin: 'widget', originId: OLD_ID },
      { origin: 'editor' },
      { origin: 'https://example.com', originId: OLD_ID },
    ]) {
      expect(originFromParams(params)).toEqual(DEFAULT_ANALYTICS);
    }
  });

  it('links back to the Recurring payments page', () => {
    expect(backLink({ kind: 'recurringPayment' })).toEqual({
      href: '/recurring-payments',
      place: 'Recurring payments',
    });
  });

  it('round-trips Analytics with its Period, and links back to it', () => {
    for (const preset of ['rolling-24-months', 'year-to-date', 'this-year-and-last-2'] as const) {
      const period = presetPeriod(preset);
      const origin: DrillOrigin = { kind: 'analytics', page: unpinnedPage(period) };
      const params = Object.fromEntries(originToParams(origin));
      expect(params).toEqual({ origin: 'analytics', originPeriod: preset });
      expect(originFromParams(params)).toEqual(origin);
    }
    expect(
      backLink({ kind: 'analytics', page: unpinnedPage(presetPeriod('this-year-and-last-1')) }),
    ).toEqual({
      href: '/analytics?period=this-year-and-last-1',
      place: 'Analytics',
    });
  });

  it("reads a former custom Period's start date as the default Period", () => {
    expect(originFromParams({ origin: 'analytics', originFrom: '2024-03-01' })).toEqual({
      kind: 'analytics',
      page: unpinnedPage(DEFAULT_PERIOD),
    });
  });

  it('reads Analytics with a missing or unknown Period as the default one', () => {
    for (const params of [{ origin: 'analytics' }, { origin: 'analytics', originPeriod: 'week' }]) {
      expect(originFromParams(params)).toEqual({
        kind: 'analytics',
        page: unpinnedPage(DEFAULT_PERIOD),
      });
    }
  });

  it('carries every Card Period, prefixed `origin`, and links back to the page with each pin', () => {
    const origin: DrillOrigin = {
      kind: 'analytics',
      page: {
        period: presetPeriod('rolling-24-months'),
        cardPeriods: {
          'spending-by-category': 'this-year-and-last-2',
          'income-vs-expense': 'year-to-date',
        },
      },
    };
    const params = Object.fromEntries(originToParams(origin));

    expect(params).toEqual({
      origin: 'analytics',
      originPeriod: 'rolling-24-months',
      originIncomeVsExpense: 'year-to-date',
      originSpendingByCategory: 'this-year-and-last-2',
    });
    expect(originFromParams(params)).toEqual(origin);
    expect(backLink(originFromParams(params))).toEqual({
      href: '/analytics?period=rolling-24-months&income-vs-expense=year-to-date&spending-by-category=this-year-and-last-2',
      place: 'Analytics',
    });
  });

  it('keeps pins beside a former custom Period on the way back, to the default Period', () => {
    const params = {
      origin: 'analytics',
      originFrom: '2024-03-01',
      originSpendingByCategory: 'year-to-date',
    };

    expect(backLink(originFromParams(params)).href).toBe(
      '/analytics?period=rolling-12-months&spending-by-category=year-to-date',
    );
  });

  it('drops an unknown, non-pinnable or invalid pin on the way back', () => {
    const params = {
      origin: 'analytics',
      originPeriod: 'year-to-date',
      originKeyFigures: 'rolling-36-months',
      originNetCashFlow: 'week',
      originSpendingByCategory: 'this-year-and-last-1',
      spendingByCategory: 'rolling-36-months',
    };

    expect(originFromParams(params)).toEqual({
      kind: 'analytics',
      page: {
        period: presetPeriod('year-to-date'),
        cardPeriods: { 'spending-by-category': 'this-year-and-last-1' },
      },
    });
  });

  it('round-trips Categories per interval with its Period, and links back to it', () => {
    const origin: DrillOrigin = {
      kind: 'categoriesPerInterval',
      period: presetPeriod('this-year-and-last-2'),
    };
    const params = Object.fromEntries(originToParams(origin));

    expect(params).toEqual({
      origin: 'categoriesPerInterval',
      originPeriod: 'this-year-and-last-2',
    });
    expect(originFromParams(params)).toEqual(origin);
    expect(backLink(origin)).toEqual({
      href: '/analytics/categories?period=this-year-and-last-2',
      place: 'Categories per interval',
    });
  });

  it('reads Categories per interval with a missing or unknown Period as the default one', () => {
    for (const originPeriod of [undefined, 'week', '']) {
      expect(originFromParams({ origin: 'categoriesPerInterval', originPeriod })).toEqual({
        kind: 'categoriesPerInterval',
        period: DEFAULT_PERIOD,
      });
    }
  });

  it('round-trips Categories per interval with its chosen Interval, and links back to both', () => {
    const origin: DrillOrigin = {
      kind: 'categoriesPerInterval',
      period: presetPeriod('all-time'),
      interval: 'quarter',
    };
    const params = Object.fromEntries(originToParams(origin));

    expect(params).toEqual({
      origin: 'categoriesPerInterval',
      originPeriod: 'all-time',
      originInterval: 'quarter',
    });
    expect(originFromParams(params)).toEqual(origin);
    expect(backLink(origin).href).toBe('/analytics/categories?period=all-time&interval=quarter');
  });

  it('reads an unknown Interval in an origin as none chosen', () => {
    expect(
      originFromParams({
        origin: 'categoriesPerInterval',
        originPeriod: 'all-time',
        originInterval: 'week',
      }),
    ).toEqual({ kind: 'categoriesPerInterval', period: presetPeriod('all-time') });
  });

  it('round-trips the Tags page with its Tag, filter, order and Period, and links back to it', () => {
    const origin = tagsDrillOrigin({
      tagId: OLD_ID,
      query: 'été & co',
      sort: 'spend',
      period: 'year-to-date',
    });
    const params = Object.fromEntries(originToParams(origin));

    expect(params).toEqual({
      origin: 'tags',
      originTag: OLD_ID,
      originQ: 'été & co',
      originSort: 'spend',
      originPeriod: 'year-to-date',
    });
    expect(originFromParams(params)).toEqual(origin);
    expect(backLink(originFromParams(params))).toEqual({
      href: `/tags?tag=${OLD_ID}&q=%C3%A9t%C3%A9+%26+co&sort=spend&period=year-to-date`,
      place: 'Tags',
    });
  });

  it('reads the Tags page with missing or unknown parts as its defaults', () => {
    for (const params of [{ origin: 'tags' }, { origin: 'tags', originPeriod: 'week' }]) {
      expect(backLink(originFromParams(params)).href).toBe('/tags');
    }
  });

  it("keeps the Tags page's own parameters apart from the Drill-down's Tag filter", () => {
    const origin = originFromParams({ origin: 'tags', originTag: OLD_ID, tag: 'other', q: 'x' });

    expect(backLink(origin).href).toBe(`/tags?tag=${OLD_ID}`);
  });
});

describe('a page opened from a figure of another', () => {
  const origin: DrillOrigin = { kind: 'financialHealth', period: presetPeriod('year-to-date') };

  it('keeps what its link carries, the origin before its section', () => {
    expect(withOrigin('/mortgages?date=2025-05-20#rate-stress', origin)).toBe(
      '/mortgages?date=2025-05-20&origin=financialHealth&originPeriod=year-to-date#rate-stress',
    );
    expect(withOrigin('/mortgages', null)).toBe('/mortgages');
  });

  it('leads back to Analytics and Financial health only', () => {
    expect(openingPageOf({ origin: 'financialHealth', originPeriod: 'year-to-date' })).toEqual(
      origin,
    );
    expect(openingPageOf({ origin: 'analytics' })).toEqual(DEFAULT_ANALYTICS);
    expect(openingPageOf({ origin: 'tags' })).toBeNull();
    expect(openingPageOf({})).toBeNull();
  });
});

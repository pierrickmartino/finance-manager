import { describe, expect, it } from 'vitest';
import type { ListStepKeyEvent } from '@/lib/list-step-keys';
import {
  categoriesPerIntervalHref,
  intervalFromParams,
  presetDates,
  analyticsHref,
  cardPeriodsFromParams,
  legacyPeriod,
  MORE_PERIOD_PRESETS,
  PERIOD_PRESETS,
  periodPageHref,
  presetShortLabel,
  QUICK_PERIOD_PRESETS,
  PINNABLE_SECTIONS,
  presetLabels,
  presetNameInSentence,
  presetPeriod,
  presetReaching,
  presetStarts,
  periodCaption,
  periodFromParams,
  periodGrain,
  periodDates,
  periodStart,
  quickPresetForKey,
  unknownCardPeriods,
  unknownPeriod,
  unpinnedPage,
  type AnalyticsPage,
  type Period,
} from './period';

/** The Period model (GLOSSARY: Period, Period preset; ADR-0016), read on a fixed today. */

const preset = presetPeriod;
const custom = (from: string): Period => ({ kind: 'custom', from });

describe('a Period preset', () => {
  it('starts where its name says on 22 Nov 2026', () => {
    expect(presetStarts('2026-11-22')).toEqual({
      'rolling-30-days': '2026-10-24',
      'rolling-60-days': '2026-09-24',
      'rolling-90-days': '2026-08-25',
      'quarter-to-date': '2026-10-01',
      'rolling-6-months': '2026-05-23',
      'year-to-date': '2026-01-01',
      'rolling-12-months': '2025-11-23',
      'this-year-and-last-1': '2025-01-01',
      'this-year-and-last-2': '2024-01-01',
      'this-year-and-last-3': '2023-01-01',
      'this-year-and-last-4': '2022-01-01',
      // No Transaction yet: All time is today alone.
      'all-time': '2026-11-22',
    });
  });

  it('starts Last 6 months the day after six months earlier, a short month capping the day', () => {
    expect(periodStart(preset('rolling-6-months'), '2026-08-31')).toBe('2026-03-01');
    expect(periodStart(preset('rolling-6-months'), '2026-02-28')).toBe('2025-08-29');
    expect(periodStart(preset('rolling-6-months'), '2026-03-15')).toBe('2025-09-16');
  });

  it('starts All time at the first Transaction, however long ago', () => {
    expect(presetStarts('2026-11-22', '2009-03-14')['all-time']).toBe('2009-03-14');
    expect(periodStart(preset('all-time'), '2026-11-22', '2009-03-14')).toBe('2009-03-14');
  });

  it('moves Last 6 months forward as days pass, and All time with the first Transaction', () => {
    expect(presetStarts('2026-11-23')['rolling-6-months']).toBe('2026-05-24');
    expect(presetStarts('2026-11-23', '2024-06-01')['all-time']).toBe('2024-06-01');
  });

  it('starts Last 12 months the day after a year earlier, 29 February included', () => {
    expect(periodStart(preset('rolling-12-months'), '2024-02-29')).toBe('2023-03-01');
    expect(periodStart(preset('rolling-12-months'), '2026-01-01')).toBe('2025-01-02');
    expect(periodStart(preset('quarter-to-date'), '2026-03-31')).toBe('2026-01-01');
  });

  it('fills in a start no earlier than the first Transaction', () => {
    expect(presetStarts('2026-11-22', '2026-09-01')).toMatchObject({
      'rolling-30-days': '2026-10-24',
      'quarter-to-date': '2026-10-01',
      'rolling-90-days': '2026-09-01',
      'year-to-date': '2026-09-01',
    });
  });
});

describe("a Period preset's name", () => {
  it('names a rolling Period by its length, and a run of whole years by its first one', () => {
    expect(presetLabels('2026-11-22')).toEqual({
      'rolling-30-days': 'Last 30 days',
      'rolling-60-days': 'Last 60 days',
      'rolling-90-days': 'Last 90 days',
      'quarter-to-date': 'Quarter to date',
      'rolling-6-months': 'Last 6 months',
      'year-to-date': 'Year to date',
      'rolling-12-months': 'Last 12 months',
      'this-year-and-last-1': 'Since 2025',
      'this-year-and-last-2': 'Since 2024',
      'this-year-and-last-3': 'Since 2023',
      'this-year-and-last-4': 'Since 2022',
      'all-time': 'All time',
    });
  });

  it('ends a sentence as written mid-sentence', () => {
    expect(presetNameInSentence('Last 30 days')).toBe('in the last 30 days');
    expect(presetNameInSentence('Quarter to date')).toBe('in the quarter to date');
    expect(presetNameInSentence('Since 2025')).toBe('since 2025');
    expect(presetNameInSentence('Last 6 months')).toBe('in the last 6 months');
    expect(presetNameInSentence('All time')).toBe('so far');
  });

  it('moves its year on with the new year', () => {
    expect(presetLabels('2027-01-01')['this-year-and-last-1']).toBe('Since 2026');
    expect(presetLabels('2026-12-31')['this-year-and-last-1']).toBe('Since 2025');
  });
});

describe("a Period's caption", () => {
  const dates = { from: '2026-01-01', to: '2026-11-22' };

  it("is its preset's name when read from the start it gives", () => {
    expect(periodCaption(preset('year-to-date'), dates)).toBe('Year to date');
  });

  it('is its start date to today for a custom Period, or a preset cut to the data', () => {
    expect(periodCaption(custom('2026-01-01'), dates)).toBe('1 Jan 2026 – today');
    expect(periodCaption(preset('this-year-and-last-1'), dates)).toBe('1 Jan 2026 – today');
  });

  it('is All time from wherever the first Transaction falls', () => {
    expect(periodCaption(preset('all-time'), dates)).toBe('All time');
    expect(periodCaption(preset('all-time'), { from: '2009-03-14', to: '2026-11-22' })).toBe(
      'All time',
    );
  });
});

describe("a Period's grain", () => {
  it('is months up to 13 calendar months, quarters up to 24, years beyond', () => {
    const today = '2026-11-22';

    expect(periodGrain('2026-11-01', today)).toBe('month');
    // Last 12 months reaches into 13 calendar months.
    expect(periodGrain('2025-11-23', today)).toBe('month');
    expect(periodGrain('2025-10-31', today)).toBe('quarter');
    expect(periodGrain('2024-12-01', today)).toBe('quarter');
    expect(periodGrain('2024-11-30', today)).toBe('year');
  });

  it('reads Last 6 months by month, and All time by its length', () => {
    const today = '2026-11-22';

    expect(periodGrain(periodStart(preset('rolling-6-months'), today), today)).toBe('month');
    for (const [first, grain] of [
      ['2026-02-10', 'month'],
      ['2025-03-01', 'quarter'],
      ['2019-07-01', 'year'],
    ] as const) {
      expect(periodGrain(periodStart(preset('all-time'), today, first), today)).toBe(grain);
    }
  });
});

describe('the Period in the URL', () => {
  it('reads `period` as its preset, and a missing or unknown one as Last 12 months', () => {
    expect(periodFromParams({ period: 'rolling-90-days' })).toEqual(preset('rolling-90-days'));
    expect(periodFromParams({ period: 'rolling-6-months' })).toEqual(preset('rolling-6-months'));
    expect(periodFromParams({ period: 'all-time' })).toEqual(preset('all-time'));
    expect(periodFromParams({ period: ['year-to-date', 'rolling-30-days'] })).toEqual(
      preset('year-to-date'),
    );
    for (const params of [{}, { period: 'rolling-7-days' }, { period: '' }]) {
      expect(periodFromParams(params)).toEqual(preset('rolling-12-months'));
    }
  });

  it('names an unknown `period` it fell back from, so the page can say so; nothing for a known or missing one', () => {
    expect(unknownPeriod({ period: 'rolling-7-days' })).toBe('rolling-7-days');
    expect(unknownPeriod({ period: ['30d', 'year-to-date'] })).toBe('30d');
    for (const params of [{}, { period: '' }, { period: 'year-to-date' }, { from: '2024-03-01' }]) {
      expect(unknownPeriod(params)).toBeNull();
    }
  });

  it('reads `from` as nothing: a start date is no longer typed in', () => {
    // The page's whole search parameters, as it passes them.
    const read = (params: Record<string, string>) => periodFromParams(params);
    for (const from of ['2024-03-01', '2026-11-22', '2030-01-01', '']) {
      expect(read({ from })).toEqual(preset('rolling-12-months'));
    }
    expect(read({ period: 'year-to-date', from: '2024-03-01' })).toEqual(preset('year-to-date'));
  });

  it('maps a former Period view `period` to its nearest preset, and anything else to none', () => {
    expect(legacyPeriod({ period: 'month' })).toEqual(preset('rolling-12-months'));
    expect(legacyPeriod({ period: 'quarter' })).toEqual(preset('this-year-and-last-1'));
    expect(legacyPeriod({ period: 'year' })).toEqual(preset('this-year-and-last-4'));
    expect(legacyPeriod({ period: 'week' })).toBeNull();
    expect(legacyPeriod({})).toBeNull();
  });

  it('maps a former Span `span` to its preset, unless a preset `period` is sent beside it', () => {
    expect(legacyPeriod({ span: 'year-to-date' })).toEqual(preset('year-to-date'));
    expect(legacyPeriod({ span: 'year-to-date', period: 'quarter-to-date' })).toBeNull();
    expect(legacyPeriod({ period: 'quarter-to-date' })).toBeNull();
    expect(legacyPeriod({ span: 'nonsense' })).toBeNull();
  });

  it('maps a former custom start date `from` to the default, unless a preset is sent beside it', () => {
    expect(legacyPeriod({ from: '2024-03-01' })).toEqual(preset('rolling-12-months'));
    expect(legacyPeriod({ from: '2024-03-01', period: 'custom' })).toEqual(
      preset('rolling-12-months'),
    );
    expect(legacyPeriod({ from: '2024-03-01', span: 'year-to-date' })).toEqual(
      preset('year-to-date'),
    );
    expect(legacyPeriod({ from: '2024-03-01', period: 'year-to-date' })).toBeNull();
  });

  it('links Analytics with a preset by its slug, and a custom Period by its start date', () => {
    expect(analyticsHref(unpinnedPage(preset('quarter-to-date')))).toBe(
      '/analytics?period=quarter-to-date',
    );
    expect(analyticsHref(unpinnedPage(custom('2024-03-01')))).toBe('/analytics?from=2024-03-01');
  });
});

describe('the Card Periods in the URL', () => {
  /** A URL's search parameters as the page reads them. */
  const paramsOf = (href: string) =>
    Object.fromEntries(new URL(href, 'http://localhost').searchParams);

  it('reserves one parameter per pinnable section, named after it', () => {
    expect(PINNABLE_SECTIONS).toEqual([
      'income-vs-expense',
      'spending-by-category',
      'profit-and-loss',
      'profit-per-interval',
      'eur-fx-rate',
    ]);
  });

  it('no longer pins Categories per interval, which has its own page and Period', () => {
    expect(
      cardPeriodsFromParams({
        'categories-per-interval': 'year-to-date',
        'profit-per-interval': 'rolling-90-days',
      }),
    ).toEqual({ 'profit-per-interval': 'rolling-90-days' });
  });

  it('drops a former Net cash flow or Income and expense per interval pin: both Cards are gone', () => {
    expect(
      cardPeriodsFromParams({
        'net-cash-flow': 'rolling-90-days',
        'income-and-expense-per-interval': 'year-to-date',
        'profit-per-interval': 'all-time',
      }),
    ).toEqual({ 'profit-per-interval': 'all-time' });
  });

  it('pins Income vs. expense under income-vs-expense, apart from Profit per interval', () => {
    expect(
      cardPeriodsFromParams({
        'income-vs-expense': 'year-to-date',
        'profit-per-interval': 'rolling-90-days',
      }),
    ).toEqual({ 'income-vs-expense': 'year-to-date', 'profit-per-interval': 'rolling-90-days' });
  });

  it('pins a Card to Last 6 months or All time', () => {
    expect(
      cardPeriodsFromParams({
        'profit-per-interval': 'all-time',
        'profit-and-loss': 'rolling-6-months',
      }),
    ).toEqual({ 'profit-per-interval': 'all-time', 'profit-and-loss': 'rolling-6-months' });
  });

  it('round-trips the page Period and its pins through an Analytics link', () => {
    const pins = {
      'spending-by-category': 'this-year-and-last-2',
      'income-vs-expense': 'year-to-date',
    } as const;
    const href = analyticsHref({ period: preset('rolling-90-days'), cardPeriods: pins });

    expect(href).toBe(
      '/analytics?period=rolling-90-days&income-vs-expense=year-to-date&spending-by-category=this-year-and-last-2',
    );
    const params = paramsOf(href);
    expect(periodFromParams(params)).toEqual(preset('rolling-90-days'));
    expect(cardPeriodsFromParams(params)).toEqual(pins);
  });

  it('keeps a pin equal to the page Period: a pick is a pin', () => {
    const href = analyticsHref({
      period: preset('year-to-date'),
      cardPeriods: { 'spending-by-category': 'year-to-date' },
    });

    expect(cardPeriodsFromParams(paramsOf(href))).toEqual({
      'spending-by-category': 'year-to-date',
    });
  });

  it('has no pins on a bare visit', () => {
    expect(cardPeriodsFromParams({})).toEqual({});
    expect(analyticsHref({ period: preset('rolling-12-months'), cardPeriods: {} })).toBe(
      '/analytics?period=rolling-12-months',
    );
  });

  it('drops unknown sections, non-pinnable sections and values that are no Period preset', () => {
    expect(
      cardPeriodsFromParams({
        period: 'year-to-date',
        from: '2024-03-01',
        'key-figures': 'year-to-date',
        'spending-insights': 'year-to-date',
        nonsense: 'year-to-date',
        'net-worth': 'week',
        'profit-per-interval': '',
        'profit-and-loss': ['quarter-to-date', 'year-to-date'],
        'spending-by-category': 'custom',
      }),
    ).toEqual({ 'profit-and-loss': 'quarter-to-date' });
  });
});

describe("the Period's dates in words", () => {
  it('gives both ends, the year once when both share it', () => {
    expect(periodDates({ from: '2026-08-25', to: '2026-11-22' })).toBe('25 Aug – 22 Nov 2026');
    expect(periodDates({ from: '2025-11-23', to: '2026-11-22' })).toBe('23 Nov 2025 – 22 Nov 2026');
    expect(periodDates({ from: '2026-11-22', to: '2026-11-22' })).toBe('22 Nov 2026');
  });
});

describe("the Period control's presets", () => {
  it('puts five common presets one tap away, each with a short name', () => {
    expect(QUICK_PERIOD_PRESETS.map((value) => presetShortLabel(value))).toEqual([
      '30D',
      '90D',
      'YTD',
      '12M',
      'All',
    ]);
  });

  it("leaves every other preset under More, in the presets' order", () => {
    expect(MORE_PERIOD_PRESETS).toEqual([
      'rolling-60-days',
      'quarter-to-date',
      'rolling-6-months',
      'this-year-and-last-1',
      'this-year-and-last-2',
      'this-year-and-last-3',
      'this-year-and-last-4',
    ]);
    expect([...QUICK_PERIOD_PRESETS, ...MORE_PERIOD_PRESETS].sort()).toEqual(
      [...PERIOD_PRESETS].sort(),
    );
  });

  it("links a preset on any page read over a Period, keeping the Cards' pins", () => {
    const page: AnalyticsPage = {
      period: preset('rolling-90-days'),
      cardPeriods: { 'profit-per-interval': 'all-time' },
    };
    expect(periodPageHref('/analytics', page)).toBe(analyticsHref(page));
    expect(periodPageHref('/analytics/categories', unpinnedPage(preset('year-to-date')))).toBe(
      '/analytics/categories?period=year-to-date',
    );
  });
});

describe('the Period shortcuts', () => {
  const press = (key: string, extra: Partial<ListStepKeyEvent> = {}): ListStepKeyEvent => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    target: { tagName: 'BODY' },
    ...extra,
  });

  it('picks the quick presets with 1 to 5, in the order they stand', () => {
    expect(['1', '2', '3', '4', '5'].map((key) => quickPresetForKey(press(key)))).toEqual([
      ...QUICK_PERIOD_PRESETS,
    ]);
  });

  it('leaves any other key, a modifier, or typing in a field to the page', () => {
    expect(quickPresetForKey(press('6'))).toBeNull();
    expect(quickPresetForKey(press('0'))).toBeNull();
    expect(quickPresetForKey(press('1', { ctrlKey: true }))).toBeNull();
    expect(quickPresetForKey(press('1', { shiftKey: true }))).toBeNull();
    expect(
      quickPresetForKey(press('1', { target: { tagName: 'INPUT', type: 'text' } })),
    ).toBeNull();
    expect(quickPresetForKey(press('1', { target: { tagName: 'SELECT' } }))).toBeNull();
  });
});

describe('presetDates', () => {
  it('says each preset’s dates in words on today, cut to the data as each is read', () => {
    const dates = presetDates('2026-12-07', '2024-03-05');

    expect(dates['rolling-12-months']).toBe('8 Dec 2025 – 7 Dec 2026');
    expect(dates['rolling-30-days']).toBe('8 Nov – 7 Dec 2026');
    // All time starts at the first Transaction.
    expect(dates['all-time']).toBe('5 Mar 2024 – 7 Dec 2026');
  });

  it('starts every preset no earlier than the data', () => {
    expect(presetDates('2026-12-07', '2026-12-01')['rolling-12-months']).toBe('1 Dec – 7 Dec 2026');
  });
});

describe('intervalFromParams', () => {
  it('reads a chosen Interval: month, quarter or year', () => {
    expect(intervalFromParams({ interval: 'month' })).toBe('month');
    expect(intervalFromParams({ interval: ['year', 'month'] })).toBe('year');
  });

  it('reads none chosen when missing or unknown, so the grain follows the Period', () => {
    for (const interval of [undefined, '', 'day', 'week']) {
      expect(intervalFromParams({ interval })).toBeUndefined();
    }
  });
});

describe('categoriesPerIntervalHref', () => {
  it('carries the Period, and the Interval only when one is chosen', () => {
    expect(categoriesPerIntervalHref(presetPeriod('all-time'))).toBe(
      '/analytics/categories?period=all-time',
    );
    expect(categoriesPerIntervalHref(presetPeriod('all-time'), 'month')).toBe(
      '/analytics/categories?period=all-time&interval=month',
    );
  });
});

describe('the shortest Period preset reaching back to a date', () => {
  const today = '2026-12-07';

  it('is the preset with the latest start on or before the date', () => {
    expect(presetReaching('2026-11-30', today)).toBe('rolling-30-days');
    expect(presetReaching('2026-02-10', today)).toBe('year-to-date');
    expect(presetReaching('2023-05-01', today)).toBe('this-year-and-last-3');
  });

  it('is today itself for a date of today', () => {
    expect(presetReaching(today, today)).toBe('rolling-30-days');
  });

  it('is All time for a date before every dated preset', () => {
    expect(presetReaching('2010-01-01', today)).toBe('all-time');
  });
});

describe('unknownCardPeriods', () => {
  it('names each pin that is no preset, so its Card says it follows the page', () => {
    expect(
      unknownCardPeriods({ 'spending-by-category': 'foo', 'eur-fx-rate': 'all-time', other: 'x' }),
    ).toEqual([{ section: 'spending-by-category', slug: 'foo' }]);
    expect(unknownCardPeriods({})).toEqual([]);
  });
});

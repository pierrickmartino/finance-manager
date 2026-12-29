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
  type PeriodPreset,
} from './period';

/** The Period model (GLOSSARY: Period, Period preset; ADR-0016), read on a fixed today. */

const preset = presetPeriod;
const custom = (from: string): Period => ({ kind: 'custom', from });

describe('a Period preset', () => {
  it('starts where its name says on 22 Nov 2026', () => {
    expect(presetStarts('2026-11-22')).toEqual({
      'year-to-date': '2026-01-01',
      'rolling-12-months': '2025-11-23',
      'rolling-24-months': '2024-11-23',
      'rolling-36-months': '2023-11-23',
      'this-year-and-last-1': '2025-01-01',
      'this-year-and-last-2': '2024-01-01',
      'this-year-and-last-3': '2023-01-01',
      'this-year-and-last-4': '2022-01-01',
      // No Transaction yet: All time is today alone.
      'all-time': '2026-11-22',
    });
  });

  it('starts Last 24 and 36 months the day after as many months earlier, 29 February capped', () => {
    expect(periodStart(preset('rolling-24-months'), '2028-02-29')).toBe('2026-03-01');
    expect(periodStart(preset('rolling-36-months'), '2028-02-29')).toBe('2025-03-01');
    expect(periodStart(preset('rolling-24-months'), '2026-03-15')).toBe('2024-03-16');
  });

  it('starts All time at the first Transaction, however long ago', () => {
    expect(presetStarts('2026-11-22', '2009-03-14')['all-time']).toBe('2009-03-14');
    expect(periodStart(preset('all-time'), '2026-11-22', '2009-03-14')).toBe('2009-03-14');
  });

  it('moves Last 24 months forward as days pass, and All time with the first Transaction', () => {
    expect(presetStarts('2026-11-23')['rolling-24-months']).toBe('2024-11-24');
    expect(presetStarts('2026-11-23', '2024-06-01')['all-time']).toBe('2024-06-01');
  });

  it('starts Last 12 months the day after a year earlier, 29 February included', () => {
    expect(periodStart(preset('rolling-12-months'), '2024-02-29')).toBe('2023-03-01');
    expect(periodStart(preset('rolling-12-months'), '2026-01-01')).toBe('2025-01-02');
  });

  it('fills in a start no earlier than the first Transaction', () => {
    expect(presetStarts('2026-11-22', '2025-09-01')).toMatchObject({
      'year-to-date': '2026-01-01',
      'rolling-12-months': '2025-11-23',
      'rolling-24-months': '2025-09-01',
      'this-year-and-last-1': '2025-09-01',
    });
  });
});

describe("a Period preset's name", () => {
  it('names a rolling Period by its length, and a run of whole years by its first one', () => {
    expect(presetLabels('2026-11-22')).toEqual({
      'year-to-date': 'Year to date',
      'rolling-12-months': 'Last 12 months',
      'rolling-24-months': 'Last 24 months',
      'rolling-36-months': 'Last 36 months',
      'this-year-and-last-1': 'Since 2025',
      'this-year-and-last-2': 'Since 2024',
      'this-year-and-last-3': 'Since 2023',
      'this-year-and-last-4': 'Since 2022',
      'all-time': 'All time',
    });
  });

  it('ends a sentence as written mid-sentence', () => {
    expect(presetNameInSentence('Last 24 months')).toBe('in the last 24 months');
    expect(presetNameInSentence('Year to date')).toBe('in the year to date');
    expect(presetNameInSentence('Since 2025')).toBe('since 2025');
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
  it('is months up to 13 calendar months, quarters up to 37, years beyond', () => {
    const today = '2026-11-22';

    expect(periodGrain('2026-11-01', today)).toBe('month');
    // Last 12 months reaches into 13 calendar months.
    expect(periodGrain('2025-11-23', today)).toBe('month');
    expect(periodGrain('2025-10-31', today)).toBe('quarter');
    // Last 36 months reaches into 37 calendar months.
    expect(periodGrain('2023-11-01', today)).toBe('quarter');
    expect(periodGrain('2023-10-31', today)).toBe('year');
  });

  it('reads each preset by its length, on any day of the year', () => {
    for (const today of ['2026-01-01', '2026-11-22', '2026-12-31', '2028-02-29']) {
      const grainOf = (value: PeriodPreset) =>
        periodGrain(periodStart(preset(value), today), today);
      expect(grainOf('year-to-date')).toBe('month');
      expect(grainOf('rolling-12-months')).toBe('month');
      expect(grainOf('rolling-24-months')).toBe('quarter');
      expect(grainOf('rolling-36-months')).toBe('quarter');
      expect(grainOf('this-year-and-last-2')).toBe('quarter');
      expect(grainOf('this-year-and-last-4')).toBe('year');
    }
  });

  it('reads All time by its length', () => {
    const today = '2026-11-22';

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
    expect(periodFromParams({ period: 'rolling-24-months' })).toEqual(preset('rolling-24-months'));
    expect(periodFromParams({ period: 'rolling-36-months' })).toEqual(preset('rolling-36-months'));
    expect(periodFromParams({ period: 'all-time' })).toEqual(preset('all-time'));
    expect(periodFromParams({ period: ['year-to-date', 'all-time'] })).toEqual(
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

  it('reads a former short preset as an unknown one, on the page and in a pin', () => {
    for (const slug of [
      'rolling-30-days',
      'rolling-60-days',
      'rolling-90-days',
      'quarter-to-date',
      'rolling-6-months',
    ]) {
      expect(periodFromParams({ period: slug })).toEqual(preset('rolling-12-months'));
      expect(unknownPeriod({ period: slug })).toBe(slug);
      expect(cardPeriodsFromParams({ 'profit-and-loss': slug })).toEqual({});
      expect(unknownCardPeriods({ 'profit-and-loss': slug })).toEqual([
        { section: 'profit-and-loss', slug },
      ]);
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
    expect(legacyPeriod({ span: 'year-to-date', period: 'this-year-and-last-1' })).toBeNull();
    expect(legacyPeriod({ period: 'this-year-and-last-1' })).toBeNull();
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
    expect(analyticsHref(unpinnedPage(preset('this-year-and-last-1')))).toBe(
      '/analytics?period=this-year-and-last-1',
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
      'capital-movements',
      'income-by-category',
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
        'profit-per-interval': 'rolling-24-months',
      }),
    ).toEqual({ 'profit-per-interval': 'rolling-24-months' });
  });

  it('drops a former Net cash flow or Income and expense per interval pin: both Cards are gone', () => {
    expect(
      cardPeriodsFromParams({
        'net-cash-flow': 'rolling-24-months',
        'income-and-expense-per-interval': 'year-to-date',
        'profit-per-interval': 'all-time',
      }),
    ).toEqual({ 'profit-per-interval': 'all-time' });
  });

  it('pins Income vs. expense under income-vs-expense, apart from Profit per interval', () => {
    expect(
      cardPeriodsFromParams({
        'income-vs-expense': 'year-to-date',
        'profit-per-interval': 'rolling-24-months',
      }),
    ).toEqual({ 'income-vs-expense': 'year-to-date', 'profit-per-interval': 'rolling-24-months' });
  });

  it('pins a Card to Last 36 months or All time', () => {
    expect(
      cardPeriodsFromParams({
        'profit-per-interval': 'all-time',
        'profit-and-loss': 'rolling-36-months',
      }),
    ).toEqual({ 'profit-per-interval': 'all-time', 'profit-and-loss': 'rolling-36-months' });
  });

  it('round-trips the page Period and its pins through an Analytics link', () => {
    const pins = {
      'spending-by-category': 'this-year-and-last-2',
      'income-vs-expense': 'year-to-date',
    } as const;
    const href = analyticsHref({ period: preset('rolling-24-months'), cardPeriods: pins });

    expect(href).toBe(
      '/analytics?period=rolling-24-months&income-vs-expense=year-to-date&spending-by-category=this-year-and-last-2',
    );
    const params = paramsOf(href);
    expect(periodFromParams(params)).toEqual(preset('rolling-24-months'));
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
        'profit-and-loss': ['this-year-and-last-1', 'year-to-date'],
        'spending-by-category': 'custom',
      }),
    ).toEqual({ 'profit-and-loss': 'this-year-and-last-1' });
  });
});

describe("the Period's dates in words", () => {
  it("writes both ends in full as the user's format says, one date for a day", () => {
    const write = (iso: string) => iso.split('-').reverse().join('.');
    expect(periodDates({ from: '2026-08-25', to: '2026-11-22' }, write)).toBe(
      '25.08.2026 – 22.11.2026',
    );
    expect(periodDates({ from: '2026-11-22', to: '2026-11-22' }, write)).toBe('22.11.2026');
  });

  it('gives both ends, the year once when both share it', () => {
    expect(periodDates({ from: '2026-08-25', to: '2026-11-22' })).toBe('25 Aug – 22 Nov 2026');
    expect(periodDates({ from: '2025-11-23', to: '2026-11-22' })).toBe('23 Nov 2025 – 22 Nov 2026');
    expect(periodDates({ from: '2026-11-22', to: '2026-11-22' })).toBe('22 Nov 2026');
  });
});

describe("the Period control's presets", () => {
  it('puts five common presets one tap away, each with a short name', () => {
    expect(QUICK_PERIOD_PRESETS.map((value) => presetShortLabel(value))).toEqual([
      'YTD',
      '12M',
      '24M',
      '36M',
      'All',
    ]);
  });

  it("leaves every other preset under More, in the presets' order", () => {
    expect(MORE_PERIOD_PRESETS).toEqual([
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
      period: preset('rolling-24-months'),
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
    expect(dates['year-to-date']).toBe('1 Jan – 7 Dec 2026');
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

describe('unknownCardPeriods', () => {
  it('names each pin that is no preset, so its Card says it follows the page', () => {
    expect(
      unknownCardPeriods({ 'spending-by-category': 'foo', 'eur-fx-rate': 'all-time', other: 'x' }),
    ).toEqual([{ section: 'spending-by-category', slug: 'foo' }]);
    expect(unknownCardPeriods({})).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import type { TimeAxis } from '@/server/services/reporting/query';
import type { ReportAxis, Visualisation, ReportSource } from '@/server/services/reporting';
import { cardFrame, latestFullIndex, readCard } from './card';
import {
  balances,
  drillable,
  drillOf,
  header,
  read,
  source,
  spending,
  spec,
} from '@test/support/card';

/** Just what a card's frame is read from: its Card and, once known, its series. */
const framed = (
  source: ReportSource,
  visualisation: Visualisation,
  seriesCount = 1,
  timeAxis: TimeAxis | null = null,
) => ({
  source,
  visualisation,
  query: { rows: timeAxis },
  data: { columns: Array.from({ length: seriesCount }, (_, i) => header(`C${i}`)) },
});

describe('cardFrame', () => {
  it.each([
    ['a number Card', framed('query', 'number', 3), 'number'],
    ['Account balances', framed('account_balances', 'table'), 'share'],
    ['a line by month', framed('query', 'line', 2, 'month'), 'trend'],
    ['a donut', framed('query', 'donut', 3), 'ring'],
    ['a table', framed('query', 'table', 6), 'grid'],
    ['a line', framed('query', 'line', 2), 'trend'],
    ['a stacked bar with two series', framed('query', 'stacked_bar', 2), 'bars'],
    ['a stacked bar with many series', framed('query', 'stacked_bar', 3), 'ranking'],
  ] as const)('frames %s as a %s card', (_name, input, expected) => {
    expect(cardFrame(input).kind).toBe(expected);
  });

  it('gives each kind its default and minimum size', () => {
    expect(cardFrame(framed('query', 'number')).sizes.initial).toEqual({ w: 4, h: 3 });
    expect(cardFrame(framed('account_balances', 'table')).sizes.initial).toEqual({ w: 4, h: 6 });
    expect(cardFrame(framed('query', 'donut')).sizes.initial).toEqual({ w: 4, h: 8 });
    expect(cardFrame(framed('query', 'stacked_bar', 5)).sizes.initial).toEqual({ w: 4, h: 8 });
    expect(cardFrame(framed('query', 'line')).sizes).toEqual({
      initial: { w: 8, h: 6 },
      min: { w: 4, h: 4 },
    });
    expect(cardFrame(framed('query', 'table', 6)).sizes).toEqual({
      initial: { w: 8, h: 8 },
      min: { w: 4, h: 5 },
    });
  });

  it('keeps every minimum at or below its default, and within three across', () => {
    const all = (['table', 'line', 'stacked_bar', 'donut', 'number'] as const).flatMap((v) => [
      framed('query', v, 1),
      framed('query', v, 5),
      framed('account_balances', v),
    ]);
    for (const { sizes } of all.map(cardFrame)) {
      expect(sizes.min.w).toBeLessThanOrEqual(sizes.initial.w);
      expect(sizes.min.h).toBeLessThanOrEqual(sizes.initial.h);
      expect(sizes.min.w).toBeLessThanOrEqual(4);
    }
  });

  it('hints at the mark the card will draw before its query has run', () => {
    const before = (source: ReportSource, visualisation: Visualisation) =>
      cardFrame({ source, visualisation, query: { rows: null }, data: null }).placeholder;

    expect(before('query', 'number')).toBe('number');
    expect(before('account_balances', 'table')).toBe('ticks');
    expect(before('query', 'donut')).toBe('ring');
    expect(before('query', 'table')).toBe('grid');
    expect(before('query', 'line')).toBe('bars');
    expect(before('query', 'stacked_bar')).toBe('bars');
  });

  it('hints at two areas for a line whose columns are income and expense', () => {
    const before = (visualisation: Visualisation, columns: ReportAxis | null) =>
      cardFrame({ source: 'query', visualisation, query: { rows: 'month', columns }, data: null })
        .placeholder;

    expect(before('line', 'categoryGroupType')).toBe('areas');
    // A bars flow is drawn as grouped bars, hinted at by bars; any other line keeps its bars.
    expect(before('stacked_bar', 'categoryGroupType')).toBe('bars');
    expect(before('line', 'category')).toBe('bars');
    expect(before('line', null)).toBe('bars');
  });
});

describe('readCard: periods', () => {
  it('names the leading Category, then the heaviest and lightest months of spending', () => {
    const reading = read(spending);

    expect(reading.lead).toEqual({
      headline: 'Rent leads',
      detail: 'CHF -6000',
      href: 'column:Home › Rent',
    });
    expect(reading.facts).toEqual([
      { label: 'Heaviest month: Feb', value: 'CHF -3400', href: 'row:Feb' },
      { label: 'Lightest month: Mar', value: 'CHF -2400', href: 'row:Mar' },
      // Without Drill-downs (the fixture has none), an average has nowhere to open.
      { label: 'Monthly average', value: 'CHF -2800', href: null },
    ]);
  });

  it('opens the monthly average on the whole range, as an average per month', () => {
    const monthly = drillable(
      source(['2025-01', '2025-02', '2025-03'], ['Rent'], [[-500_00], [-900_00], [-701_00]]),
      'month',
      'category',
    );

    const average = read(spec({ data: monthly })).facts.at(-1)!;

    expect(average.value).toBe('CHF -700.33');
    expect(drillOf(average.href)).toMatchObject({
      cell: { page: 1 },
      measure: 'average',
      per: 'month',
    });
  });

  it('leaves a running period out of the average, opening the complete periods only', () => {
    const toDate = drillable(
      source(['2025-01', '2025-02', '2025-03'], ['Rent'], [[-500_00], [-900_00], [-100_00]], {
        lastIsPartial: true,
      }),
      'month',
      'category',
    );

    const average = read(spec({ data: toDate })).facts.at(-1)!;

    expect(average.value).toBe('CHF -700');
    expect(drillOf(average.href)).toMatchObject({
      cell: { row: { except: ['2025-03'] } },
      measure: 'average',
      per: 'month',
    });
  });

  it('reads no average, "—" without a link, for a Card with only a running period', () => {
    const running = drillable(
      source(['2025-03'], ['Rent'], [[-100_00]], { lastIsPartial: true }),
      'month',
      'category',
    );

    const average = read(spec({ data: running })).facts.at(-1)!;

    expect(average).toMatchObject({ label: 'Monthly average', value: '—', href: null });
  });

  it('rounds the average half away from zero, as the Drill-down does', () => {
    // -5 over 2 months is -2.5: the engine's average is -3.
    const odd = spec({ data: source(['2025-01', '2025-02'], ['Net'], [[-2], [-3]]) });

    expect(readCard(odd, String).facts.at(-1)?.value).toBe('-3');
  });

  it('rounds the monthly average to whole minor units, as the formatter requires', () => {
    const odd = spec({ data: source(['Jan', 'Feb', 'Mar'], ['Net'], [[100], [100], [101]]) });

    expect(readCard(odd, String).facts.at(-1)).toMatchObject({
      label: 'Monthly average',
      value: '100',
    });
  });

  it('calls the months of a net flow its best and weakest, drawn as bars', () => {
    const netFlow = spec({
      data: source(['Jan', 'Feb'], ['Net'], [[400_00], [100_00]], { lastIsPartial: true }),
    });

    const reading = read(netFlow);

    expect(reading.lead).toEqual({
      headline: 'Best net month: Jan',
      detail: 'CHF 400',
      href: 'row:Jan',
    });
    expect(reading.facts[0]).toEqual({
      label: 'Weakest month: Feb to date',
      value: 'CHF 100',
      href: 'row:Feb',
    });
    expect(reading.mark).toEqual({
      type: 'bars',
      periods: [
        {
          label: 'Jan',
          key: 'Jan',
          value: 400_00,
          href: 'row:Jan',
          isPartial: false,
          isRunning: false,
        },
        {
          label: 'Feb',
          key: 'Feb',
          value: 100_00,
          href: 'row:Feb',
          isPartial: true,
          isRunning: true,
        },
      ],
    });
  });

  it('leaves months without any spending out of the lightest month', () => {
    const quiet = spec({
      visualisation: 'stacked_bar',
      data: source(['Jan', 'Feb', 'Mar'], ['Rent'], [[0], [-500_00], [-300_00]]),
    });

    expect(read(quiet).facts[0]).toMatchObject({ label: 'Lightest month: Mar', value: 'CHF -300' });
  });

  it('speaks of years when the Card rows are years', () => {
    const yearly = spec({
      visualisation: 'stacked_bar',
      data: source(['2023', '2024', '2025'], ['Rent'], [[-500_00], [-900_00], [-700_00]]),
    });

    const reading = read(yearly);

    expect(reading.lead).toMatchObject({ headline: 'Heaviest year: 2024', detail: 'CHF -900' });
    expect(reading.facts).toMatchObject([
      { label: 'Lightest year: 2023', value: 'CHF -500' },
      { label: 'Yearly average', value: 'CHF -700' },
    ]);
  });

  it('speaks of quarters when the Card rows are quarters', () => {
    const quarterly = spec({
      data: source(['2025-Q1', '2025-Q2'], ['Net'], [[400_00], [100_00]]),
    });

    const reading = read(quarterly);

    expect(reading.lead).toMatchObject({
      headline: 'Best net quarter: 2025-Q1',
      detail: 'CHF 400',
    });
    expect(reading.facts).toMatchObject([
      { label: 'Weakest quarter: 2025-Q2', value: 'CHF 100' },
      { label: 'Quarterly average', value: 'CHF 250' },
    ]);
  });
});

describe('readCard: parts', () => {
  it("lists a ranking card's Categories by money over the period, largest first", () => {
    const { mark } = read(spending);

    expect(mark).toMatchObject({
      type: 'ticks',
      items: [
        { title: 'Rent', detail: 'Home · CHF -6000', href: 'column:Home › Rent' },
        { title: 'Groceries', detail: 'Living · CHF -1300', href: 'column:Living › Groceries' },
        { title: 'Travel', detail: 'Leisure · CHF -1100', href: 'column:Leisure › Travel' },
      ],
    });
  });

  it('lists at most six parts, the folded "Other" opening every column but the ranked ones', () => {
    const columns = Array.from({ length: 9 }, (_, index) => `C${index}`);
    // The last columns are the largest, so "Other" (C7 and C8 folded) leads.
    const data = drillable(
      source(['2025-01'], columns, [columns.map((_, index) => -(index + 1) * 100)]),
      'month',
      'category',
    );

    const { mark } = read(spec({ visualisation: 'stacked_bar', data }));
    if (mark.type !== 'ticks') throw new Error(`expected ticks, got ${mark.type}`);

    expect(mark.items).toHaveLength(6);
    expect(mark.items[0]).toMatchObject({ title: 'Other', detail: 'CHF -17' });
    expect(drillOf(mark.items[0]!.href).cell).toEqual({
      column: { except: columns.slice(0, 7) },
      page: 1,
    });
  });

  it('says how much of the whole sits in the largest part, and gives each part its share', () => {
    const reading = read(balances);

    expect(reading.lead).toMatchObject({
      headline: '60% sits in UBS · Savings',
      detail: 'CHF 6000 of CHF 10000',
    });
    if (reading.mark.type !== 'ticks') throw new Error(`expected ticks, got ${reading.mark.type}`);
    expect(reading.mark.items.map(({ title, share }) => [title, share])).toEqual([
      ['UBS · Savings', 0.6],
      ['UBS · Current', 0.3],
      ['BCGE · Pillar 3a', 0.1],
    ]);
    expect(reading.mark.items[0]).toMatchObject({ detail: 'CHF 6000', href: 'row:UBS · Savings' });
  });

  it('names the largest row of a table mixing money in and out, with no share of its net', () => {
    const data = source(
      ['Income', 'Expense'],
      ['Jan', 'Feb'],
      [
        [500_00, 400_00],
        [-300_00, -200_00],
      ],
    );

    expect(read(spec({ visualisation: 'table', data })).lead).toEqual({
      headline: 'Income leads',
      detail: 'CHF 900',
      href: 'row:Income',
    });
  });

  it('draws a donut as a ring and a table as a heatmap, both from the data', () => {
    const data = spending.data!;

    expect(read(spec({ visualisation: 'donut', data })).mark).toEqual({ type: 'ring', data });
    expect(read(spec({ visualisation: 'table', data })).mark).toEqual({ type: 'grid', data });
  });
});

describe('readCard: a number, no data and no rows', () => {
  it('draws a number Card as its total, with nothing else to say', () => {
    const reading = read(spec({ visualisation: 'number', data: spending.data }));

    expect(reading).toMatchObject({
      lead: null,
      facts: [],
      mark: { type: 'number', total: -8400_00, href: 'total' },
    });
  });

  it('says and draws nothing when its query gave no data', () => {
    expect(read(spec({ data: null }))).toEqual({
      kind: 'trend',
      lead: null,
      facts: [],
      mark: { type: 'none' },
      flow: null,
    });
  });

  it('says there is no data yet when the date range has no rows, without an empty chart', () => {
    const reading = read(spec({ data: source([], ['Net'], []) }));

    expect(reading).toMatchObject({
      lead: null,
      facts: [],
      mark: { type: 'empty', sentence: 'No data in this date range yet.' },
    });
  });

  it('says no Account matches when a balances Card has no Account to show', () => {
    const reading = read({ ...balances, data: source([], ['Balance'], []) });

    expect(reading).toMatchObject({
      kind: 'share',
      lead: null,
      facts: [],
      mark: { type: 'emptyChart', sentence: "No Account matches this Card's filters." },
    });
  });
});

describe('latestFullIndex', () => {
  it('is the last row that is not partial, or -1 when every row is', () => {
    expect(latestFullIndex([header('Jan'), header('Feb'), header('Mar', true)])).toBe(1);
    expect(latestFullIndex([header('Mar', true)])).toBe(-1);
  });
});

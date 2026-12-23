import { describe, expect, test } from 'vitest';
import type { Tag, TagTotal } from '@/server/services/tags';
import { layoutTimeline, MIN_COLUMNS, monthAt, orderByLatest } from './timeline';

const tag = (name: string): Tag => ({ id: name, name, transactionCount: 1 });

/** A Tag's total over the months from `from` ("2024-11") on, one net each. */
function total(tagId: string, from: string, nets: number[]): [string, TagTotal] {
  const [year, month] = from.split('-').map(Number) as [number, number];
  const intervals = nets.map((valueMinor, i) => {
    const key = new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7);
    return {
      key,
      label: key,
      from: `${key}-01`,
      to: `${key}-28`,
      valueMinor,
      isPartial: false,
      isToDate: false,
    };
  });
  const isIdle = nets.every((net) => net === 0);
  return [
    tagId,
    {
      tagId,
      totalMinor: isIdle ? null : nets.reduce((sum, net) => sum + net, 0),
      transactionCount: isIdle ? 0 : 1,
      intervals,
    },
  ];
}

describe('layoutTimeline', () => {
  test('runs from the first counted month of any Tag to the last', () => {
    const totals = new Map([
      total('Trip', '2024-10', [0, 0, -500, 0, 0]),
      total('Works', '2024-10', [0, -100, 0, 0, 0]),
    ]);
    const { months } = layoutTimeline([tag('Trip')], totals);
    expect(months.map(({ key }) => key)).toEqual(['2024-11', '2024-12']);
  });

  test('places a lane’s bars by month, money out above zero and money in below, on its own scale', () => {
    const totals = new Map([
      total('Trip', '2024-11', [-300, 0, 100]),
      total('Works', '2024-11', [-90000, 0, 0]),
    ]);
    const [trip] = layoutTimeline([tag('Trip'), tag('Works')], totals).lanes;
    expect(trip).toMatchObject({ id: 'Trip', totalMinor: -200, zero: 75 });
    expect(trip!.bars).toEqual([
      { key: '2024-11', column: 0, valueMinor: -300, height: 75 },
      { key: '2025-01', column: 2, valueMinor: 100, height: 25 },
    ]);
  });

  test('keeps a Tag with nothing counted as an empty lane', () => {
    const totals = new Map([
      total('Idle', '2024-11', [0, 0]),
      total('Trip', '2024-11', [-300, -10]),
    ]);
    const [idle] = layoutTimeline([tag('Idle')], totals).lanes;
    expect(idle).toMatchObject({ totalMinor: null, bars: [] });
  });

  test('has no months when no Tag has anything counted', () => {
    const totals = new Map([total('Idle', '2024-11', [0, 0])]);
    expect(layoutTimeline([tag('Idle')], totals)).toMatchObject({ months: [], ticks: [] });
  });

  test('gives a short stretch the columns of a year, so its bars stay slim', () => {
    const short = new Map([total('Trip', '2024-11', [-300, -10])]);
    expect(layoutTimeline([tag('Trip')], short).columns).toBe(MIN_COLUMNS);
    const long = new Map([total('Trip', '2023-01', Array<number>(30).fill(-1))]);
    expect(layoutTimeline([tag('Trip')], long).columns).toBe(30);
  });

  test('names every third month of a short stretch, and the years of a long one', () => {
    const short = new Map([total('Trip', '2024-11', [-1, -1, -1, -1])]);
    expect(layoutTimeline([], short).ticks).toEqual([
      { column: 0, periodKey: '2024-11' },
      { column: 3, periodKey: '2025-02' },
    ]);
    const long = new Map([total('Trip', '2023-11', Array<number>(16).fill(-1))]);
    expect(layoutTimeline([], long).ticks).toEqual([
      { column: 2, periodKey: '2024' },
      { column: 14, periodKey: '2025' },
    ]);
  });

  test('skips years rather than crowd a very long stretch', () => {
    const totals = new Map([total('Trip', '2000-01', Array<number>(240).fill(-1))]);
    const { ticks } = layoutTimeline([], totals);
    expect(ticks.length).toBeLessThanOrEqual(8);
    expect(ticks[1]!.periodKey).toBe('2003');
  });
});

describe('orderByLatest', () => {
  test('puts the Tag last booked first, ties A-Z, the ones with nothing at the end', () => {
    const totals = new Map([
      total('Aaa idle', '2025-01', [0, 0, 0]),
      total('Bbb old', '2025-01', [-1, 0, 0]),
      total('Ccc new', '2025-01', [0, 0, -1]),
      total('Ddd new', '2025-01', [-5, 0, 3]),
    ]);
    const tags = [...totals.keys()].map(tag);
    expect(orderByLatest(tags, totals).map(({ name }) => name)).toEqual([
      'Ccc new',
      'Ddd new',
      'Bbb old',
      'Aaa idle',
    ]);
  });
});

describe('monthAt', () => {
  const months = [{ key: '2024-11' }, { key: '2024-12' }];

  test('reads the month under a place on the track', () => {
    expect(monthAt(months, 4, 0.1)?.key).toBe('2024-11');
    expect(monthAt(months, 4, 0.3)?.key).toBe('2024-12');
  });

  test('reads none past the last month or off the track', () => {
    expect(monthAt(months, 4, 0.6)).toBeUndefined();
    expect(monthAt(months, 4, -0.1)).toBeUndefined();
  });
});

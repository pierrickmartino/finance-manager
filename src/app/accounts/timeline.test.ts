import { describe, expect, test } from 'vitest';
import {
  datePositions,
  groupLines,
  indexOfDate,
  isFolded,
  nearestIndex,
  stackOf,
  timelineDates,
  totalOn,
  withoutEmptyStart,
  yearBefore,
  type LinePoint,
  type TimelineLine,
} from './timeline';

const TODAY = '2026-12-23';

const chf = (minor: number): LinePoint => ({ minor, chfMinor: minor });

function line(points: (LinePoint | null)[], rest: Partial<TimelineLine> = {}): TimelineLine {
  return {
    id: 'a1',
    type: 'account',
    name: 'Current',
    group: 'BCGE',
    logoUrl: null,
    kind: 'Current',
    currency: 'CHF',
    href: '/accounts/a1',
    importHref: null,
    isArchived: false,
    isDormant: false,
    hasMismatch: false,
    points,
    ...rest,
  };
}

describe('timelineDates', () => {
  test('is three years of month ends, then today', () => {
    const dates = timelineDates(TODAY, TODAY, null);
    expect(dates).toHaveLength(37);
    expect(dates[0]).toBe('2023-12-31');
    expect(dates.slice(-2)).toEqual(['2026-11-30', TODAY]);
  });

  test('holds the picked dates themselves, in order', () => {
    const dates = timelineDates(TODAY, '2026-03-14', '2025-08-02');
    expect(dates).toContain('2026-03-14');
    expect(dates).toContain('2025-08-02');
    expect(dates).toEqual([...dates].sort());
  });

  test('counts today once on a month end', () => {
    const dates = timelineDates('2026-11-30', '2026-11-30', null);
    expect(dates.slice(-2)).toEqual(['2026-10-31', '2026-11-30']);
  });

  test('reaches a year before an older date', () => {
    expect(timelineDates(TODAY, '2021-06-15', null)[0]).toBe('2020-06-30');
  });

  test('does not fill the way back to a date from long ago', () => {
    const dates = timelineDates(TODAY, '0050-01-15', null);
    expect(dates.slice(0, 2)).toEqual(['0049-01-31', '0050-01-15']);
    expect(dates.length).toBeLessThan(200);
  });
});

test('yearBefore is the month end a year back, through a leap day', () => {
  expect(yearBefore(TODAY)).toBe('2025-12-31');
  expect(yearBefore('2025-02-28')).toBe('2024-02-29');
});

test('indexOfDate finds the date, else the latest before it, else the first', () => {
  const dates = ['2026-01-31', '2026-02-28', '2026-03-31'];
  expect(indexOfDate(dates, '2026-02-28')).toBe(1);
  expect(indexOfDate(dates, '2026-03-05')).toBe(1);
  expect(indexOfDate(dates, '2020-01-01')).toBe(0);
});

test('dates stand by time, and a place picks the nearest', () => {
  const positions = datePositions(['2026-01-01', '2026-01-02', '2026-01-05']);
  expect(positions).toEqual([0, 0.25, 1]);
  expect(nearestIndex(positions, 0.2)).toBe(1);
  expect(nearestIndex(positions, 0.9)).toBe(2);
  expect(datePositions(['2026-01-01'])).toEqual([0]);
});

describe('withoutEmptyStart', () => {
  const dates = ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'];

  test('drops the dates before anything was held, but one', () => {
    const lines = [line([null, chf(0), chf(0), chf(5)])];
    const trimmed = withoutEmptyStart({ dates, lines }, ['2026-04-30']);
    expect(trimmed.dates).toEqual(['2026-03-31', '2026-04-30']);
    expect(trimmed.lines[0]!.points).toEqual([chf(0), chf(5)]);
  });

  test('keeps a picked date', () => {
    const lines = [line([null, null, null, chf(5)])];
    expect(withoutEmptyStart({ dates, lines }, ['2026-02-28']).dates[0]).toBe('2026-02-28');
  });

  test('keeps two dates when nothing was ever held', () => {
    expect(withoutEmptyStart({ dates, lines: [] }, ['2026-04-30']).dates).toHaveLength(2);
  });
});

describe('totalOn', () => {
  test('sums in CHF, a loan counting against it', () => {
    expect(totalOn([line([chf(500)]), line([chf(-200)])], 0)).toEqual({
      amountMinor: 300,
      counted: 2,
      isPartial: false,
    });
  });

  test('leaves out a balance with no FX rate, and says so', () => {
    const euros = line([{ minor: 100, chfMinor: null }], { currency: 'EUR' });
    expect(totalOn([line([chf(500)]), euros], 0)).toEqual({
      amountMinor: 500,
      counted: 1,
      isPartial: true,
    });
  });

  test('counts nothing for a line not open yet', () => {
    expect(totalOn([line([null])], 0)).toEqual({ amountMinor: 0, counted: 0, isPartial: false });
  });

  test('counts an archived Account only while it holds money', () => {
    const archived = line([chf(700), chf(0)], { isArchived: true });
    expect(isFolded(archived, 0)).toBe(false);
    expect(totalOn([archived], 0).counted).toBe(1);
    expect(isFolded(archived, 1)).toBe(true);
    expect(totalOn([archived], 1).counted).toBe(0);
  });
});

describe('stackOf', () => {
  const groups = groupLines([
    line([chf(100), chf(200)], { group: 'BCGE' }),
    line([chf(-50), chf(-40)], { group: 'BCGE' }),
    line([null, chf(30)], { group: 'UBS' }),
  ]);

  test('piles what is owned up and what is owed down, the net between', () => {
    const { bands, net, high, low } = stackOf(groups, 2);
    expect(bands).toEqual([
      { group: 'BCGE', side: 'owned', inner: [0, 0], outer: [100, 200] },
      { group: 'BCGE', side: 'owed', inner: [0, 0], outer: [-50, -40] },
      { group: 'UBS', side: 'owned', inner: [100, 200], outer: [100, 230] },
      { group: 'UBS', side: 'owed', inner: [-50, -40], outer: [-50, -40] },
    ]);
    expect(net).toEqual([50, 190]);
    expect([high, low]).toEqual([230, -50]);
  });

  test('keeps a hidden group at no height', () => {
    const { bands, net } = stackOf(groups, 2, (group) => group.name === 'BCGE');
    expect(bands).toHaveLength(4);
    expect(net).toEqual([0, 30]);
  });
});

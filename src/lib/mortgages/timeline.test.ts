import { describe, expect, test } from 'vitest';
import {
  axisPercent,
  maturityLabelSide,
  nextMaturity,
  timelineAxis,
  trancheSpan,
  yearTicks,
  type TimelineAxis,
} from './timeline';

const TODAY = '2026-12-15';

const tranche = (
  startDate: string,
  maturityDate: string | null,
  isClosed = false,
): { startDate: string; maturityDate: string | null; isClosed: boolean } => ({
  startDate,
  maturityDate,
  isClosed,
});

describe('timelineAxis', () => {
  test('runs from the earliest start to the latest Maturity date, padded on both sides', () => {
    const axis = timelineAxis(
      [tranche('2019-04-01', '2029-03-31'), tranche('2022-07-01', '2027-06-30')],
      TODAY,
    );

    expect(axisPercent(axis, '2019-04-01')).toBeGreaterThan(0);
    expect(axisPercent(axis, '2019-04-01')).toBeLessThan(5);
    expect(axisPercent(axis, '2029-03-31')).toBeGreaterThan(95);
    expect(axisPercent(axis, '2029-03-31')).toBeLessThan(100);
  });

  test('reaches past today by two years for a Tranche with no Maturity date', () => {
    const axis = timelineAxis([tranche('2022-07-01', null)], TODAY);

    expect(axisPercent(axis, '2028-12-14')).toBeLessThan(100);
    expect(axisPercent(axis, '2029-06-01')).toBe(100);
  });

  test('reaches two years past the start of a SARON Tranche that starts after today', () => {
    const axis = timelineAxis([tranche('2030-01-01', null)], TODAY);
    const span = trancheSpan(axis, tranche('2030-01-01', null), TODAY);

    expect(axisPercent(axis, '2031-12-31')).toBeLessThan(100);
    expect(span.leftPercent).toBeLessThan(80);
    expect(span.widthPercent).toBeGreaterThan(15);
    expect(span.elapsedPercent).toBe(0);
  });

  test('always shows today, even when every Tranche ended before it', () => {
    const axis = timelineAxis([tranche('2010-01-01', '2015-01-01', true)], TODAY);

    expect(axisPercent(axis, TODAY)).toBeLessThan(100);
  });

  test('spans a year from today with no Tranche at all', () => {
    const axis = timelineAxis([], TODAY);

    expect(axisPercent(axis, TODAY)).toBeLessThan(5);
    expect(axisPercent(axis, '2027-12-15')).toBeGreaterThan(95);
  });
});

describe('axisPercent', () => {
  const axis: TimelineAxis = { startDay: 0, endDay: 100 };

  test('clamps dates outside the axis to its ends', () => {
    expect(axisPercent(axis, '1960-01-01')).toBe(0);
    expect(axisPercent(axis, '2200-01-01')).toBe(100);
  });
});

describe('yearTicks', () => {
  test('marks every year on a short axis', () => {
    const axis = timelineAxis([tranche('2022-07-01', '2027-06-30')], TODAY);

    expect(yearTicks(axis)).toEqual([2023, 2024, 2025, 2026, 2027]);
  });

  test('thins the years out on a long axis, keeping at most eight', () => {
    const axis = timelineAxis([tranche('2005-01-01', '2035-01-01')], TODAY);
    const ticks = yearTicks(axis);

    expect(ticks.length).toBeLessThanOrEqual(8);
    expect(ticks.every((year) => year % 5 === 0)).toBe(true);
  });
});

describe('trancheSpan', () => {
  test('places the bar from start to Maturity date, filled up to today', () => {
    const axis: TimelineAxis = timelineAxis([tranche('2020-01-01', '2030-01-01')], TODAY);
    const span = trancheSpan(axis, tranche('2020-01-01', '2030-01-01'), TODAY);

    expect(span.leftPercent).toBeCloseTo(axisPercent(axis, '2020-01-01'));
    expect(span.leftPercent + span.widthPercent).toBeCloseTo(axisPercent(axis, '2030-01-01'));
    expect(span.elapsedPercent).toBeGreaterThan(69);
    expect(span.elapsedPercent).toBeLessThan(70);
    expect(span.isOpenEnded).toBe(false);
  });

  test('runs a Tranche with no Maturity date to the end of the axis, open-ended', () => {
    const axis = timelineAxis([tranche('2022-07-01', null)], TODAY);
    const span = trancheSpan(axis, tranche('2022-07-01', null), TODAY);

    expect(span.leftPercent + span.widthPercent).toBeCloseTo(100);
    expect(span.isOpenEnded).toBe(true);
  });

  test('fills a matured Tranche whole, and a future one not at all', () => {
    const axis = timelineAxis(
      [tranche('2015-01-01', '2020-01-01'), tranche('2027-01-01', '2032-01-01')],
      TODAY,
    );

    expect(trancheSpan(axis, tranche('2015-01-01', '2020-01-01'), TODAY).elapsedPercent).toBe(100);
    expect(trancheSpan(axis, tranche('2027-01-01', '2032-01-01'), TODAY).elapsedPercent).toBe(0);
  });
});

describe('nextMaturity', () => {
  test('is the open Tranche maturing soonest after today', () => {
    const soon = tranche('2019-04-01', '2027-06-30');
    const later = tranche('2019-04-01', '2029-03-31');

    expect(nextMaturity([later, soon, tranche('2022-07-01', null)], TODAY)).toBe(soon);
  });

  test('skips closed and matured Tranches', () => {
    const closed = tranche('2019-04-01', '2027-01-31', true);
    const matured = tranche('2016-01-01', '2026-01-01');
    const open = tranche('2020-01-01', '2030-01-01');

    expect(nextMaturity([closed, matured, open], TODAY)).toBe(open);
  });

  test('is null when no open Tranche has a Maturity date ahead', () => {
    expect(nextMaturity([tranche('2022-07-01', null)], TODAY)).toBeNull();
  });
});

describe('maturityLabelSide', () => {
  test('puts the label before the end of a bar that ends past the middle', () => {
    expect(maturityLabelSide({ leftPercent: 10, widthPercent: 80 })).toBe('before');
  });

  test('puts the label after the end of a bar that ends early, so it stays on the axis', () => {
    // A 2020–2021 Tranche beside a 2020–2040 one ends at about 7% of the axis.
    expect(maturityLabelSide({ leftPercent: 2, widthPercent: 5 })).toBe('after');
  });
});

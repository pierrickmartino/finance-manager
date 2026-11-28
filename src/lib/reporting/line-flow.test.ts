import { describe, expect, it } from 'vitest';
import { flowSeriesAt, type FlowPoint } from './line-flow';
import { scaleOf } from './net-worth-chart';

function point(income: number, expense: number): FlowPoint {
  return {
    label: 'March 2026',
    key: '2026-03',
    isPartial: false,
    income,
    expense,
    href: 'both',
    incomeHref: 'income',
    expenseHref: 'expense',
  };
}

// From 0 at the plot's foot to 300 at its top: 100 sits two thirds of the way down.
const scale = scaleOf(2, [0, 300]);

describe('flowSeriesAt', () => {
  it('reads the higher series between the two lines, where only its area remains', () => {
    expect(flowSeriesAt(50, point(300, 100), scale)).toBe('income');
    expect(flowSeriesAt(50, point(100, 300), scale)).toBe('expense');
  });

  it('reads the lower series below its own line, where its area is in front', () => {
    expect(flowSeriesAt(80, point(300, 100), scale)).toBe('expense');
    expect(flowSeriesAt(80, point(100, 300), scale)).toBe('income');
  });

  it('reads the higher series above both lines, as the nearer area', () => {
    expect(flowSeriesAt(0, point(250, 100), scale)).toBe('income');
  });

  it('reads the higher series on the lower line itself', () => {
    expect(flowSeriesAt(100 - (100 / 300) * 100, point(300, 100), scale)).toBe('income');
  });

  it('reads income above level lines and expense below them', () => {
    expect(flowSeriesAt(90, point(200, 200), scale)).toBe('expense');
    expect(flowSeriesAt(10, point(200, 200), scale)).toBe('income');
  });
});

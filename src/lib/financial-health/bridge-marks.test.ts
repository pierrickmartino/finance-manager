import { describe, expect, it } from 'vitest';
import { bridgeMarks } from './bridge-marks';
import { NET_WORTH_STEPS, type NetWorthBridge } from './wealth';

/** A bridge opening at `opening`, moved by each of the four steps in turn. */
function bridge(opening: number, amounts: readonly number[]): NetWorthBridge {
  const closing = amounts.reduce((sum, amount) => sum + amount, opening);
  return {
    opening: { date: '2025-02-19', amount: opening, href: '/' },
    steps: NET_WORTH_STEPS.map((step, index) => ({ ...step, amount: amounts[index]!, href: '/' })),
    closing: { date: '2025-05-20', amount: closing, href: '/' },
  };
}

describe('bridgeMarks', () => {
  it('draws each step from where the one before it ended, over the range they cover', () => {
    // 100, 150, 130, 130, 200.
    expect(bridgeMarks(bridge(100, [50, -20, 0, 70]))).toEqual({
      opening: 0,
      steps: [
        { start: 0, width: 0.5 },
        { start: 0.3, width: 0.2 },
        { start: 0.3, width: 0 },
        { start: 0.3, width: 0.7 },
      ],
      closing: 1,
    });
  });

  it('crosses zero as any other amount', () => {
    expect(bridgeMarks(bridge(-50, [100, 0, 0, 0]))).toMatchObject({
      opening: 0,
      steps: [{ start: 0, width: 1 }, {}, {}, {}],
      closing: 1,
    });
  });

  it('stands in the middle when nothing moved', () => {
    expect(bridgeMarks(bridge(100, [0, 0, 0, 0]))).toMatchObject({ opening: 0.5, closing: 0.5 });
  });
});

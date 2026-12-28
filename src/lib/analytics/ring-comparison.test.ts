import { describe, expect, it } from 'vitest';
import type { AmountChange, GoneChange, RingChanges } from './cards';
import { earlierRing } from './ring-comparison';

const TURN = Math.PI * 2;

const change = (amount: number): AmountChange => ({ amount, percent: null, isGood: null });

const gonePart = (label: string, earlier: number): GoneChange => ({
  key: label,
  label,
  isUnclassified: false,
  change: change(-earlier),
});

function changesOf(parts: Record<string, number>, gone: GoneChange[] = []): RingChanges {
  return {
    period: { from: '2026-01-01', to: '2026-01-31' },
    total: { ...change(0), direction: 'flat', label: '', href: '' },
    parts: Object.fromEntries(
      Object.entries(parts).map(([label, amount]) => [label, change(amount)]),
    ),
    gone: {
      parts: gone,
      change: change(gone.reduce((sum, part) => sum + part.change.amount, 0)),
    },
    leftOut: change(0),
  };
}

describe('earlierRing', () => {
  it('works each part’s earlier amount and share back from its change', () => {
    const now = [
      { label: 'Rent', value: 300 },
      { label: 'Car', value: 100 },
    ];

    const ring = earlierRing(now, changesOf({ Rent: 0, Car: -200 }));

    expect(ring.total).toBe(600);
    expect(ring.parts.map(({ value, share }) => [value, share])).toEqual([
      [300, 0.5],
      [300, 0.5],
    ]);
  });

  it('keeps the order of the parts now, each starting where the last ends, to a whole turn', () => {
    const now = [
      { label: 'Rent', value: 100 },
      { label: 'Car', value: 50 },
    ];

    const { parts } = earlierRing(now, changesOf({ Rent: 0, Car: -250 }));

    expect(parts[0]!.start).toBe(0);
    expect(parts[1]!.start).toBeCloseTo(parts[0]!.end);
    expect(parts[1]!.end).toBeCloseTo(TURN);
  });

  it('closes the ring with what has nothing now, together', () => {
    const now = [{ label: 'Rent', value: 100 }];

    const ring = earlierRing(
      now,
      changesOf({ Rent: 0 }, [gonePart('Travel', 250), gonePart('Gifts', 50)]),
    );

    expect(ring.total).toBe(400);
    expect(ring.gone).toMatchObject({ value: 300, share: 0.75 });
    expect(ring.gone!.end).toBeCloseTo(TURN);
  });

  it('has no gone part when everything then still has money now', () => {
    expect(earlierRing([{ label: 'Rent', value: 100 }], changesOf({ Rent: 10 })).gone).toBeNull();
  });

  it('gives a part that is new an empty stretch', () => {
    const now = [
      { label: 'Rent', value: 100 },
      { label: 'Clothing', value: 40 },
    ];

    const { parts } = earlierRing(now, changesOf({ Rent: 0, Clothing: 40 }));

    expect(parts[1]).toMatchObject({ value: 0, share: 0, isCounter: false });
    expect(parts[1]!.start).toBe(parts[1]!.end);
  });

  it('sizes a part against the total by its magnitude, and marks it as a counter part', () => {
    const now = [
      { label: 'Rent', value: 300 },
      { label: 'Repairs', value: 20 },
    ];

    const { parts } = earlierRing(now, changesOf({ Rent: 0, Repairs: 120 }));

    expect(parts[1]).toMatchObject({ value: -100, share: 0.25, isCounter: true });
    expect(parts[0]!.isCounter).toBe(false);
  });

  it('draws nothing when nothing was booked then', () => {
    const ring = earlierRing([{ label: 'Rent', value: 100 }], changesOf({ Rent: 100 }));

    expect(ring.total).toBe(0);
    expect(ring.parts[0]).toMatchObject({ value: 0, share: 0, start: 0, end: 0 });
  });
});

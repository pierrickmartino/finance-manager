import { describe, expect, it } from 'vitest';
import type { AmountChange, CapitalDirectionChanges, CapitalFlow, CapitalSeries } from './cards';
import { capitalRows } from './capital-rows';

const flow = (total: number): CapitalFlow => ({ total, share: 0.5, href: `/${total}`, cells: [] });
const change = (amount: number): AmountChange => ({ amount, percent: null, isGood: null });

const SECURITIES: CapitalSeries = {
  key: 'securities',
  label: 'Wealth › Securities',
  slot: 0,
  out: flow(45_000),
  in: flow(22_000),
};
const LOAN: CapitalSeries = {
  key: 'loan',
  label: 'Wealth › Loan',
  slot: 1,
  out: null,
  in: flow(4_000),
};

const OUT_CHANGES: CapitalDirectionChanges = {
  total: change(17_000),
  parts: { securities: change(21_000), loan: change(-4_000) },
  gone: {
    parts: [{ key: 'loan', label: 'Wealth › Loan', isUnclassified: false, change: change(-4_000) }],
    change: change(-4_000),
  },
};

describe('capitalRows', () => {
  it('lists only what moved in the direction, with no earlier amount when not compared', () => {
    const rows = capitalRows([SECURITIES, LOAN], 'out', undefined);

    expect(rows).toEqual([
      {
        key: 'securities',
        label: 'Wealth › Securities',
        slot: 0,
        now: SECURITIES.out,
        earlier: null,
      },
    ]);
  });

  it('works out what each Category moved then from its change', () => {
    const [securities] = capitalRows([SECURITIES], 'out', OUT_CHANGES);

    expect(securities!.earlier).toEqual({ value: 24_000, change: change(21_000) });
  });

  it('closes with what moved then and not now, once each, with no flow of its own', () => {
    const rows = capitalRows([SECURITIES, LOAN], 'out', OUT_CHANGES);

    expect(rows.map(({ key }) => key)).toEqual(['securities', 'loan']);
    expect(rows[1]).toMatchObject({
      slot: null,
      now: null,
      earlier: { value: 4_000, change: change(-4_000) },
    });
  });

  it("gives rows whose changes add up to the direction's", () => {
    const rows = capitalRows([SECURITIES, LOAN], 'out', OUT_CHANGES);

    const sum = rows.reduce((total, { earlier }) => total + earlier!.change.amount, 0);
    expect(sum).toBe(OUT_CHANGES.total.amount);
  });
});

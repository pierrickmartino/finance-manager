import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedLifePolicy, seedPensionAsset } from '@test/support/pension';
import { MONTHLY } from '@test/support/periods';
import type { Period } from '@/lib/analytics/period';
import { createRealEstate, recordValuation } from '../real-estate';
import type { ProfitAndLossRow } from './profit-and-loss';

/** Life policies count in Net worth (ADR-0048): Analytics' figures agree on them. */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

describe('Life policies in Net worth', () => {
  it('step the Key figure and its sparkline, which agree with the Account balances Card', async () => {
    fixToday('2025-05-20');
    const account = await seedAccount(t.ctx, 'Everyday');
    await seedClassified(t.ctx, account, [{ bookingDate: '2024-06-25', amountMinor: 120_000 }]);
    await seedLifePolicy(t.ctx, 'Free', false, [
      ['2025-03-01', 600_000],
      ['2025-05-15', 650_000],
    ]);

    const [netWorth] = (await loadSection(t.ctx, MONTHLY, 'keyFigures')).figures;
    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(netWorth!.value).toBe(770_000);
    expect(netWorth).toMatchObject({ hasLifePolicies: true, hasRealEstate: false });
    expect(card.net.total).toBe(770_000);
    const points = new Map(netWorth!.sparkline.map((point) => [point.label, point.value]));
    expect([points.get('Feb 2025'), points.get('Mar 2025')]).toEqual([120_000, 720_000]);
    expect(netWorth!.change).toMatchObject({ amount: 50_000, label: 'vs 30 Apr' });
  });

  it('are named by the Key figure while one held value within the Period, closed since or not', async () => {
    fixToday('2025-05-20');
    await seedEveryday();
    await seedLifePolicy(t.ctx, 'Closed in the Period', false, [
      ['2024-06-01', 500_000],
      ['2025-04-15', 0],
    ]);

    const [closedWithin] = (await loadSection(t.ctx, MONTHLY, 'keyFigures')).figures;
    // A Period starting after it was closed.
    fixToday('2027-05-20');
    const [closedBefore] = (await loadSection(t.ctx, MONTHLY, 'keyFigures')).figures;

    expect(closedWithin).toMatchObject({ hasLifePolicies: true, hasRealEstate: false });
    expect(closedBefore).toMatchObject({ hasLifePolicies: false, hasRealEstate: false });
  });

  it('keep the Profit and loss adding up to the change in Net worth, over each interval too', async () => {
    fixToday('2025-05-20');
    const account = await seedAccount(t.ctx, 'Everyday');
    await seedClassified(t.ctx, account, [
      { bookingDate: '2024-01-25', amountMinor: 10_000 },
      { bookingDate: '2025-02-25', amountMinor: 120_000 },
    ]);
    // A first value, a rise and a closing zero, all within the Period.
    await seedLifePolicy(t.ctx, 'Tied', true, [
      ['2025-01-15', 600_000],
      ['2025-03-31', 650_000],
      ['2025-04-10', 0],
    ]);
    await seedLifePolicy(t.ctx, 'Free', false, [['2025-03-01', 40_000]]);

    const { rows } = await loadSection(t.ctx, MONTHLY, 'profitAndLoss');

    const netWorth = rows.find((row) => row.id === 'netWorthChange')!;
    const flow = rows.findIndex((row) => row.id === 'netCashFlow');
    const bridge = rows.slice(flow, rows.indexOf(netWorth));
    expect(netWorth.value).toBe(160_000);
    expect(bridge.reduce((sum, row) => sum + row.value, 0)).toBe(160_000);
    // The closed policy leaves nothing, the other its first value; nothing is left unexplained.
    expect(bridge.map((row) => [row.id, row.value])).toEqual([
      ['netCashFlow', 120_000],
      ['valuationEffect', 40_000],
    ]);
    expect(netWorth.sparkline.length).toBeGreaterThan(1);
    netWorth.sparkline.forEach((point, index) => {
      const steps = bridge.map((row) => row.sparkline[index]!.value);
      expect(steps.reduce((sum, step) => sum + step, 0)).toBe(point.value);
    });
  });
});

/** From 1 April 2025: on 20 May, compared with the 50 days before it, 10 February to 31 March. */
const SINCE_APRIL: Period = { kind: 'custom', from: '2025-04-01' };

/** The Profit and loss for 1 April to 20 May 2025, compared with 10 February to 31 March. */
async function quarterRows(): Promise<readonly ProfitAndLossRow[]> {
  return (await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss')).rows;
}

const effectOf = (rows: readonly ProfitAndLossRow[]): ProfitAndLossRow | undefined =>
  rows.find((row) => row.id === 'valuationEffect');

async function seedHouse(valuations: readonly (readonly [string, number])[]): Promise<string> {
  const { id } = await createRealEstate(t.ctx, { name: 'House' });
  for (const [date, amountMinor] of valuations) {
    await recordValuation(t.ctx, id, { date, amountMinor });
  }
  return id;
}

/** An Account whose data reaches back past the Comparison period, moving in neither stretch. */
async function seedEveryday(): Promise<void> {
  const account = await seedAccount(t.ctx, 'Everyday');
  await seedClassified(t.ctx, account, [{ bookingDate: '2024-06-25', amountMinor: 10_000 }]);
}

describe('Life policies in the Valuation effect', () => {
  it('count over the Period, its Comparison period and each Interval, opening the Pension page', async () => {
    fixToday('2025-05-20');
    await seedEveryday();
    await seedLifePolicy(t.ctx, 'Free', false, [
      ['2024-06-01', 500_000],
      ['2025-03-01', 520_000],
      ['2025-04-15', 550_000],
      ['2025-05-10', 545_000],
    ]);

    const rows = await quarterRows();

    const effect = effectOf(rows)!;
    expect(effect).toMatchObject({
      value: 25_000,
      earlier: 20_000,
      href: '/accounts/pension',
      parts: [],
    });
    expect(effect.change).toMatchObject({
      amount: 5_000,
      isGood: null,
      href: '/accounts/pension',
    });
    expect(effect.sparkline.map((point) => point.value)).toEqual([30_000, -5_000]);
    expect(rows.find((row) => row.id === 'otherBalanceChanges')).toBeUndefined();
  });

  it('stand apart from Real Estate when both moved, each part opening its page', async () => {
    fixToday('2025-05-20');
    await seedEveryday();
    const houseId = await seedHouse([
      ['2024-06-01', 100_000_000],
      ['2025-04-15', 101_000_000],
    ]);
    await seedLifePolicy(t.ctx, 'Free', false, [
      ['2024-06-01', 500_000],
      ['2025-04-15', 450_000],
    ]);

    const effect = effectOf(await quarterRows())!;

    expect(effect.value).toBe(950_000);
    expect(effect.parts).toEqual([
      { label: 'Real Estate', value: 1_000_000, href: `/mortgages/real-estate/${houseId}` },
      { label: 'Life policies', value: -50_000, href: '/accounts/pension' },
    ]);
    // The amount holds both, so it opens the Accounts, which list both.
    expect(effect.href).toMatch(/^\/accounts(\?|$)/);
  });

  it('name what moved when the other kept its value', async () => {
    fixToday('2025-05-20');
    await seedEveryday();
    await seedHouse([['2024-06-01', 100_000_000]]);
    await seedLifePolicy(t.ctx, 'Free', false, [['2025-04-15', 450_000]]);

    const effect = effectOf(await quarterRows())!;

    expect(effect.value).toBe(450_000);
    expect(effect.parts).toEqual([
      { label: 'Life policies', value: 450_000, href: '/accounts/pension' },
    ]);
  });

  it('show the row at zero when a policy kept its value, and never for a Pension asset', async () => {
    fixToday('2025-05-20');
    await seedEveryday();
    await seedPensionAsset(t.ctx, 'Fund', [['2025-04-15', 9_000_000]]);

    const withAsset = await quarterRows();
    await seedLifePolicy(t.ctx, 'Free', false, [['2024-06-01', 450_000]]);
    const withPolicy = await quarterRows();

    expect(effectOf(withAsset)).toBeUndefined();
    expect(withAsset.find((row) => row.id === 'netWorthChange')?.value).toBe(0);
    expect(effectOf(withPolicy)).toMatchObject({ value: 0, earlier: 0, parts: [] });
  });
});

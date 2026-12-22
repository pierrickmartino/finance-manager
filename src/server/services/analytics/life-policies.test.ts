import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedLifePolicy } from '@test/support/pension';
import { MONTHLY } from '@test/support/periods';

/** Life policies count in Net worth (ADR-0047): Analytics' figures agree on them. */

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
    expect(netWorth.sparkline.length).toBeGreaterThan(1);
    netWorth.sparkline.forEach((point, index) => {
      const steps = bridge.map((row) => row.sparkline[index]!.value);
      expect(steps.reduce((sum, step) => sum + step, 0)).toBe(point.value);
    });
  });
});

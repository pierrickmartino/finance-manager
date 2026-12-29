import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, seedAccount } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { readHealth } from '@test/support/financial-health';
import { seedTransactions } from '@test/support/transactions';
import { presetPeriod } from '@/lib/analytics/period';
import { loadFinancialHealth } from '.';

/** Financial health's entry point: its Period, its dimensions and what it says with no data. */

const t = setupTestDatabase();

beforeEach(() => fixToday('2025-05-20'));
afterEach(() => {
  vi.useRealTimers();
});

const seedOn = async (bookingDate: string) =>
  seedTransactions(t.ctx.db, await seedAccount(t.ctx, 'UBS'), [{ bookingDate, amountMinor: 100 }]);

describe('loadFinancialHealth', () => {
  it('has nothing to work out with no Transactions', async () => {
    await seedAccount(t.ctx, 'UBS');

    const { health, today } = await loadFinancialHealth(t.ctx, presetPeriod('rolling-90-days'));

    expect(health).toBeNull();
    expect(today).toBe('2025-05-20');
  });

  it('cuts its Period to the first Transaction, as Analytics does', async () => {
    await seedOn('2025-04-01');

    const view = await loadFinancialHealth(t.ctx, presetPeriod('rolling-90-days'));
    await view.health;

    expect(view.reading).toMatchObject({ from: '2025-04-01', to: '2025-05-20' });
    expect(view.presetDates['rolling-90-days']).toBe('1 Apr – 20 May 2025');
  });

  it('leads Profitability with the Profit rate, and states its threshold version', async () => {
    await seedOn('2025-04-01');

    const { dimensions, thresholdsVersion } = await readHealth(t.ctx);

    expect(dimensions.find(({ id }) => id === 'profitability')).toMatchObject({
      label: 'Profitability',
      keyIndicatorId: 'profitRate',
      indicators: [
        { id: 'profit' },
        { id: 'profitRate' },
        { id: 'incomeToExpenseRatio' },
        { id: 'averageMonthlyProfit' },
        { id: 'profitableMonths' },
      ],
    });
    expect(thresholdsVersion).toBe(1);
  });

  it('gives its six dimensions in order', async () => {
    await seedOn('2025-04-01');

    const { dimensions } = await readHealth(t.ctx);

    expect(dimensions.map(({ label }) => label)).toEqual([
      'Profitability',
      'Liquidity and resilience',
      'Income stability',
      'Spending structure',
      'Debt and financing',
      'Wealth accumulation',
    ]);
  });
});

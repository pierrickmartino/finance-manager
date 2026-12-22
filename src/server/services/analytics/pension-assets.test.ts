import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedPensionAsset } from '@test/support/pension';
import { MONTHLY } from '@test/support/periods';

/** Pension assets stand beside Net worth (ADR-0048): Analytics' other figures never see them. */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

describe('A Pension asset', () => {
  it('changes neither Net worth, its trend, its Key figure nor the Profit and loss', async () => {
    fixToday('2025-03-20');
    const account = await seedAccount(t.ctx, 'Everyday');
    await seedClassified(t.ctx, account, [
      { bookingDate: '2025-01-25', amountMinor: 120_000 },
      { bookingDate: '2025-03-05', amountMinor: -20_000 },
    ]);
    const read = async () => ({
      keyFigures: await loadSection(t.ctx, MONTHLY, 'keyFigures'),
      profitAndLoss: await loadSection(t.ctx, MONTHLY, 'profitAndLoss'),
      net: (await loadSection(t.ctx, MONTHLY, 'accountBalances')).net,
    });
    const before = await read();

    await seedPensionAsset(t.ctx, 'Fund', [
      ['2024-12-31', 400_000],
      ['2025-02-15', 500_000],
    ]);

    const after = await read();
    expect(after.net.total).toBe(100_000);
    expect(after).toEqual(before);
  });

  it('alone, leaves the Key figures as they read with nothing recorded', async () => {
    fixToday('2025-03-20');
    const before = await loadSection(t.ctx, MONTHLY, 'keyFigures');

    await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 400_000]]);

    const after = await loadSection(t.ctx, MONTHLY, 'keyFigures');
    expect(after).toEqual(before);
    expect(after.figures[0]).toMatchObject({ id: 'netWorth', isEmpty: true });
  });
});

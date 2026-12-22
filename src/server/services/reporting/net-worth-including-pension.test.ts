import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy, seedPensionAsset } from '@test/support/pension';
import { createRealEstate, recordValuation } from '../real-estate';
import { getNetWorthIncludingPension } from './net-worth-including-pension';

/** Net worth including pension (GLOSSARY, ADR-0047), as the Pension and Accounts pages state it. */

const t = setupTestDatabase();
const TODAY = '2025-03-20';

describe('getNetWorthIncludingPension', () => {
  it("adds every Pension asset's value to the Accounts and Real Estate of Net worth", async () => {
    const francs = await seedAccount(t.ctx, 'Francs');
    const euros = await seedAccount(t.ctx, 'Euros', 'EUR');
    await seedEurRates(t.ctx, [[TODAY, '0.9400']]);
    await seedClassified(t.ctx, francs, [{ bookingDate: '2025-01-25', amountMinor: 100_000 }]);
    await seedClassified(t.ctx, euros, [{ bookingDate: '2025-01-10', amountMinor: 20_000 }]);
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2025-01-01', amountMinor: 700_000 });
    await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 500_000]]);
    await seedPensionAsset(t.ctx, 'Vested', [['2024-12-31', 70_000]]);

    expect(await getNetWorthIncludingPension(t.ctx, { date: TODAY })).toEqual({
      // 1'000.00 + 188.00 + 7'000.00 of Net worth, then 5'700.00.
      totalMinor: 1_388_800,
      isPartial: false,
    });
  });

  it('counts each Life policy once, in Net worth', async () => {
    await seedLifePolicy(t.ctx, 'Free', false, [['2024-12-31', 40_000]]);
    await seedLifePolicy(t.ctx, 'Tied', true, [['2024-12-31', 20_000]]);
    await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 500_000]]);

    expect(await getNetWorthIncludingPension(t.ctx, { date: TODAY })).toEqual({
      totalMinor: 560_000,
      isPartial: false,
    });
  });

  it('is null when no Pension asset is worth more than zero', async () => {
    await seedAccount(t.ctx, 'Francs');
    await seedPensionAsset(t.ctx, 'Unvalued', []);
    await seedPensionAsset(t.ctx, 'Closed', [
      ['2023-12-31', 30_000],
      ['2024-12-31', 0],
    ]);

    expect(await getNetWorthIncludingPension(t.ctx, { date: TODAY })).toBeNull();
  });

  it('is partial when an Account is left out for want of an FX rate', async () => {
    const euros = await seedAccount(t.ctx, 'Euros', 'EUR');
    await seedClassified(t.ctx, euros, [{ bookingDate: '2025-01-10', amountMinor: 20_000 }]);
    await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 500_000]]);

    expect(await getNetWorthIncludingPension(t.ctx, { date: TODAY })).toEqual({
      totalMinor: 500_000,
      isPartial: true,
    });
  });
});

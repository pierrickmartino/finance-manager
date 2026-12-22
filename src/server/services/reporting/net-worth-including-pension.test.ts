import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy, seedPensionAsset } from '@test/support/pension';
import { MONTHLY } from '@test/support/periods';
import { createAccount } from '../accounts';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import { createRealEstate, recordValuation } from '../real-estate';
import { getNetWorthIncludingPension } from './net-worth-including-pension';

/** Net worth including pension (GLOSSARY, ADR-0048), as the Pension and Accounts pages state it. */

const t = setupTestDatabase();
const TODAY = '2025-03-20';

afterEach(() => {
  vi.useRealTimers();
});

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

  it.each([
    { currency: 'CHF', expected: 30_000 },
    { currency: 'EUR', expected: 28_200 },
  ])(
    'states what the Account balances Card does with a $currency Balance snapshot before the opening date',
    async ({ currency, expected }) => {
      fixToday(TODAY);
      await seedEurRates(t.ctx, [[TODAY, '0.9400']]);
      const bank = await createBank(t.ctx, { name: 'Bank' });
      const account = await createAccount(t.ctx, {
        bankId: bank.id,
        name: 'Opens later',
        currency,
        kind: 'savings',
        openingBalanceMinor: 90_000,
        openingDate: '2025-04-01',
      });
      await recordBalanceSnapshot(t.ctx, {
        accountId: account.id,
        date: '2025-03-10',
        balanceMinor: 30_000,
      });
      await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 500_000]]);

      const stated = await getNetWorthIncludingPension(t.ctx, { date: TODAY });
      const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

      expect(stated).toEqual({ totalMinor: expected + 500_000, isPartial: false });
      expect(card.pension?.netWorthIncludingPensionMinor).toBe(stated?.totalMinor);
    },
  );

  it('leaves out, as the Account balances Card does, an Account not open yet', async () => {
    fixToday(TODAY);
    const bank = await createBank(t.ctx, { name: 'Bank' });
    const account = await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Opens later',
      currency: 'CHF',
      kind: 'savings',
      openingBalanceMinor: 90_000,
      openingDate: '2025-04-01',
    });
    // An import can book before the opening date, whose balance already includes it.
    await seedClassified(t.ctx, account, [{ bookingDate: '2025-03-01', amountMinor: 4_000 }]);
    await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 500_000]]);

    const stated = await getNetWorthIncludingPension(t.ctx, { date: TODAY });
    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');

    expect(stated?.totalMinor).toBe(500_000);
    expect(card.pension?.netWorthIncludingPensionMinor).toBe(500_000);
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

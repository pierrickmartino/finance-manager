import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy } from '@test/support/pension';
import { createAccount } from '../accounts';
import { listAccountBalances } from '../accounts/balances';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import { createRealEstate, recordValuation } from '../real-estate';
import { listNetWorthLines } from './net-worth-lines';

const t = setupTestDatabase();
const DATES = ['2024-12-31', '2025-01-31', '2025-02-28'];

describe('listNetWorthLines', () => {
  it('reads each Account as listAccountBalances does on every date', async () => {
    const francs = await seedAccount(t.ctx, 'Francs');
    const euros = await seedAccount(t.ctx, 'Euros', 'EUR');
    await seedEurRates(t.ctx, [
      ['2025-01-10', '0.9400'],
      ['2025-02-20', '0.9500'],
    ]);
    await seedClassified(t.ctx, francs, [
      { bookingDate: '2025-01-25', amountMinor: 100_000 },
      { bookingDate: '2025-02-25', amountMinor: -30_000 },
    ]);
    await seedClassified(t.ctx, euros, [{ bookingDate: '2025-01-10', amountMinor: 20_000 }]);

    const { accounts } = await listNetWorthLines(t.ctx, { dates: DATES });

    for (const [index, date] of DATES.entries()) {
      const onDate = await listAccountBalances(t.ctx, { date });
      expect(accounts.map(({ account }) => account.id)).toEqual(onDate.map((b) => b.account.id));
      expect(accounts.map(({ balances }) => balances[index])).toEqual(
        onDate.map(({ balanceMinor, chf }) => ({ balanceMinor, chf })),
      );
    }
  });

  it('gives nothing before the opening date, unless a Balance snapshot already does', async () => {
    const bank = await createBank(t.ctx, { name: 'Bank' });
    const base = {
      bankId: bank.id,
      currency: 'CHF',
      importFormat: null,
      openingBalanceMinor: 5_000,
      openingDate: '2025-02-01',
    };
    await createAccount(t.ctx, { ...base, name: 'A new one', kind: 'current' });
    const loan = await createAccount(t.ctx, { ...base, name: 'B loan', kind: 'loan' });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-01-15',
      balanceMinor: -90_000,
    });

    const { accounts } = await listNetWorthLines(t.ctx, { dates: DATES });

    expect(accounts.map(({ balances }) => balances.map((b) => b?.balanceMinor ?? null))).toEqual([
      [null, null, 5_000],
      [null, -90_000, -90_000],
    ]);
  });

  it('is open from a Balance snapshot of zero before the opening date', async () => {
    const bank = await createBank(t.ctx, { name: 'Bank' });
    const loan = await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Loan',
      kind: 'loan',
      currency: 'CHF',
      importFormat: null,
      openingBalanceMinor: 0,
      openingDate: '2025-02-01',
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-01-15',
      balanceMinor: 0,
    });

    const { accounts } = await listNetWorthLines(t.ctx, { dates: DATES });

    expect(accounts[0]!.balances.map((b) => b?.balanceMinor ?? null)).toEqual([null, 0, 0]);
  });

  it('values Real Estate and Life policies by name, null before the first value', async () => {
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2025-01-15', amountMinor: 700_000 });
    await recordValuation(t.ctx, house.id, { date: '2025-02-15', amountMinor: 0 });
    await createRealEstate(t.ctx, { name: 'barn' });
    await seedLifePolicy(t.ctx, 'Policy', false, [['2024-12-31', 40_000]]);

    const { realEstate, lifePolicies } = await listNetWorthLines(t.ctx, { dates: DATES });

    expect(realEstate.map(({ name, values }) => [name, values])).toEqual([
      ['barn', [null, null, null]],
      ['House', [null, 700_000, 0]],
    ]);
    expect(lifePolicies.map(({ values }) => values)).toEqual([[40_000, 40_000, 40_000]]);
  });

  it('refuses what is not a date', async () => {
    await expect(listNetWorthLines(t.ctx, { dates: ['2025-02-30'] })).rejects.toThrow(
      'Date must be a date',
    );
  });
});

import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy, seedPensionAsset } from '@test/support/pension';
import { openTestAccount, seedStatement, type SeedStatement } from '@test/support/tax';
import { seedTransactions } from '@test/support/transactions';
import { archiveAccount, type AccountInput } from '../accounts';
import { listAccountBalances } from '../accounts/balances';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createRealEstate, recordValuation } from '../real-estate';
import { readTaxFile, type TaxFile } from '.';
import { checkStatementBalances, listAccountsInYear } from './accounts-in-year';

/**
 * What the household held and owed at the end of a Tax year (ticket #548), read through the whole
 * Tax file. Amounts are minor units.
 */

const t = setupTestDatabase();
const TODAY = '2026-03-20';

const read = (year = 2025): Promise<TaxFile> => readTaxFile(t.ctx, { year, today: TODAY });

const openAccount = (name: string, input?: Partial<AccountInput>) =>
  openTestAccount(t.ctx, name, input);
const importStatement = (accountId: string, statement: SeedStatement) =>
  seedStatement(t.ctx.db, accountId, statement);

const booked = (bookingDate: string, amountMinor: number) => ({ bookingDate, amountMinor });
const names = (rows: readonly { name: string }[]) => rows.map(({ name }) => name);

describe('Balances at the end of the Tax year', () => {
  it('gives each Account its computed balance on 31 December', async () => {
    const account = await openAccount('Main', { openingBalanceMinor: 100_00 });
    await seedTransactions(t.ctx.db, account, [
      booked('2025-12-31', -30_00),
      booked('2026-01-01', 500_00),
    ]);

    // 100.00 - 30.00; New Year's Day belongs to the next year
    const { balances } = await read();
    expect(balances).toMatchObject([
      { name: 'Main', bankName: 'Bank Main', balanceMinor: 70_00, chfMinor: 70_00 },
    ]);
    const [page] = await listAccountBalances(t.ctx, { date: '2025-12-31' });
    expect(balances[0]!.balanceMinor).toBe(page!.balanceMinor);
  });

  it('gives an Account without Transactions its latest Balance snapshot by that day', async () => {
    const account = await openAccount('Savings', { kind: 'savings' });
    for (const [date, balanceMinor] of [
      ['2025-03-01', 1_000_00],
      ['2025-11-30', 1_200_00],
      ['2026-01-31', 9_000_00],
    ] as const) {
      await recordBalanceSnapshot(t.ctx, { accountId: account.id, date, balanceMinor });
    }

    expect((await read()).balances).toMatchObject([
      { name: 'Savings', balanceMinor: 1_200_00, snapshotDate: '2025-11-30' },
    ]);
  });

  it('gives the balance as of today in the current year', async () => {
    const account = await openAccount('Main');
    await seedTransactions(t.ctx.db, account, [
      booked(TODAY, 40_00),
      { ...booked('2026-03-21', 500_00), isManual: true },
    ]);

    expect(await read(2026)).toMatchObject({
      to: TODAY,
      isToDate: true,
      balances: [{ balanceMinor: 40_00 }],
    });
  });

  it('shows the original amount beside its CHF value, at the rate of the last day', async () => {
    await openAccount('Euro', { currency: 'EUR', openingBalanceMinor: 100_00 });
    await seedEurRates(t.ctx, [
      ['2025-12-30', '0.9300'],
      ['2025-12-31', '0.9400'],
      ['2026-01-05', '0.9900'],
    ]);

    const file = await read();
    expect(file.balances).toMatchObject([
      {
        currency: 'EUR',
        balanceMinor: 100_00,
        chfMinor: 94_00,
        rate: { rateToChf: '0.94', source: 'fx' },
      },
    ]);
    expect(file.rates.currencies).toMatchObject([{ currency: 'EUR' }]);
  });

  it('gives no CHF value without an FX rate, except to a zero balance', async () => {
    await openAccount('Empty', { currency: 'EUR' });
    await openAccount('Full', { currency: 'EUR', openingBalanceMinor: 100_00 });

    const { balances } = await read();
    expect(balances.map(({ name, chfMinor }) => [name, chfMinor])).toEqual([
      ['Empty', 0],
      ['Full', null],
    ]);
  });
});

describe('The totals of what was held and owed', () => {
  it('totals balances, debts and Life policies apart, each amount rounded first', async () => {
    await openAccount('Main', { openingBalanceMinor: 100_00 });
    await openAccount('Overdrawn', { openingBalanceMinor: -30_00 });
    await openAccount('Third pillar', { kind: '3a', openingBalanceMinor: 7_000_00 });
    await openAccount('Euro one', { currency: 'EUR', openingBalanceMinor: 1 });
    await openAccount('Euro two', { currency: 'EUR', openingBalanceMinor: 1 });
    await openAccount('Mortgage', { kind: 'loan', openingBalanceMinor: -5_000_00 });
    await openAccount('Car loan', { kind: 'loan', openingBalanceMinor: -250_50 });
    await seedEurRates(t.ctx, [['2025-12-31', '0.6000']]);
    await seedLifePolicy(t.ctx, 'First', false, [['2025-06-30', 20_000_00]]);
    await seedLifePolicy(t.ctx, 'Second', false, [['2025-06-30', 5_000_25]]);
    await seedLifePolicy(t.ctx, 'Tied', true, [['2025-06-30', 30_000_00]]);

    expect((await read()).heldTotals).toEqual({
      // 100.00 - 30.00 + 0.01 + 0.01: each EUR 0.01 is CHF 0.006, so 0.01 (0.012 summed first)
      balances: { chfMinor: 70_02, unconvertedCount: 0 },
      // -5000.00 - 250.50
      debts: { chfMinor: -5_250_50, unconvertedCount: 0 },
      // 20000.00 + 5000.25
      lifePolicies: { chfMinor: 25_000_25, unconvertedCount: 0 },
    });
  });

  it('counts the balances a total leaves out for want of an FX rate', async () => {
    await openAccount('Main', { openingBalanceMinor: 100_00 });
    await openAccount('Euro', { currency: 'EUR', openingBalanceMinor: 50_00 });
    await openAccount('Empty', { currency: 'EUR' });
    await openAccount('Euro loan', {
      kind: 'loan',
      currency: 'EUR',
      openingBalanceMinor: -80_00,
    });

    expect((await read()).heldTotals).toMatchObject({
      balances: { chfMinor: 100_00, unconvertedCount: 1 },
      debts: { chfMinor: 0, unconvertedCount: 1 },
    });
  });
});

describe('The Accounts listed', () => {
  it('keeps an Account at zero, and leaves out one opened after the year', async () => {
    await openAccount('Empty');
    await openAccount('Last day', { openingDate: '2025-12-31', openingBalanceMinor: 10_00 });
    await openAccount('Next year', { openingDate: '2026-01-01', openingBalanceMinor: 10_00 });

    expect((await read()).balances.map(({ name, balanceMinor }) => [name, balanceMinor])).toEqual([
      ['Empty', 0],
      ['Last day', 10_00],
    ]);
    expect(names((await read(2026)).balances)).toContain('Next year');
  });

  it('counts one with no opening date and no opening balance as opened on its first sign', async () => {
    const booking = await openAccount('First booked');
    await seedTransactions(t.ctx.db, booking, [{ ...booked('2026-01-01', 10_00), isManual: true }]);
    const held = await openAccount('First held');
    await recordBalanceSnapshot(t.ctx, {
      accountId: held.id,
      date: '2026-01-31',
      balanceMinor: 10_00,
    });
    const imported = await openAccount('First imported', { importFormat: 'camt053' });
    await importStatement(imported.id, { from: '2026-01-01', to: '2026-01-31' });
    // The earliest of the three counts: its Import starts on the year's last day
    const earliest = await openAccount('Earliest', { importFormat: 'camt053' });
    await importStatement(earliest.id, { from: '2025-12-31', to: '2026-01-31' });
    await seedTransactions(t.ctx.db, earliest, [
      { ...booked('2026-01-15', 10_00), isManual: true },
    ]);

    const file = await read();
    expect(names(file.balances)).toEqual(['Earliest']);
    expect(file.problems.filter(({ kind }) => kind === 'not_covered')).toEqual([]);
    expect(names((await read(2026)).balances)).toHaveLength(4);
  });

  it('keeps one with no opening date when its start is unknown', async () => {
    await openAccount('No sign');
    const holding = await openAccount('Held before', { openingBalanceMinor: 100_00 });
    await seedTransactions(t.ctx.db, holding, [booked('2026-01-01', 10_00)]);

    expect(names((await read()).balances).toSorted()).toEqual(['Held before', 'No sign']);
  });

  it('keeps an archived Account only when it had a balance or a Transaction in the year', async () => {
    const emptied = await openAccount('Emptied', { openingBalanceMinor: 50_00 });
    await seedTransactions(t.ctx.db, emptied, [booked('2025-01-01', -50_00)]);
    const passing = await openAccount('In and out');
    await seedTransactions(t.ctx.db, passing, [
      booked('2025-05-01', 20_00),
      booked('2025-05-02', -20_00),
    ]);
    const before = await openAccount('Closed before', { openingBalanceMinor: 50_00 });
    await seedTransactions(t.ctx.db, before, [booked('2024-12-31', -50_00)]);
    const after = await openAccount('Used after');
    await seedTransactions(t.ctx.db, after, [booked('2026-01-01', 5_00)]);
    const held = await openAccount('Still held', { openingBalanceMinor: 7_00 });
    for (const { id } of [emptied, passing, before, after, held]) await archiveAccount(t.ctx, id);

    expect(names((await read()).balances).toSorted()).toEqual([
      'Emptied',
      'In and out',
      'Still held',
    ]);
  });

  it('keeps an archived Account whose Balance snapshots held money during the year', async () => {
    const during = await openAccount('Held in spring');
    const never = await openAccount('Never held');
    for (const [accountId, date, balanceMinor] of [
      [during.id, '2025-04-30', 80_00],
      [during.id, '2025-06-30', 0],
      [never.id, '2025-04-30', 0],
    ] as const) {
      await recordBalanceSnapshot(t.ctx, { accountId, date, balanceMinor });
    }
    for (const { id } of [during, never]) await archiveAccount(t.ctx, id);

    expect((await read()).balances).toMatchObject([{ name: 'Held in spring', balanceMinor: 0 }]);
  });

  it('lists loan Accounts apart as debts, and leaves 3a Accounts out', async () => {
    await openAccount('Main', { openingBalanceMinor: 1_00 });
    await openAccount('Card', { kind: 'credit_card', openingBalanceMinor: -2_00 });
    await openAccount('Loan', { kind: 'loan', openingBalanceMinor: -300_000_00 });
    await openAccount('Retirement', { kind: '3a', openingBalanceMinor: 7_000_00 });

    const { balances, debts } = await read();
    expect(names(balances).toSorted()).toEqual(['Card', 'Main']);
    expect(debts).toMatchObject([
      { name: 'Loan', balanceMinor: -300_000_00, chfMinor: -300_000_00 },
    ]);
  });
});

describe('The Statement balance of 31 December', () => {
  /** An Account computed at 100.00 from 31 January 2025 on. */
  async function mainAt100() {
    const account = await openAccount('Main');
    await seedTransactions(t.ctx.db, account, [booked('2025-01-31', 100_00)]);
    return account;
  }

  it('stands beside the computed balance, with the difference', async () => {
    const account = await mainAt100();
    await recordBalanceSnapshot(t.ctx, {
      accountId: account.id,
      date: '2025-12-31',
      balanceMinor: 130_00,
    });

    // Computed 100.00 - statement 130.00
    expect((await read()).balances).toMatchObject([
      { balanceMinor: 100_00, statement: { balanceMinor: 130_00, differenceMinor: -30_00 } },
    ]);
  });

  it('has no difference when both agree', async () => {
    const account = await mainAt100();
    await importStatement(account.id, { to: '2025-12-31', balanceMinor: 100_00 });

    expect((await read()).balances).toMatchObject([
      { statement: { balanceMinor: 100_00, differenceMinor: 0 } },
    ]);
  });

  it('is absent when none is dated that day', async () => {
    const account = await mainAt100();
    await importStatement(account.id, { to: '2025-12-30', balanceMinor: 1_00 });
    await recordBalanceSnapshot(t.ctx, {
      accountId: account.id,
      date: '2026-01-01',
      balanceMinor: 2_00,
    });

    expect((await read()).balances).toMatchObject([{ statement: null }]);
  });

  it('takes the latest Import of that day before a Balance snapshot', async () => {
    const account = await mainAt100();
    await recordBalanceSnapshot(t.ctx, {
      accountId: account.id,
      date: '2025-12-31',
      balanceMinor: 1_00,
    });
    for (const [importedAt, balanceMinor] of [
      ['2026-02-02', 95_00],
      ['2026-01-02', 2_00],
    ] as const) {
      await importStatement(account.id, { to: '2025-12-31', balanceMinor, importedAt });
    }

    expect((await read()).balances).toMatchObject([
      { statement: { balanceMinor: 95_00, differenceMinor: 5_00 } },
    ]);
  });

  it('stands beside a debt and an archived Account too', async () => {
    const loan = await openAccount('Loan', { kind: 'loan', openingBalanceMinor: -500_00 });
    await archiveAccount(t.ctx, loan.id);
    await importStatement(loan.id, { to: '2025-12-31', balanceMinor: -480_00 });

    // Computed -500.00 - statement -480.00
    expect((await read()).debts).toMatchObject([
      { statement: { balanceMinor: -480_00, differenceMinor: -20_00 } },
    ]);
  });
});

describe('Statement balances dated in the year', () => {
  it('are each checked on their own day, wherever they come from', async () => {
    const account = await openAccount('Main');
    await seedTransactions(t.ctx.db, account, [
      booked('2025-02-01', 10_00),
      booked('2025-08-01', 20_00),
    ]);
    await importStatement(account.id, { to: '2025-06-30', balanceMinor: 10_00 });
    for (const [date, balanceMinor] of [
      ['2024-12-31', 99_00],
      ['2025-09-30', 25_00],
      ['2026-01-01', 99_00],
    ] as const) {
      await recordBalanceSnapshot(t.ctx, { accountId: account.id, date, balanceMinor });
    }

    const days = { from: '2025-01-01', to: '2025-12-31' };
    const accounts = await listAccountsInYear(t.ctx, days);
    // 10.00 on 30 June, 10.00 + 20.00 on 30 September
    expect(await checkStatementBalances(t.ctx, accounts, days)).toEqual([
      {
        accountId: account.id,
        date: '2025-06-30',
        balanceMinor: 10_00,
        computedMinor: 10_00,
        differenceMinor: 0,
        source: 'import',
      },
      {
        accountId: account.id,
        date: '2025-09-30',
        balanceMinor: 25_00,
        computedMinor: 30_00,
        differenceMinor: 5_00,
        source: 'snapshot',
      },
    ]);
  });
});

describe('What is not an Account', () => {
  it('lists Life policies not tied to 3a at their value on that date', async () => {
    await seedLifePolicy(t.ctx, 'Free', false, [
      ['2025-06-30', 20_000_00],
      ['2026-01-31', 21_000_00],
    ]);
    await seedLifePolicy(t.ctx, 'Tied', true, [['2025-06-30', 30_000_00]]);
    await seedLifePolicy(t.ctx, 'Later', false, [['2026-02-28', 5_000_00]]);
    await seedPensionAsset(t.ctx, 'Pension fund', [['2025-06-30', 90_000_00]]);

    const file = await read();
    expect(file.lifePolicies).toMatchObject([
      { name: 'Free', holderName: 'Holder of Free', valueMinor: 20_000_00 },
    ]);
    expect(file.balances).toEqual([]);
  });

  it('names each Real Estate worth more than zero that day, without an amount', async () => {
    const seedRealEstate = async (
      name: string,
      values: readonly (readonly [date: string, amountMinor: number])[],
    ) => {
      const { id } = await createRealEstate(t.ctx, { name });
      for (const [date, amountMinor] of values) {
        await recordValuation(t.ctx, id, { date, amountMinor });
      }
      return id;
    };
    const home = await seedRealEstate('Home', [['2025-12-31', 800_000_00]]);
    await seedRealEstate('Sold', [
      ['2024-01-01', 500_000_00],
      ['2025-12-31', 0],
    ]);
    await seedRealEstate('Bought later', [['2026-01-01', 400_000_00]]);

    expect((await read()).realEstate).toEqual([{ id: home, name: 'Home' }]);
  });
});

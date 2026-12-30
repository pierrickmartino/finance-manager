import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { openTestAccount, seedStatement } from '@test/support/tax';
import { seedTransactions } from '@test/support/transactions';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { listAttentionItems } from '../attention';
import { archiveAccount, type Account, type AccountInput } from '../accounts';
import { createManualTransaction } from '../transactions/manual';
import { listTransactions } from '../transactions';
import { readTaxFile, type TaxProblem } from '.';

/**
 * What is incomplete in a Tax year (ticket #545), read through the whole Tax file. Amounts are
 * minor units.
 */

const t = setupTestDatabase();
const TODAY = '2026-03-20';

/** The problems of one kind in a Tax year as `today` sees it. */
async function problemsOf<Kind extends TaxProblem['kind']>(kind: Kind, year = 2025, today = TODAY) {
  const { problems } = await readTaxFile(t.ctx, { year, today });
  return problems.filter(
    (problem): problem is Extract<TaxProblem, { kind: Kind }> => problem.kind === kind,
  );
}

const openImported = (name: string, input: Partial<AccountInput> = {}): Promise<Account> =>
  openTestAccount(t.ctx, name, { importFormat: 'camt053', ...input });

/** Imports of an Account, each covering a run of days. */
async function importDays(
  { id }: Account,
  ...spans: readonly (readonly [from: string, to: string])[]
): Promise<void> {
  for (const [from, to] of spans) await seedStatement(t.ctx.db, id, { from, to });
}

describe('Gaps', () => {
  it('are listed when they fall in the Tax year, in part or whole, and not outside it', async () => {
    const account = await openImported('Main');
    await importDays(
      account,
      ['2024-01-01', '2024-06-30'],
      // A Gap ending on the day before the year
      ['2025-01-01', '2025-03-31'],
      ['2025-05-01', '2025-12-30'],
      // A Gap from 31 December into the next year
      ['2026-01-11', '2026-01-31'],
      // A Gap starting after the year
      ['2026-02-10', '2026-02-28'],
    );

    expect(await problemsOf('gap')).toMatchObject([
      { account: { name: 'Main' }, from: '2025-04-01', to: '2025-04-30' },
      { account: { name: 'Main' }, from: '2025-12-31', to: '2026-01-10' },
    ]);
  });

  it('leaves out one a Manual transaction fills', async () => {
    const account = await openImported('Main');
    await importDays(account, ['2025-01-01', '2025-03-31'], ['2025-05-01', '2025-12-31']);
    await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-04-15', amountMinor: -10_00, isManual: true },
    ]);

    expect(await problemsOf('gap')).toEqual([]);
  });

  it('are checked on an Account archived since, its Manual transactions included', async () => {
    const account = await openImported('Closed', { openingBalanceMinor: 100_00 });
    await importDays(
      account,
      ['2025-01-01', '2025-03-31'],
      ['2025-05-01', '2025-06-30'],
      ['2025-08-01', '2025-12-31'],
    );
    await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-04-15', amountMinor: -10_00, isManual: true },
    ]);
    await archiveAccount(t.ctx, account.id);

    expect(await problemsOf('gap')).toMatchObject([
      { account: { name: 'Closed', isArchived: true }, from: '2025-07-01', to: '2025-07-31' },
    ]);
  });
});

describe('Data that does not reach the end of the Tax year', () => {
  it('lists an Account whose data ends before 31 December, however recently', async () => {
    await importDays(await openImported('One day short'), ['2025-01-01', '2025-12-30']);
    await importDays(await openImported('Complete'), ['2025-01-01', '2025-12-31']);

    expect(await problemsOf('ends_early', 2025, '2026-01-05')).toMatchObject([
      { account: { name: 'One day short' }, dataEnd: '2025-12-30' },
    ]);
    expect(await problemsOf('stale', 2025, '2026-01-05')).toEqual([]);
  });

  it('lists an Account whose Imports cover no day', async () => {
    const account = await openImported('Empty file');
    await seedStatement(t.ctx.db, account.id, { from: null, to: null });

    expect(await problemsOf('ends_early')).toMatchObject([{ dataEnd: null }]);
  });

  it('applies the Completeness check’s Stale rule to the current year', async () => {
    // 40 and 41 days before 20 March 2026
    await importDays(await openImported('Fresh'), ['2025-01-01', '2026-02-08']);
    await importDays(await openImported('Old'), ['2025-01-01', '2026-02-07']);

    expect(await problemsOf('stale', 2026)).toMatchObject([
      { account: { name: 'Old' }, dataEnd: '2026-02-07' },
    ]);
    expect(await problemsOf('ends_early', 2026)).toEqual([]);
  });

  it('lists an Account never imported once it is open, and only that problem', async () => {
    await openImported('Never', { openingDate: '2025-12-31' });
    await openImported('Opened after', { openingDate: '2026-01-01' });
    await openTestAccount(t.ctx, 'By hand');

    const { problems } = await readTaxFile(t.ctx, { year: 2025, today: TODAY });
    expect(problems).toMatchObject([{ kind: 'never_imported', account: { name: 'Never' } }]);
  });

  it('lists an Account open in the year whose Imports all start after it', async () => {
    const open = { openingDate: '2024-01-01', openingBalanceMinor: 100_00 };
    await importDays(await openImported('Next year', open), ['2026-01-01', '2026-01-31']);
    await importDays(await openImported('Late in the year', open), ['2025-12-31', '2026-01-31']);

    const { problems } = await readTaxFile(t.ctx, { year: 2025, today: TODAY });
    expect(problems).toMatchObject([
      { kind: 'not_covered', account: { name: 'Next year' }, dataStart: '2026-01-01' },
    ]);
    expect(await problemsOf('not_covered', 2026)).toEqual([]);
  });

  it('leaves out a closed one whose Imports all start after the year', async () => {
    for (const [name, amountMinor] of [
      ['Closed', -100_00],
      ['Money left', -99_99],
    ] as const) {
      const account = await openImported(name, { openingBalanceMinor: 100_00 });
      await seedTransactions(t.ctx.db, account, [
        { bookingDate: '2025-06-30', amountMinor, isManual: true },
      ]);
      await importDays(account, ['2026-01-01', '2026-01-31']);
      await archiveAccount(t.ctx, account.id);
    }

    expect(await problemsOf('not_covered')).toMatchObject([
      { account: { name: 'Money left', isArchived: true } },
    ]);
  });

  it('checks an archived Account only when it took part in the year', async () => {
    for (const [name, openingBalanceMinor] of [
      ['Held money', 100_00],
      ['Held nothing', 0],
    ] as const) {
      const account = await openImported(name, { openingBalanceMinor });
      await importDays(account, ['2025-01-01', '2025-06-30']);
      await archiveAccount(t.ctx, account.id);
    }

    expect(await problemsOf('ends_early')).toMatchObject([
      { account: { name: 'Held money', isArchived: true } },
    ]);
  });

  describe('on an Account at zero', () => {
    /** Holds 100.00 from its opening, imported to 30 June 2025, and emptied on `emptiedOn`. */
    async function openEmptied(name: string, emptiedOn: string, amountMinor = -100_00) {
      const account = await openImported(name, { openingBalanceMinor: 100_00 });
      await importDays(account, ['2025-01-01', '2025-06-30']);
      await seedTransactions(t.ctx.db, account, [
        { bookingDate: emptiedOn, amountMinor, isManual: true },
      ]);
      return account;
    }

    it('leaves out an archived one, closed by the last day of the year', async () => {
      const closed = await openEmptied('Closed', '2025-06-30');
      const emptiedLater = await openEmptied('Emptied the day after', '2026-01-01');
      const withMoney = await openEmptied('Money left', '2025-06-30', -99_99);
      for (const { id } of [closed, emptiedLater, withMoney]) await archiveAccount(t.ctx, id);
      await openEmptied('Not archived', '2025-06-30');

      expect(await problemsOf('ends_early')).toMatchObject([
        { account: { name: 'Not archived' } },
        { account: { name: 'Emptied the day after' } },
        { account: { name: 'Money left' } },
      ]);
    });

    it('leaves out an archived one in the current year too', async () => {
      const closed = await openEmptied('Closed', '2026-01-15');
      await archiveAccount(t.ctx, closed.id);
      await openEmptied('Not archived', '2026-01-15');

      expect(await problemsOf('stale', 2026)).toMatchObject([
        { account: { name: 'Not archived' } },
      ]);
    });

    it('leaves out an archived one never imported, but not one with money left', async () => {
      for (const [name, amountMinor] of [
        ['Closed', -100_00],
        ['Money left', -99_99],
      ] as const) {
        const account = await openImported(name, { openingBalanceMinor: 100_00 });
        await seedTransactions(t.ctx.db, account, [
          { bookingDate: '2025-06-30', amountMinor, isManual: true },
        ]);
        await archiveAccount(t.ctx, account.id);
      }

      expect(await problemsOf('never_imported')).toMatchObject([
        { account: { name: 'Money left' } },
      ]);
    });

    it('still lists the other problems of an archived one, and its balance', async () => {
      const closed = await openEmptied('Closed', '2025-06-30');
      await importDays(closed, ['2025-08-01', '2025-08-31']);
      await recordBalanceSnapshot(t.ctx, {
        accountId: closed.id,
        date: '2025-08-31',
        balanceMinor: 5_00,
      });
      await archiveAccount(t.ctx, closed.id);

      const { problems, balances } = await readTaxFile(t.ctx, { year: 2025, today: TODAY });
      expect(problems.map(({ kind }) => kind)).toEqual(['mismatch', 'gap', 'unclassified']);
      expect(balances).toMatchObject([{ name: 'Closed', balanceMinor: 0 }]);
    });
  });
});

describe('Statement balances', () => {
  const snapshot = (account: Account, date: string, balanceMinor: number) =>
    recordBalanceSnapshot(t.ctx, { accountId: account.id, date, balanceMinor });

  it('lists an Account once, at its latest difference in the year', async () => {
    const account = await openTestAccount(t.ctx, 'Main');
    await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2024-06-01', amountMinor: 100_00, isManual: true },
    ]);
    await snapshot(account, '2024-12-31', 1_00);
    await snapshot(account, '2025-01-01', 90_00);
    await snapshot(account, '2025-06-30', 130_00);
    await snapshot(account, '2025-12-31', 100_00);
    await snapshot(account, '2026-01-01', 1_00);

    // 100.00 - 130.00 on 30 June; the difference of 1 January is the other one
    expect(await problemsOf('mismatch')).toEqual([
      {
        kind: 'mismatch',
        account: { id: account.id, name: 'Main', currency: 'CHF', isArchived: false },
        date: '2025-06-30',
        differenceMinor: -30_00,
        source: 'snapshot',
        count: 2,
      },
    ]);
  });

  it('checks the closing balance of an Import, on a 3a and an archived Account too', async () => {
    const account = await openTestAccount(t.ctx, 'Third pillar', { kind: '3a' });
    await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-03-01', amountMinor: 50_00, isManual: true },
    ]);
    await seedStatement(t.ctx.db, account.id, { to: '2025-12-31', balanceMinor: 70_00 });
    await archiveAccount(t.ctx, account.id);

    expect(await problemsOf('mismatch')).toMatchObject([
      { account: { isArchived: true }, date: '2025-12-31', differenceMinor: -20_00, count: 1 },
    ]);
  });

  it('leaves out one dated before the Account’s opening, when it has no balance yet', async () => {
    const account = await openTestAccount(t.ctx, 'Late', {
      openingDate: '2025-06-01',
      openingBalanceMinor: 100_00,
    });
    await seedStatement(t.ctx.db, account.id, { to: '2025-05-31', balanceMinor: 100_00 });

    expect(await problemsOf('mismatch')).toEqual([]);
  });
});

describe('Unclassified Transactions', () => {
  it('are counted over the days of the year, as the Transactions list finds them', async () => {
    const account = await openTestAccount(t.ctx, 'Main');
    await seedTransactions(
      t.ctx.db,
      account,
      ['2024-12-31', '2025-01-01', '2025-12-31', '2026-01-01'].map((bookingDate) => ({
        bookingDate,
        amountMinor: -10_00,
        isManual: true,
      })),
    );

    expect(await problemsOf('unclassified')).toEqual([
      { kind: 'unclassified', count: 2, from: '2025-01-01', to: '2025-12-31' },
    ]);
    const listed = await listTransactions(t.ctx, {
      from: '2025-01-01',
      to: '2025-12-31',
      unclassified: true,
    });
    expect(listed.total).toBe(2);
  });
});

describe('The list of problems', () => {
  it('is empty when nothing is incomplete', async () => {
    const account = await openImported('Main', { openingBalanceMinor: 100_00 });
    await seedStatement(t.ctx.db, account.id, { to: '2025-12-31', balanceMinor: 100_00 });

    expect((await readTaxFile(t.ctx, { year: 2025, today: TODAY })).problems).toEqual([]);
  });

  it('goes from the worst kind to the least, and leaves the figures as they are', async () => {
    const account = await openImported('Main');
    await importDays(account, ['2025-01-01', '2025-03-31'], ['2025-05-01', '2025-11-30']);
    await openImported('Never');
    await createManualTransaction(t.ctx, {
      accountId: account.id,
      bookingDate: '2025-06-15',
      amountMinor: 80_00,
      description: 'Unclassified',
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: account.id,
      date: '2025-12-31',
      balanceMinor: 90_00,
    });

    const { problems, balances } = await readTaxFile(t.ctx, { year: 2025, today: TODAY });
    expect(problems.map(({ kind }) => kind)).toEqual([
      'mismatch',
      'gap',
      'never_imported',
      'ends_early',
      'unclassified',
    ]);
    expect(balances.find(({ name }) => name === 'Main')).toMatchObject({ balanceMinor: 80_00 });
  });

  it('is apart from the Attention items', async () => {
    const account = await openImported('Closed', { openingBalanceMinor: 100_00 });
    await importDays(account, ['2025-01-01', '2025-06-30']);
    await archiveAccount(t.ctx, account.id);
    const listed = await listAttentionItems(t.ctx, { today: TODAY });

    expect(await problemsOf('ends_early')).toHaveLength(1);
    expect(listed.filter(({ kind }) => kind === 'completeness')).toEqual([]);
  });
});

describe('a Dormant Account', () => {
  const dormant = { isDormant: true };

  it('is never reported as ending early in a complete year, nor as Stale in the current one', async () => {
    const quiet = await openImported('Quiet', dormant);
    const used = await openImported('Used');
    await importDays(quiet, ['2025-01-01', '2025-09-30']);
    await importDays(used, ['2025-01-01', '2025-09-30']);

    expect(await problemsOf('ends_early')).toMatchObject([{ account: { name: 'Used' } }]);
    expect(await problemsOf('stale', 2026)).toMatchObject([{ account: { name: 'Used' } }]);
  });

  it('is not asked for a first Import', async () => {
    await openImported('Quiet', dormant);

    expect(await problemsOf('never_imported')).toEqual([]);
  });

  it('still has its Gaps reported', async () => {
    const quiet = await openImported('Quiet', dormant);
    await importDays(quiet, ['2025-01-01', '2025-03-31'], ['2025-05-01', '2025-09-30']);

    expect(await problemsOf('gap')).toMatchObject([{ from: '2025-04-01', to: '2025-04-30' }]);
  });
});

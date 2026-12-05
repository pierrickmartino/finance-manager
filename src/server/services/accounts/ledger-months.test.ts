import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { TODAY, lastThirtyDays, ledgerAccount } from '@test/support/ledger';
import { seedTransactions } from '@test/support/transactions';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { listAccountBalances } from './balances';
import { readLedger } from './ledger';

/* The Ledger read by calendar month, each with its money in, money out and closing balance. */

const t = setupTestDatabase();

describe('readLedger by month', () => {
  /** "Last 60 days" read on 10 November 2025: 12 September to 10 November. */
  const lastSixtyDays = (accountId: string) =>
    readLedger(t.ctx, { accountId, preset: 'rolling-60-days', today: '2025-11-10' });

  /** Opening balance 90_000 on 11 September; three months, the first and last partial. */
  async function threeMonths() {
    const current = await ledgerAccount(t.ctx);
    const ids = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-09-05', amountMinor: -10_000, rawDescription: 'BEFORE' },
      { bookingDate: '2025-09-15', amountMinor: 1_000, rawDescription: 'REFUND' },
      { bookingDate: '2025-09-20', amountMinor: -300, rawDescription: 'BAKERY' },
      { bookingDate: '2025-10-03', amountMinor: -2_000, rawDescription: 'RENT' },
      { bookingDate: '2025-10-10', amountMinor: 5_000, rawDescription: 'SALARY' },
      { bookingDate: '2025-10-10', amountMinor: -100, rawDescription: 'FEE' },
      { bookingDate: '2025-11-05', amountMinor: -700, rawDescription: 'COOP' },
      { bookingDate: '2025-11-15', amountMinor: 9_000, rawDescription: 'AFTER' },
    ]);
    return { current, ids };
  }

  it("sums the Period's money in and money out, only within its days", async () => {
    const { current } = await threeMonths();

    const ledger = await lastSixtyDays(current.id);

    expect(ledger.period).toEqual({ from: '2025-09-12', to: '2025-11-10' });
    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([6_000, -3_100]);
  });

  it('groups every row under its calendar month, partial first and last months included', async () => {
    const { current, ids } = await threeMonths();
    const [, sep15, sep20, oct3, oct10a, oct10b, nov5] = ids;

    const ledger = await lastSixtyDays(current.id);

    expect(
      ledger.months.map((month) => ({
        key: month.key,
        span: month.period,
        money: [month.moneyInMinor, month.moneyOutMinor],
        closing: month.closing,
        rows: month.rows.map((row) => (row.kind === 'transaction' ? row.id : row.kind)),
      })),
    ).toEqual([
      {
        key: '2025-09',
        span: { from: '2025-09-12', to: '2025-09-30' },
        money: [1_000, -300],
        closing: { date: '2025-09-30', balanceMinor: 90_700 },
        rows: [sep15, sep20],
      },
      {
        key: '2025-10',
        span: { from: '2025-10-01', to: '2025-10-31' },
        money: [5_000, -2_100],
        closing: { date: '2025-10-31', balanceMinor: 93_600 },
        rows: [oct3, oct10a, oct10b],
      },
      {
        key: '2025-11',
        span: { from: '2025-11-01', to: '2025-11-10' },
        money: [0, -700],
        closing: { date: '2025-11-10', balanceMinor: 92_900 },
        rows: [nov5],
      },
    ]);
    expect(ledger.months.flatMap((month) => month.rows)).toEqual(ledger.rows);
  });

  it('sets apart a first month starting after the 1st and a last month to date', async () => {
    const { current } = await threeMonths();

    const ledger = await lastSixtyDays(current.id);

    expect(ledger.months.map((month) => [month.key, month.isPartialStart, month.isToDate])).toEqual(
      [
        ['2025-09', true, false],
        ['2025-10', false, false],
        ['2025-11', false, true],
      ],
    );
  });

  it('sets apart no month when the Period runs from a 1st to a month end', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-01', amountMinor: -1_000, rawDescription: 'FIRST' },
    ]);

    // Quarter to date on 31 October: 1 to 31 October, a whole month.
    const ledger = await readLedger(t.ctx, {
      accountId: current.id,
      preset: 'quarter-to-date',
      today: TODAY,
    });

    expect(ledger.months.map((month) => [month.isPartialStart, month.isToDate])).toEqual([
      [false, false],
    ]);
  });

  it("closes each month on the Account's computed balance at its end", async () => {
    const { current } = await threeMonths();
    const computedOn = async (date: string) =>
      (await listAccountBalances(t.ctx, { date })).find((b) => b.account.id === current.id)!
        .balanceMinor;

    const ledger = await lastSixtyDays(current.id);

    for (const month of ledger.months) {
      expect(month.closing.balanceMinor).toBe(await computedOn(month.closing.date));
    }
    expect(ledger.months.at(-1)!.closing).toEqual(ledger.closing);
  });

  it('lists a month with no rows, its closing balance carried over', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-09-01', amountMinor: -500, rawDescription: 'BEFORE' },
      { bookingDate: '2025-09-15', amountMinor: -1_000, rawDescription: 'SEPTEMBER' },
    ]);

    const ledger = await lastSixtyDays(current.id);

    expect(
      ledger.months.map((month) => [
        month.key,
        month.moneyInMinor,
        month.moneyOutMinor,
        month.closing.balanceMinor,
        month.rows.length,
      ]),
    ).toEqual([
      ['2025-09', 0, -1_000, 98_500, 1],
      ['2025-10', 0, 0, 98_500, 0],
      ['2025-11', 0, 0, 98_500, 0],
    ]);
  });

  it("counts the Account's opening balance in the month's closing balance, not as money in", async () => {
    const current = await ledgerAccount(t.ctx, 'Current', {
      openingBalanceMinor: 40_000,
      openingDate: '2025-10-20',
    });
    // Imported before the opening date, ahead of the Period.
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-09-01', amountMinor: -500, rawDescription: 'BEFORE' },
      { bookingDate: '2025-10-25', amountMinor: 3_000, rawDescription: 'GIFT' },
    ]);

    const ledger = await lastSixtyDays(current.id);
    const october = ledger.months.find((month) => month.key === '2025-10')!;

    expect(october.rows.map((row) => row.kind)).toEqual(['accountOpening', 'transaction']);
    expect([october.moneyInMinor, october.moneyOutMinor]).toEqual([3_000, 0]);
    expect(october.closing.balanceMinor).toBe(42_500);
    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([3_000, 0]);
  });

  it('groups a snapshot-only Ledger by month, snapshot changes moving no money', async () => {
    const loan = await ledgerAccount(t.ctx, 'Loan', {
      openingBalanceMinor: -500_000,
      openingDate: '2025-01-01',
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-09-01',
      balanceMinor: -400_000,
    });
    const sep20 = await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-09-20',
      balanceMinor: -390_000,
    });
    const nov5 = await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-11-05',
      balanceMinor: -395_000,
    });

    const ledger = await lastSixtyDays(loan.id);

    expect(ledger.mode).toBe('snapshots');
    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([0, 0]);
    expect(
      ledger.months.map((month) => [
        month.key,
        month.moneyInMinor,
        month.moneyOutMinor,
        month.closing.balanceMinor,
        month.rows.map((row) => (row.kind === 'snapshot' ? row.id : row.kind)),
      ]),
    ).toEqual([
      ['2025-09', 0, 0, -390_000, [sep20.id]],
      ['2025-10', 0, 0, -390_000, []],
      ['2025-11', 0, 0, -395_000, [nov5.id]],
    ]);
    expect(ledger.months.flatMap((month) => month.rows)).toEqual(ledger.rows);
    expect(ledger.months.at(-1)!.closing).toEqual(ledger.closing);
  });

  it("closes a snapshot-only Ledger's months on the computed balance", async () => {
    const loan = await ledgerAccount(t.ctx, 'Loan', {
      openingBalanceMinor: -500_000,
      openingDate: '2025-01-01',
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-09-01',
      balanceMinor: -498_000,
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-10-20',
      balanceMinor: -495_000,
    });
    const computedOn = async (date: string) =>
      (await listAccountBalances(t.ctx, { date })).find((b) => b.account.id === loan.id)!
        .balanceMinor;

    const ledger = await lastSixtyDays(loan.id);

    expect(ledger.rows.map((row) => row.kind)).toEqual(['snapshot']);
    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([0, 0]);
    for (const month of ledger.months) {
      expect(month.closing.balanceMinor).toBe(await computedOn(month.closing.date));
      expect([month.moneyInMinor, month.moneyOutMinor]).toEqual([0, 0]);
    }
    expect(ledger.months.map((month) => month.closing.balanceMinor)).toEqual([
      -498_000, -495_000, -495_000,
    ]);
  });

  it('gives an empty Ledger its months, with no rows and no money', async () => {
    const fresh = await ledgerAccount(t.ctx, 'Fresh', { openingBalanceMinor: 25_000 });

    const ledger = await readLedger(t.ctx, { accountId: fresh.id, today: TODAY });

    expect(ledger.mode).toBe('empty');
    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([0, 0]);
    expect(ledger.months.length).toBeGreaterThan(0);
    expect(ledger.months.every((month) => month.rows.length === 0)).toBe(true);
    expect(ledger.months.at(-1)!.closing).toEqual(ledger.closing);
  });

  it('clips the months to the Period of the chosen preset', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-08-20', amountMinor: -1_000, rawDescription: 'AUGUST' },
      { bookingDate: '2025-10-15', amountMinor: 2_000, rawDescription: 'OCTOBER' },
    ]);

    const thirty = await lastThirtyDays(t.ctx, current.id);
    const allTime = await readLedger(t.ctx, {
      accountId: current.id,
      preset: 'all-time',
      today: TODAY,
    });

    expect(thirty.months.map((month) => [month.key, month.period])).toEqual([
      ['2025-10', { from: '2025-10-02', to: '2025-10-31' }],
    ]);
    expect([thirty.moneyInMinor, thirty.moneyOutMinor]).toEqual([2_000, 0]);
    expect(allTime.months.map((month) => month.key)).toEqual(['2025-08', '2025-09', '2025-10']);
    expect(allTime.months[0]!.period.from).toBe('2025-08-20');
    expect([allTime.moneyInMinor, allTime.moneyOutMinor]).toEqual([2_000, -1_000]);
  });

  it('shows a quiet Period as months with no money, closing on the opening balance', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-09-15', amountMinor: -10_000, rawDescription: 'BEFORE' },
    ]);

    const ledger = await lastThirtyDays(t.ctx, current.id);

    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([0, 0]);
    expect(ledger.months.map((month) => month.closing)).toEqual(
      [ledger.opening.balanceMinor].map((balanceMinor) => ({ date: '2025-10-31', balanceMinor })),
    );
  });
});

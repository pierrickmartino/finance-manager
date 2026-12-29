import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { TODAY, lastTwelveMonths, ledgerAccount } from '@test/support/ledger';
import { seedTransactions } from '@test/support/transactions';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { listAccountBalances } from './balances';
import { readLedger } from './ledger';

/* The Ledger read by calendar month, each with its money in, money out and closing balance. */

const t = setupTestDatabase();

describe('readLedger by month', () => {
  /** "Year to date" read on 10 March 2025: 1 January to 10 March. */
  const yearToDate = (accountId: string) =>
    readLedger(t.ctx, { accountId, preset: 'year-to-date', today: '2025-03-10' });

  /** Opening balance 90_000 on 31 December; three months, the last to date. */
  async function threeMonths() {
    const current = await ledgerAccount(t.ctx);
    const ids = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2024-12-05', amountMinor: -10_000, rawDescription: 'BEFORE' },
      { bookingDate: '2025-01-15', amountMinor: 1_000, rawDescription: 'REFUND' },
      { bookingDate: '2025-01-20', amountMinor: -300, rawDescription: 'BAKERY' },
      { bookingDate: '2025-02-03', amountMinor: -2_000, rawDescription: 'RENT' },
      { bookingDate: '2025-02-10', amountMinor: 5_000, rawDescription: 'SALARY' },
      { bookingDate: '2025-02-10', amountMinor: -100, rawDescription: 'FEE' },
      { bookingDate: '2025-03-05', amountMinor: -700, rawDescription: 'COOP' },
      { bookingDate: '2025-03-15', amountMinor: 9_000, rawDescription: 'AFTER' },
    ]);
    return { current, ids };
  }

  it("sums the Period's money in and money out, only within its days", async () => {
    const { current } = await threeMonths();

    const ledger = await yearToDate(current.id);

    expect(ledger.period).toEqual({ from: '2025-01-01', to: '2025-03-10' });
    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([6_000, -3_100]);
  });

  it('groups every row under its calendar month, a last month to date included', async () => {
    const { current, ids } = await threeMonths();
    const [, jan15, jan20, feb3, feb10a, feb10b, mar5] = ids;

    const ledger = await yearToDate(current.id);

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
        key: '2025-01',
        span: { from: '2025-01-01', to: '2025-01-31' },
        money: [1_000, -300],
        closing: { date: '2025-01-31', balanceMinor: 90_700 },
        rows: [jan15, jan20],
      },
      {
        key: '2025-02',
        span: { from: '2025-02-01', to: '2025-02-28' },
        money: [5_000, -2_100],
        closing: { date: '2025-02-28', balanceMinor: 93_600 },
        rows: [feb3, feb10a, feb10b],
      },
      {
        key: '2025-03',
        span: { from: '2025-03-01', to: '2025-03-10' },
        money: [0, -700],
        closing: { date: '2025-03-10', balanceMinor: 92_900 },
        rows: [mar5],
      },
    ]);
    expect(ledger.months.flatMap((month) => month.rows)).toEqual(ledger.rows);
  });

  it('sets apart a first month starting after the 1st and a last month to date', async () => {
    const { current } = await threeMonths();

    // All time starts at the first Transaction, on 5 December.
    const ledger = await readLedger(t.ctx, {
      accountId: current.id,
      preset: 'all-time',
      today: '2025-03-10',
    });

    expect(ledger.months.map((month) => [month.key, month.isPartialStart, month.isToDate])).toEqual(
      [
        ['2024-12', true, false],
        ['2025-01', false, false],
        ['2025-02', false, false],
        ['2025-03', false, true],
      ],
    );
  });

  it('sets apart no month when the Period runs from a 1st to a month end', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2024-11-01', amountMinor: -1_000, rawDescription: 'FIRST' },
    ]);

    // Last 12 months on 31 October 2025: from 1 November 2024, twelve whole months.
    const ledger = await lastTwelveMonths(t.ctx, current.id);

    expect(ledger.months).toHaveLength(12);
    expect(ledger.months.some((month) => month.isPartialStart || month.isToDate)).toBe(false);
  });

  it("closes each month on the Account's computed balance at its end", async () => {
    const { current } = await threeMonths();
    const computedOn = async (date: string) =>
      (await listAccountBalances(t.ctx, { date })).find((b) => b.account.id === current.id)!
        .balanceMinor;

    const ledger = await yearToDate(current.id);

    for (const month of ledger.months) {
      expect(month.closing.balanceMinor).toBe(await computedOn(month.closing.date));
    }
    expect(ledger.months.at(-1)!.closing).toEqual(ledger.closing);
  });

  it('lists a month with no rows, its closing balance carried over', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2024-12-01', amountMinor: -500, rawDescription: 'BEFORE' },
      { bookingDate: '2025-01-15', amountMinor: -1_000, rawDescription: 'JANUARY' },
    ]);

    const ledger = await yearToDate(current.id);

    expect(
      ledger.months.map((month) => [
        month.key,
        month.moneyInMinor,
        month.moneyOutMinor,
        month.closing.balanceMinor,
        month.rows.length,
      ]),
    ).toEqual([
      ['2025-01', 0, -1_000, 98_500, 1],
      ['2025-02', 0, 0, 98_500, 0],
      ['2025-03', 0, 0, 98_500, 0],
    ]);
  });

  it("counts the Account's opening balance in the month's closing balance, not as money in", async () => {
    const current = await ledgerAccount(t.ctx, 'Current', {
      openingBalanceMinor: 40_000,
      openingDate: '2025-02-20',
    });
    // Imported before the opening date, ahead of the Period.
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2024-12-01', amountMinor: -500, rawDescription: 'BEFORE' },
      { bookingDate: '2025-02-25', amountMinor: 3_000, rawDescription: 'GIFT' },
    ]);

    const ledger = await yearToDate(current.id);
    const february = ledger.months.find((month) => month.key === '2025-02')!;

    expect(february.rows.map((row) => row.kind)).toEqual(['accountOpening', 'transaction']);
    expect([february.moneyInMinor, february.moneyOutMinor]).toEqual([3_000, 0]);
    expect(february.closing.balanceMinor).toBe(42_500);
    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([3_000, 0]);
  });

  it('groups a snapshot-only Ledger by month, snapshot changes moving no money', async () => {
    const loan = await ledgerAccount(t.ctx, 'Loan', {
      openingBalanceMinor: -500_000,
      openingDate: '2024-01-01',
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2024-12-01',
      balanceMinor: -400_000,
    });
    const jan20 = await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-01-20',
      balanceMinor: -390_000,
    });
    const mar5 = await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-03-05',
      balanceMinor: -395_000,
    });

    const ledger = await yearToDate(loan.id);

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
      ['2025-01', 0, 0, -390_000, [jan20.id]],
      ['2025-02', 0, 0, -390_000, []],
      ['2025-03', 0, 0, -395_000, [mar5.id]],
    ]);
    expect(ledger.months.flatMap((month) => month.rows)).toEqual(ledger.rows);
    expect(ledger.months.at(-1)!.closing).toEqual(ledger.closing);
  });

  it("closes a snapshot-only Ledger's months on the computed balance", async () => {
    const loan = await ledgerAccount(t.ctx, 'Loan', {
      openingBalanceMinor: -500_000,
      openingDate: '2024-01-01',
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2024-12-01',
      balanceMinor: -498_000,
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-02-20',
      balanceMinor: -495_000,
    });
    const computedOn = async (date: string) =>
      (await listAccountBalances(t.ctx, { date })).find((b) => b.account.id === loan.id)!
        .balanceMinor;

    const ledger = await yearToDate(loan.id);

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
      { bookingDate: '2024-09-20', amountMinor: -1_000, rawDescription: 'SEPTEMBER' },
      { bookingDate: '2025-10-15', amountMinor: 2_000, rawDescription: 'OCTOBER' },
    ]);

    const twelve = await lastTwelveMonths(t.ctx, current.id);
    const allTime = await readLedger(t.ctx, {
      accountId: current.id,
      preset: 'all-time',
      today: TODAY,
    });

    expect(twelve.months).toHaveLength(12);
    expect(twelve.months[0]!.period).toEqual({ from: '2024-11-01', to: '2024-11-30' });
    expect(twelve.months.at(-1)!.period).toEqual({ from: '2025-10-01', to: '2025-10-31' });
    expect([twelve.moneyInMinor, twelve.moneyOutMinor]).toEqual([2_000, 0]);
    expect(allTime.months).toHaveLength(14);
    expect(allTime.months[0]!.period.from).toBe('2024-09-20');
    expect([allTime.moneyInMinor, allTime.moneyOutMinor]).toEqual([2_000, -1_000]);
  });

  it('shows a quiet Period as months with no money, closing on the opening balance', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2024-10-15', amountMinor: -10_000, rawDescription: 'BEFORE' },
    ]);

    const ledger = await lastTwelveMonths(t.ctx, current.id);

    expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([0, 0]);
    expect(ledger.opening.balanceMinor).toBe(90_000);
    expect(ledger.months.map((month) => month.closing.balanceMinor)).toEqual(
      Array.from({ length: 12 }, () => 90_000),
    );
  });
});

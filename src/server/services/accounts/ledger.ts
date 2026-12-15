import { z } from 'zod';
import { isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import type { Queryable } from '@/server/db/client';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { BASE_CURRENCY, loadRateTable, type ChfValue } from '../fx';
import { addDays, swissToday } from '../fx/dates';
import { intersect, periodSpan, periodsIn, type DateSpan } from '../reporting/periods';
import { nativeBalancesAt } from './balances';
import { loadLedgerChecks, withChecks, type LedgerCheckRow } from './ledger-checks';
import { resolveLedgerPeriod } from './ledger-period';
import { getAccount, hasTransactions, type Account } from '.';

/**
 * The Ledger of an Account (GLOSSARY: Ledger): its Transactions over one Period, oldest first,
 * each with the balance after it, between the opening and the closing balance. Balances are the
 * app's computed balance (ADR-0014), never re-anchored on a Statement balance.
 */

/** A balance at the end of a day, in the Account's own Currency. */
export interface LedgerBalance {
  date: string;
  balanceMinor: number;
}

/**
 * How a Ledger row's Transaction is classified, first match wins: a Transfer side (whole), a
 * Split (its lines, a Transfer line among them or not), a Category, else Unclassified.
 */
export type LedgerClassification =
  | {
      kind: 'transfer';
      /** `to` the other Account when money left this one, `from` it when money came in. */
      direction: 'to' | 'from';
      /** The Account of the Transfer's other side (a whole Transaction or a Split line). */
      accountName: string;
    }
  | { kind: 'split'; lineCount: number }
  | { kind: 'category'; name: string }
  | { kind: 'unclassified' };

/** A Transaction's row in the Ledger. */
export interface LedgerTransactionRow {
  kind: 'transaction';
  id: string;
  /** Its booking date. Every row has a `date`, the day it stands at. */
  date: string;
  /** Its Payee's name, else the bank's raw description (possibly empty). */
  name: string;
  classification: LedgerClassification;
  /** Signed, in minor units of the Account's Currency: money in above zero. */
  amountMinor: number;
  /** The Account's balance just after this Transaction. */
  balanceAfterMinor: number;
}

/**
 * The Account's opening balance, on its opening date when that falls within the Period: from
 * then on it counts in the balance (before that day's Transactions), so the running balance
 * meets the closing balance.
 */
export interface LedgerAccountOpeningRow {
  kind: 'accountOpening';
  date: string;
  amountMinor: number;
  balanceAfterMinor: number;
}

/**
 * A Balance snapshot's row, in the Ledger of an Account with no Transactions: the balance the
 * bank stated at the end of its day, and the change since the balance before it.
 */
export interface LedgerSnapshotRow {
  kind: 'snapshot';
  id: string;
  date: string;
  /** The change since the row before (or the opening balance). */
  amountMinor: number;
  /** The snapshot's balance. */
  balanceAfterMinor: number;
}

/** A row that moves the balance, with the balance after it. */
export type LedgerMovementRow = LedgerTransactionRow | LedgerAccountOpeningRow | LedgerSnapshotRow;

/** One row of the Ledger, in Ledger order. */
export type LedgerRow = LedgerMovementRow | LedgerCheckRow;

export type { LedgerGapRow, LedgerStatementBalanceRow } from './ledger-checks';

/**
 * What the Ledger is made of: Transactions; Balance snapshots for an Account that has none
 * (such as a loan); or nothing yet, for an Account with neither.
 */
export type LedgerMode = 'transactions' | 'snapshots' | 'empty';

export interface Ledger {
  account: Account;
  preset: PeriodPreset;
  mode: LedgerMode;
  /** The presets offered: none starting before the Account's first Transaction or snapshot. */
  presets: PeriodPreset[];
  /** The Period's first and last day, both included. */
  period: DateSpan;
  /** The Account's latest Transaction's or Balance snapshot's date, in or out of the Period. */
  latestDate: string | null;
  /** The balance at the end of the day before the Period. */
  opening: LedgerBalance;
  /** The balance at the end of the Period's last day. */
  closing: LedgerBalance;
  /** The opening and closing balances in CHF, for a non-CHF Account only (else null). */
  chf: LedgerChf | null;
  /** The Period's money in: its Transactions above zero, summed. */
  moneyInMinor: number;
  /** The Period's money out: its Transactions below zero, summed (zero or below). */
  moneyOutMinor: number;
  /** The Period's calendar months, oldest first: together they hold every row, unpaged. */
  months: LedgerMonth[];
  rows: LedgerRow[];
}

/**
 * The opening and closing balances valued in the Base currency at their date's FX rate (or the
 * most recent earlier one), each with the rate used: null where no rate exists, never zero.
 */
export interface LedgerChf {
  opening: ChfValue | null;
  closing: ChfValue | null;
}

/** Money in and money out of some rows. */
interface LedgerMoney {
  moneyInMinor: number;
  moneyOutMinor: number;
}

/**
 * A calendar month of the Ledger's Period. The first and last may be partial: their span, totals
 * and rows only cover the days within the Period.
 */
export interface LedgerMonth extends LedgerMoney {
  /** The month, as `YYYY-MM`. */
  key: string;
  /** The month's days within the Period, both included. */
  period: DateSpan;
  /** The first month, when the Period starts after its 1st (GLOSSARY: Period). */
  isPartialStart: boolean;
  /** The last month, when the Period ends today before the month's last day: "to date". */
  isToDate: boolean;
  /** The computed balance at the end of the month's last day within the Period. */
  closing: LedgerBalance;
  /** The month's rows, in Ledger order. */
  rows: LedgerRow[];
}

/** A month of the Period, clipped to it, and whether it is cut at either end. */
type MonthSpan = Pick<LedgerMonth, 'key' | 'period' | 'isPartialStart' | 'isToDate'>;

/** The Period's calendar months, each clipped to the Period. */
function monthSpansOf(period: DateSpan): MonthSpan[] {
  return periodsIn(period, 'month').map((key) => {
    const whole = periodSpan(key, 'month');
    return {
      key,
      period: intersect(whole, period)!,
      isPartialStart: period.from > whole.from,
      isToDate: period.to < whole.to,
    };
  });
}

/** The rows grouped under their months, with each month's totals and closing balance. */
function monthsOf(
  spans: readonly MonthSpan[],
  closingsMinor: readonly number[],
  rows: readonly LedgerRow[],
): LedgerMonth[] {
  return spans.map((span, index) => {
    const { period } = span;
    const monthRows = rows.filter((row) => row.date >= period.from && row.date <= period.to);
    return {
      ...span,
      ...moneyOf(monthRows),
      closing: { date: period.to, balanceMinor: closingsMinor[index]! },
      rows: monthRows,
    };
  });
}

/**
 * The money in and out of the Transaction rows among `rows`. Only Transactions move money: the
 * Account's opening balance (and any other row kind) counts in the balance, not as money in.
 */
function moneyOf(rows: readonly LedgerRow[]): LedgerMoney {
  let moneyInMinor = 0;
  let moneyOutMinor = 0;
  for (const row of rows) {
    if (row.kind !== 'transaction') continue;
    if (row.amountMinor > 0) moneyInMinor += row.amountMinor;
    else moneyOutMinor += row.amountMinor;
  }
  return { moneyInMinor, moneyOutMinor };
}

const ledgerInput = z.object({
  accountId: z.uuid({ error: 'Account must be a UUID' }),
  /** The preset asked for; none for the one the Ledger opens on. */
  preset: z.custom<PeriodPreset>(isPeriodPreset, { error: 'Unknown Period preset' }).optional(),
  today: z.iso.date({ error: 'Today must be a date (YYYY-MM-DD)' }).optional(),
});

export type LedgerInput = z.input<typeof ledgerInput>;

type TransactionLine = Omit<LedgerTransactionRow, 'kind' | 'balanceAfterMinor'>;

/** A Transaction as read, before its classification is summed up. */
interface TransactionRecord extends Omit<TransactionLine, 'classification'> {
  categoryName: string | null;
  splitLineCount: number;
  /** For a whole-Transaction Transfer side: the Account of the other side. */
  transferAccountName: string | null;
}

/**
 * The Account of each Transfer side's other side: a whole Transaction, or a Split line, whose
 * Account is its Transaction's. Both sides are always on different Accounts.
 */
const TRANSFER_ACCOUNT = `(
  SELECT a.name FROM (
    SELECT o.transfer_id, o.account_id FROM "transaction" o
    UNION ALL
    SELECT sl.transfer_id, parent.account_id FROM split_line sl
    JOIN "transaction" parent ON parent.id = sl.transaction_id) side
  JOIN account a ON a.id = side.account_id
  WHERE side.transfer_id = t.transfer_id AND side.account_id <> t.account_id
  LIMIT 1)`;

/** The Account's Transactions booked within `period`, in Ledger order. */
async function transactionsIn(
  db: Queryable,
  accountId: string,
  { from, to }: DateSpan,
): Promise<TransactionRecord[]> {
  const result = await db.query<TransactionRecord>(
    `SELECT t.id, t.booking_date AS date, coalesce(p.name, t.raw_description) AS name,
            t.amount_minor AS "amountMinor", c.name AS "categoryName",
            (SELECT count(*)::integer FROM split_line sl WHERE sl.transaction_id = t.id)
              AS "splitLineCount",
            CASE WHEN t.transfer_id IS NOT NULL THEN ${TRANSFER_ACCOUNT} END
              AS "transferAccountName"
     FROM "transaction" t
     LEFT JOIN payee p ON p.id = t.payee_id
     LEFT JOIN category c ON c.id = t.category_id
     WHERE t.account_id = $1 AND t.booking_date BETWEEN $2 AND $3
     ORDER BY t.booking_date, t.entry_order`,
    [accountId, from, to],
  );
  return result.rows;
}

/** A Balance snapshot as read. */
interface SnapshotRecord {
  id: string;
  date: string;
  balanceMinor: number;
}

/** The Account's Balance snapshots within `period`, oldest first. */
async function snapshotsIn(
  db: Queryable,
  accountId: string,
  { from, to }: DateSpan,
): Promise<SnapshotRecord[]> {
  const result = await db.query<SnapshotRecord>(
    `SELECT id, date, balance_minor AS "balanceMinor" FROM balance_snapshot
     WHERE account_id = $1 AND date BETWEEN $2 AND $3 ORDER BY date`,
    [accountId, from, to],
  );
  return result.rows;
}

/** A Transaction's classification, in the order the Transactions list labels it. */
function classificationOf(record: TransactionRecord): LedgerClassification {
  if (record.transferAccountName !== null) {
    const direction = record.amountMinor < 0 ? 'to' : 'from';
    return { kind: 'transfer', direction, accountName: record.transferAccountName };
  }
  if (record.splitLineCount > 0) return { kind: 'split', lineCount: record.splitLineCount };
  if (record.categoryName !== null) return { kind: 'category', name: record.categoryName };
  return { kind: 'unclassified' };
}

/** The record as a Transaction line, its classification summed up. */
function lineOf(record: TransactionRecord): TransactionLine {
  const { id, date, name, amountMinor } = record;
  return { id, date, name, amountMinor, classification: classificationOf(record) };
}

/** A row before the running balance is carried to it. */
type WithoutBalance<Row> = Row extends unknown ? Omit<Row, 'balanceAfterMinor'> : never;
type Movement = WithoutBalance<LedgerMovementRow>;

/**
 * The Transactions as movements in Ledger order, with the Account's opening balance before the
 * Transactions of its opening date when that date falls within the Period.
 */
function movementsOf(
  account: Account,
  period: DateSpan,
  lines: readonly TransactionLine[],
): Movement[] {
  const transactions = lines.map((line): Movement => ({ kind: 'transaction', ...line }));
  const { openingDate } = account;
  if (!openingDate || openingDate < period.from || openingDate > period.to) return transactions;
  const at = lines.findIndex((line) => line.date >= openingDate);
  const index = at === -1 ? lines.length : at;
  const opening: Movement = {
    kind: 'accountOpening',
    date: openingDate,
    amountMinor: account.openingBalanceMinor,
  };
  return [...transactions.slice(0, index), opening, ...transactions.slice(index)];
}

/** Each movement as a row, with the running balance carried forward from `openingMinor`. */
function withRunningBalance(
  movements: readonly Movement[],
  openingMinor: number,
): LedgerMovementRow[] {
  let balanceMinor = openingMinor;
  return movements.map((movement) => {
    balanceMinor += movement.amountMinor;
    return { ...movement, balanceAfterMinor: balanceMinor };
  });
}

/** The opening and closing balances in CHF, or null for a CHF Account (no duplicate). */
async function chfOf(
  ctx: ServiceContext,
  currency: string,
  opening: LedgerBalance,
  closing: LedgerBalance,
): Promise<LedgerChf | null> {
  if (currency === BASE_CURRENCY) return null;
  const rates = await loadRateTable(ctx, {
    currencies: [currency],
    from: opening.date,
    to: closing.date,
  });
  const valueOf = ({ balanceMinor, date }: LedgerBalance) =>
    rates.toChf(balanceMinor, currency, date);
  return { opening: valueOf(opening), closing: valueOf(closing) };
}

/**
 * The rows of an Account with no Transactions: its Balance snapshots in the Period (`snapshots`), each with
 * the change since the balance before. Its Period starts at its first snapshot at the earliest,
 * so its opening balance, which counts only until a snapshot stands (ADR-0014), is never a row:
 * it is in the balance on top or replaced by a snapshot.
 */
function snapshotRows(
  snapshots: readonly SnapshotRecord[],
  openingMinor: number,
): LedgerMovementRow[] {
  return snapshots.map(({ id, date, balanceMinor }, index) => ({
    kind: 'snapshot',
    id,
    date,
    amountMinor: balanceMinor - (index === 0 ? openingMinor : snapshots[index - 1]!.balanceMinor),
    balanceAfterMinor: balanceMinor,
  }));
}

/**
 * The computed balances a Ledger stands on (ADR-0014): at the end of the day before the Period,
 * of its last day and of each month's last day within it.
 */
async function balancesOf(
  db: Queryable,
  account: Account,
  period: DateSpan,
  monthSpans: readonly { period: DateSpan }[],
): Promise<{ opening: LedgerBalance; closing: LedgerBalance; monthClosingsMinor: number[] }> {
  const dayBefore = addDays(period.from, -1);
  const [openingMinor, closingMinor, ...monthClosingsMinor] = await nativeBalancesAt(db, [
    { account, date: dayBefore },
    { account, date: period.to },
    ...monthSpans.map((month) => ({ account, date: month.period.to })),
  ]);
  return {
    opening: { date: dayBefore, balanceMinor: openingMinor! },
    closing: { date: period.to, balanceMinor: closingMinor! },
    monthClosingsMinor,
  };
}

/** Whether the Account has Transactions, else Balance snapshots, else nothing yet. */
async function modeOf(db: Queryable, account: Account): Promise<LedgerMode> {
  if (await hasTransactions(db, account.id)) return 'transactions';
  return account.balanceSnapshotDate !== null ? 'snapshots' : 'empty';
}

/**
 * The rows that move the balance: Balance snapshots for a snapshot-only Account, else its
 * Transactions with its opening balance. Snapshot rows are no Transactions: they move the balance
 * (and so each month's closing balance) but count as neither money in nor money out (`moneyOf`).
 */
async function movementRowsOf(
  db: Queryable,
  account: Account,
  mode: LedgerMode,
  period: DateSpan,
  openingMinor: number,
): Promise<LedgerMovementRow[]> {
  if (mode === 'snapshots') {
    return snapshotRows(await snapshotsIn(db, account.id, period), openingMinor);
  }
  const records = await transactionsIn(db, account.id, period);
  return withRunningBalance(movementsOf(account, period, records.map(lineOf)), openingMinor);
}

/**
 * The Ledger of one Account over the Period a preset gives on `today` (default: Swiss today), or
 * the one it opens on when no offered preset is asked for (`resolveLedgerPeriod`).
 */
export async function readLedger(ctx: ServiceContext, options: LedgerInput): Promise<Ledger> {
  const input = parseInput(ledgerInput, options);
  const account = await getAccount(ctx, input.accountId);
  const today = input.today ?? swissToday();
  const { presets, preset, period, latestDate } = await resolveLedgerPeriod(
    ctx.db,
    account,
    input.preset,
    today,
  );
  const monthSpans = monthSpansOf(period);
  const [{ opening, closing, monthClosingsMinor }, mode, checks] = await Promise.all([
    balancesOf(ctx.db, account, period, monthSpans),
    modeOf(ctx.db, account),
    loadLedgerChecks(ctx, account, period),
  ]);
  const movements = await movementRowsOf(ctx.db, account, mode, period, opening.balanceMinor);
  // Statement balance and Gap rows move neither: they stand in their day's month, outside its
  // totals.
  const rows = withChecks(movements, opening.balanceMinor, checks);
  return {
    account,
    preset,
    mode,
    presets,
    period,
    latestDate,
    opening,
    closing,
    chf: await chfOf(ctx, account.currency, opening, closing),
    ...moneyOf(rows),
    months: monthsOf(monthSpans, monthClosingsMinor, rows),
    rows,
  };
}

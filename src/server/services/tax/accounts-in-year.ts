/**
 * What the Tax file reads of the household's Accounts over one Tax year: which ones took part in it,
 * and how their Statement balances compare with the app's own.
 */

import { addDays } from '@/lib/dates';
import type { TaxYearDates } from '@/lib/tax/year';
import type { Queryable } from '@/server/db/client';
import { listAccounts, type Account } from '../accounts';
import { readBalancesAt, type NativeBalance } from '../accounts/balances';
import { listBalanceSnapshotsBetween, type SnapshotCheck } from '../balance-snapshots';
import { dataStartOf, loadCoverageOf } from '../completeness/coverage';
import type { ServiceContext } from '../context';

type Days = Pick<TaxYearDates, 'from' | 'to'>;

/** An Account with its balance at the end of the last day read, as its own page shows it. */
export interface AccountInYear extends NativeBalance {
  account: Account;
}

/**
 * The Accounts opened by the end of `date`, in `listAccounts` order. One with no opening date and no
 * opening balance opened on its first Transaction, Balance snapshot or day an Import covers. With an
 * opening balance, or no such day, its start is unknown: it counts as open rather than be hidden.
 */
export async function listAccountsOpenedBy(ctx: ServiceContext, date: string): Promise<Account[]> {
  const accounts = await listAccounts(ctx);
  const undated = accounts.filter(
    ({ openingDate, openingBalanceMinor }) => openingDate === null && openingBalanceMinor === 0,
  );
  const firstDays = await loadFirstDays(
    ctx.db,
    undated.map(({ id }) => id),
  );
  return accounts.filter(({ id, openingDate }) => {
    const openedOn = openingDate ?? firstDays.get(id) ?? null;
    return openedOn === null || openedOn <= date;
  });
}

/** The first day each of these Accounts shows any sign of being open; none for one with no sign. */
async function loadFirstDays(
  db: Queryable,
  accountIds: readonly string[],
): Promise<Map<string, string>> {
  const [dated, coverage] = await Promise.all([
    db.query<{ accountId: string; date: string }>(
      `SELECT account_id AS "accountId", min(booking_date) AS date
       FROM "transaction" WHERE account_id = ANY($1::uuid[]) GROUP BY account_id
       UNION ALL
       SELECT account_id, min(date)
       FROM balance_snapshot WHERE account_id = ANY($1::uuid[]) GROUP BY account_id`,
      [accountIds],
    ),
    loadCoverageOf(db, accountIds),
  ]);
  const imported = [...Map.groupBy(coverage, ({ accountId }) => accountId)].flatMap(
    ([accountId, imports]) => {
      const date = dataStartOf(imports);
      return date === null ? [] : [{ accountId, date }];
    },
  );
  // The earliest day of each Account is set last, and stands
  const days = [...dated.rows, ...imported].toSorted((a, b) => b.date.localeCompare(a.date));
  return new Map(days.map(({ accountId, date }) => [accountId, date]));
}

/**
 * The Accounts that took part in a Tax year, of every kind, in `listAccounts` order: opened by the
 * last day read (`listAccountsOpenedBy`), and either not archived, or with a balance or a Transaction in the year. An
 * archive date only says when the Account was archived, not when it closed, so it is never read as
 * one.
 */
export async function listAccountsInYear(
  ctx: ServiceContext,
  days: Days,
): Promise<AccountInYear[]> {
  const opened = await listAccountsOpenedBy(ctx, days.to);
  const balancesOn = (date: string) =>
    readBalancesAt(
      ctx.db,
      opened.map((account) => ({ account, date })),
    );
  const [before, closing, active] = await Promise.all([
    balancesOn(addDays(days.from, -1)),
    balancesOn(days.to),
    accountsActiveIn(ctx.db, days),
  ]);
  return opened.flatMap((account, index) => {
    const balance = closing[index]!;
    const isListed =
      account.archivedAt === null ||
      before[index]!.balanceMinor !== 0 ||
      balance.balanceMinor !== 0 ||
      active.has(account.id);
    return isListed ? [{ account, ...balance }] : [];
  });
}

/** Accounts with a Transaction, or a sign of money held, dated in the year. */
async function accountsActiveIn(db: Queryable, { from, to }: Days): Promise<Set<string>> {
  const result = await db.query<{ accountId: string }>(
    `SELECT account_id AS "accountId" FROM "transaction" WHERE booking_date BETWEEN $1 AND $2
     UNION
     SELECT account_id FROM balance_snapshot
     WHERE date BETWEEN $1 AND $2 AND balance_minor <> 0
     UNION
     SELECT id FROM account
     WHERE opening_date BETWEEN $1 AND $2 AND opening_balance_minor <> 0`,
    [from, to],
  );
  return new Set(result.rows.map(({ accountId }) => accountId));
}

/** A Statement balance compared with the app's own balance that day, in the Account's Currency. */
export interface StatementCheck {
  accountId: string;
  date: string;
  /** What the Bank says. */
  balanceMinor: number;
  /** What the app says, as the Account's own page shows it. */
  computedMinor: number;
  /** computed − statement: positive when the app holds more than the Bank says. */
  differenceMinor: number;
  source: 'import' | 'snapshot';
}

/**
 * Every Statement balance of the given Accounts dated in the year, oldest first per Account, each
 * checked on its own day: the closing balances of Imports and the Balance snapshots. One day has
 * one, as in the Completeness check: the latest Import's before a Balance snapshot's.
 */
export async function checkStatementBalances(
  ctx: ServiceContext,
  accountsInYear: readonly AccountInYear[],
  days: Days,
): Promise<StatementCheck[]> {
  const byId = new Map(accountsInYear.map(({ account }) => [account.id, account]));
  const [snapshots, closings] = await Promise.all([
    listBalanceSnapshotsBetween(ctx, days),
    checkClosingBalances(ctx.db, byId, days),
  ]);
  const checks = [
    ...snapshots.filter(({ accountId }) => byId.has(accountId)).map(snapshotCheck),
    ...closings,
  ];
  // The last one of a day stands: Imports come after Balance snapshots, the latest Import last.
  const byDay = new Map(checks.map((check) => [`${check.accountId} ${check.date}`, check]));
  return [...byDay.values()].toSorted(
    (a, b) => a.accountId.localeCompare(b.accountId) || a.date.localeCompare(b.date),
  );
}

/** With no Transactions, the Balance snapshot is the Account's balance: nothing can differ. */
function snapshotCheck(snapshot: SnapshotCheck): StatementCheck {
  const { accountId, date, balanceMinor, computedMinor, differenceMinor } = snapshot;
  return {
    accountId,
    date,
    balanceMinor,
    computedMinor: computedMinor ?? balanceMinor,
    differenceMinor: differenceMinor ?? 0,
    source: 'snapshot',
  };
}

/** The Accounts that took part in a Tax year, with every Statement balance checked in it. */
export interface AccountsAndStatements {
  accountsInYear: AccountInYear[];
  statements: StatementCheck[];
}

/** Reads both once, for the balances and the problems of one Tax file. */
export async function loadAccountsAndStatements(
  ctx: ServiceContext,
  days: Days,
): Promise<AccountsAndStatements> {
  const accountsInYear = await listAccountsInYear(ctx, days);
  return {
    accountsInYear,
    statements: await checkStatementBalances(ctx, accountsInYear, days),
  };
}

/** The closing balances of Imports dated in the year, the latest Import last. */
async function checkClosingBalances(
  db: Queryable,
  byId: ReadonlyMap<string, Account>,
  { from, to }: Days,
): Promise<StatementCheck[]> {
  const imports = await loadCoverageOf(db, [...byId.keys()]);
  const closings = imports
    .toSorted((a, b) => a.importedAt.getTime() - b.importedAt.getTime())
    .flatMap(({ accountId, to: date, closingBalanceMinor }) => {
      const account = byId.get(accountId);
      if (!account || date === null || closingBalanceMinor === null) return [];
      if (date < from || date > to) return [];
      return [{ account, date, balanceMinor: closingBalanceMinor }];
    });
  const computed = await readBalancesAt(db, closings);
  return closings.map(({ account, date, balanceMinor }, index) => {
    const computedMinor = computed[index]!.balanceMinor;
    const differenceMinor = computedMinor - balanceMinor;
    return {
      accountId: account.id,
      date,
      balanceMinor,
      computedMinor,
      differenceMinor,
      source: 'import',
    };
  });
}

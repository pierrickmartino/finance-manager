import type { Account } from '../accounts';
import { isOpenOn, nativeBalancesAt, type DatedAccount } from '../accounts/balances';
import type { ServiceContext } from '../context';
import type { RateTable } from '../fx';
import { addDays } from '../fx/dates';
import type { DateSpan } from '../reporting/periods';
import { sum } from './figures';

/**
 * What moved the balance of any Account, whatever its Currency: its Transactions, its opening
 * balance and its Balance snapshots, each on its day. The FX effect (./fx-effect) values them for
 * the Accounts outside the Base currency; Other balance changes (./other-balance-changes) are
 * traced to them for every Account.
 */

/** An amount in or out of an Account, in its Currency, at the end of `date`. */
export interface Movement {
  accountId: string;
  date: string;
  amountMinor: number;
}

/** A change of balance that is not a Transaction, and which of the two it is. */
export interface OtherMovement extends Movement {
  kind: 'openingBalance' | 'balanceSnapshot';
}

/** What moved some Accounts between the first and the last of the dates asked. */
export interface BalanceMovements {
  transactions: Movement[];
  others: OtherMovement[];
  /** An Account's native balance at the end of one of the dates; nothing before it opened. */
  balanceAt: (at: DatedAccount) => number;
}

/** Every Transaction of the Accounts booked after `from`, up to and including `to`. */
async function transactionsWithin(
  ctx: ServiceContext,
  accounts: readonly Account[],
  { from, to }: DateSpan,
): Promise<Movement[]> {
  const result = await ctx.db.query<Movement>(
    `SELECT account_id AS "accountId", booking_date AS date, amount_minor AS "amountMinor"
     FROM "transaction"
     WHERE account_id = ANY($1::uuid[]) AND booking_date > $2 AND booking_date <= $3`,
    [accounts.map((account) => account.id), from, to],
  );
  return result.rows;
}

/** The days after `from`, up to `to`, a snapshot-only Account has a Balance snapshot. */
async function snapshotDaysWithin(
  ctx: ServiceContext,
  accounts: readonly Account[],
  { from, to }: DateSpan,
): Promise<DatedAccount[]> {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const result = await ctx.db.query<{ accountId: string; date: string }>(
    `SELECT account_id AS "accountId", date FROM balance_snapshot
     WHERE account_id = ANY($1::uuid[]) AND date > $2 AND date <= $3`,
    [
      accounts.filter((account) => account.balanceSnapshotDate).map((account) => account.id),
      from,
      to,
    ],
  );
  return result.rows.map(({ accountId, date }) => ({ account: byId.get(accountId)!, date }));
}

/** Each Account's native balance at the end of each of `asked`, nothing before it opened. */
async function balancesAt(
  ctx: ServiceContext,
  asked: readonly DatedAccount[],
): Promise<(at: DatedAccount) => number> {
  const open = asked.filter(({ account, date }) => isOpenOn(account, date));
  const balances = await nativeBalancesAt(ctx.db, open);
  const byKey = new Map(
    open.map(({ account, date }, index) => [`${account.id}|${date}`, balances[index]!]),
  );
  return ({ account, date }) => byKey.get(`${account.id}|${date}`) ?? 0;
}

/**
 * The changes of balance that are not Transactions, each on its day: the opening balance and the
 * Balance snapshots, as the day's change less the day's Transactions. A Balance snapshot dated on
 * the opening day adds nothing: that day's change is already the opening balance's.
 */
async function otherMovements(
  ctx: ServiceContext,
  accounts: readonly Account[],
  span: DateSpan,
  transactions: readonly Movement[],
): Promise<OtherMovement[]> {
  const { from, to } = span;
  const openings = accounts
    .filter(({ openingDate }) => openingDate !== null && openingDate > from && openingDate <= to)
    .map((account) => ({
      account,
      date: account.openingDate!,
      kind: 'openingBalance' as const,
    }));
  const snapshots = (await snapshotDaysWithin(ctx, accounts, span)).filter(
    ({ account, date }) => date !== account.openingDate,
  );
  const days = [
    ...openings,
    ...snapshots.map((day) => ({ ...day, kind: 'balanceSnapshot' as const })),
  ];
  const balanceAt = await balancesAt(
    ctx,
    days.flatMap(({ account, date }) => [
      { account, date },
      { account, date: addDays(date, -1) },
    ]),
  );
  const booked = (accountId: string, date: string): number =>
    sum(
      transactions
        .filter((movement) => movement.accountId === accountId && movement.date === date)
        .map((movement) => movement.amountMinor),
    );
  return days.map(({ account, date, kind }) => ({
    kind,
    accountId: account.id,
    date,
    amountMinor:
      balanceAt({ account, date }) -
      balanceAt({ account, date: addDays(date, -1) }) -
      (account.balanceSnapshotDate ? 0 : booked(account.id, date)),
  }));
}

/** What moved `accounts` between the first and the last of `dates` (oldest first). */
export async function loadBalanceMovements(
  ctx: ServiceContext,
  accounts: readonly Account[],
  dates: readonly string[],
): Promise<BalanceMovements> {
  const span: DateSpan = { from: dates[0]!, to: dates.at(-1)! };
  const [transactions, balanceAt] = await Promise.all([
    transactionsWithin(ctx, accounts, span),
    balancesAt(
      ctx,
      accounts.flatMap((account) => dates.map((date) => ({ account, date }))),
    ),
  ]);
  const others = await otherMovements(ctx, accounts, span, transactions);
  return { transactions, others, balanceAt };
}

/** An amount in CHF at its date's rate; a zero needs no rate; null with no rate. */
export const valued =
  (rates: RateTable, currency: string) =>
  (amountMinor: number, date: string): number | null =>
    amountMinor === 0 ? 0 : (rates.toChf(amountMinor, currency, date)?.amountMinor ?? null);

/**
 * One Account's FX effect per stretch between `dates`; null for a stretch whose balance at either
 * end, or an amount within, has no FX rate. Net worth leaves such a balance out of its point, so
 * the stretch's change is an Other balance change; the Account's other stretches still count.
 */
export function accountSteps(
  account: Account,
  dates: readonly string[],
  balanceAt: (at: DatedAccount) => number,
  movements: readonly Movement[],
  rates: RateTable,
): (number | null)[] {
  const chf = valued(rates, account.currency);
  return dates.slice(1).map((end, index) => {
    const start = dates[index]!;
    const amounts = movements
      .filter((movement) => movement.date > start && movement.date <= end)
      .map((movement) => chf(movement.amountMinor, movement.date));
    const [atStart, atEnd] = [
      chf(balanceAt({ account, date: start }), start),
      chf(balanceAt({ account, date: end }), end),
    ];
    if (atStart === null || atEnd === null || amounts.includes(null)) return null;
    return atEnd - atStart - sum(amounts as number[]);
  });
}

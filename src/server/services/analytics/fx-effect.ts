import { listAccounts, type Account } from '../accounts';
import { nativeBalancesAt, type DatedAccount } from '../accounts/balances';
import type { ServiceContext } from '../context';
import { loadRateTable, type RateTable } from '../fx';
import { BASE_CURRENCY } from '../fx/constants';
import { addDays } from '../fx/dates';
import type { DateSpan } from '../reporting/periods';
import { sum } from './figures';
import { measureTransferSlippage } from './transfer-slippage';

/**
 * The FX effect (GLOSSARY: FX effect; ADR-0041), measured rather than taken as a remainder: what
 * FX rates moving did to Net worth. For each Account outside the Base currency, its balance at a
 * stretch's start and each amount in or out of it since are valued at the rate at the stretch's
 * end instead of the rate on their own date (ADR-0002's daily rates, the rate on the date or the
 * most recent earlier one). Balances are the computed ones Net worth reads (ADR-0014).
 *
 * An amount in or out is a Transaction, whole, at its own rate as the flows convert it; or any
 * other change of balance (an opening balance, a Balance snapshot), at its date's rate. Valued so,
 * a stretch's FX effect is its Accounts' change in CHF less those amounts in CHF, and the FX
 * effects of consecutive stretches add up to that of the whole.
 *
 * Each cross-currency Transfer completed within a stretch adds its slippage against the day's FX
 * rate (./transfer-slippage).
 */

/** One part of the FX effect: an Account's, or what Transfers between Currencies gained or lost. */
export interface FxEffectPart {
  label: string;
  /** CHF minor units. */
  value: number;
}

/** The part of the cross-currency Transfers' slippage. */
export const TRANSFER_PART = 'Transfers between Currencies';

export interface FxEffect {
  /** Per stretch between consecutive dates asked, CHF minor units. */
  steps: number[];
  /** What makes it up over all the dates, nothing at zero: each Account, then the Transfers. */
  parts: FxEffectPart[];
  /** Accounts outside the Base currency left out for want of an FX rate. */
  unconverted: number;
  /** Whether any Account outside the Base currency holds or moves money over the dates. */
  isExposed: boolean;
}

/** An amount in or out of an Account, in its Currency, at the end of `date`. */
interface Movement {
  accountId: string;
  date: string;
  amountMinor: number;
}

const isOpenOn = (account: Account, date: string): boolean =>
  account.openingDate === null || account.openingDate <= date;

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
 * Balance snapshots, as the day's change less the day's Transactions.
 */
async function otherMovements(
  ctx: ServiceContext,
  accounts: readonly Account[],
  span: DateSpan,
  transactions: readonly Movement[],
): Promise<Movement[]> {
  const { from, to } = span;
  const openings = accounts
    .filter(({ openingDate }) => openingDate !== null && openingDate > from && openingDate <= to)
    .map((account) => ({ account, date: account.openingDate! }));
  const days = [...openings, ...(await snapshotDaysWithin(ctx, accounts, span))];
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
  return days.map(({ account, date }) => ({
    accountId: account.id,
    date,
    amountMinor:
      balanceAt({ account, date }) -
      balanceAt({ account, date: addDays(date, -1) }) -
      (account.balanceSnapshotDate ? 0 : booked(account.id, date)),
  }));
}

/** An amount in CHF at its date's rate; a zero needs no rate; null with no rate. */
const valued =
  (rates: RateTable, currency: string) =>
  (amountMinor: number, date: string): number | null =>
    amountMinor === 0 ? 0 : (rates.toChf(amountMinor, currency, date)?.amountMinor ?? null);

/**
 * One Account's FX effect per stretch between `dates`; null for a stretch whose balance at either
 * end, or an amount within, has no FX rate. Net worth leaves such a balance out of its point, so
 * the stretch's change is an Other balance change; the Account's other stretches still count.
 */
function accountSteps(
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

/**
 * The FX effect over each stretch between consecutive `dates` (oldest first, each read at the end
 * of its day), over every Account outside the Base currency.
 */
export async function measureFxEffect(
  ctx: ServiceContext,
  dates: readonly string[],
): Promise<FxEffect> {
  const none: FxEffect = {
    steps: dates.slice(1).map(() => 0),
    parts: [],
    unconverted: 0,
    isExposed: false,
  };
  const accounts = (await listAccounts(ctx)).filter(({ currency }) => currency !== BASE_CURRENCY);
  if (accounts.length === 0 || dates.length < 2) return none;
  const span: DateSpan = { from: dates[0]!, to: dates.at(-1)! };
  const [transactions, rates, balanceAt, slippage] = await Promise.all([
    transactionsWithin(ctx, accounts, span),
    loadRateTable(ctx, span),
    balancesAt(
      ctx,
      accounts.flatMap((account) => dates.map((date) => ({ account, date }))),
    ),
    measureTransferSlippage(ctx, span),
  ]);
  const movements = [...transactions, ...(await otherMovements(ctx, accounts, span, transactions))];
  const perAccount = accounts.map((account) =>
    accountSteps(
      account,
      dates,
      balanceAt,
      movements.filter((movement) => movement.accountId === account.id),
      rates,
    ),
  );
  const parts: FxEffectPart[] = [
    ...accounts.map((account, a) => ({
      label: account.name,
      value: sum(perAccount[a]!.map((step) => step ?? 0)),
    })),
    {
      label: TRANSFER_PART,
      value: sum(
        slippage
          .filter(({ date }) => date > span.from && date <= span.to)
          .map(({ amountMinor }) => amountMinor),
      ),
    },
  ];
  return {
    parts: parts.filter((part) => part.value !== 0),
    steps: none.steps.map(
      (_, index) =>
        sum(perAccount.map((steps) => steps[index] ?? 0)) +
        sum(
          slippage
            .filter(({ date }) => date > dates[index]! && date <= dates[index + 1]!)
            .map(({ amountMinor }) => amountMinor),
        ),
    ),
    unconverted: perAccount.filter((steps) => steps.includes(null)).length,
    isExposed:
      transactions.length > 0 ||
      movements.some((movement) => movement.amountMinor !== 0) ||
      accounts.some((account) => dates.some((date) => balanceAt({ account, date }) !== 0)),
  };
}

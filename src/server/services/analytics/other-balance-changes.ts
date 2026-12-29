import type { BalanceCauseKind } from '@/lib/financial-health/wealth';
import { listAccounts, type Account } from '../accounts';
import type { ServiceContext } from '../context';
import { loadRateTable, type RateTable } from '../fx';
import { BASE_CURRENCY } from '../fx/constants';
import type { DateSpan } from '../reporting/periods';
import {
  accountSteps,
  loadBalanceMovements,
  valued,
  type BalanceMovements,
  type OtherMovement,
} from './balance-movements';
import { sum } from './figures';
import { netWorthTrendDates } from './net-worth';
import type { AnalyticsReading } from './reading';
import { transfersOver, type TransferOver } from './transfers-in-transit';

/** What one kind of cause did to Net worth on one Account, CHF minor units, never zero. */
export interface TracedChange {
  kind: BalanceCauseKind;
  account: Account;
  amountMinor: number;
}

/** The kind of cause a movement that is not a Transaction is told under. */
const KINDS: Record<OtherMovement['kind'], BalanceCauseKind> = {
  openingBalance: 'openingBalance',
  balanceSnapshot: 'balanceSnapshots',
};

/** An amount of an Account in CHF at its day's rate; null with no rate. */
type Valued = (amount: { accountId: string; date: string; amountMinor: number }) => number | null;

/** Opening balances and Balance snapshots, each at the FX rate of its day. */
function movementChanges(
  accounts: ReadonlyMap<string, Account>,
  others: readonly OtherMovement[],
  chf: Valued,
): TracedChange[] {
  return others.flatMap((movement): TracedChange[] => {
    const account = accounts.get(movement.accountId)!;
    // That day's change is already the opening balance's.
    if (movement.kind === 'balanceSnapshot' && movement.date === account.openingDate) return [];
    return [{ kind: KINDS[movement.kind], account, amountMinor: chf(movement) ?? 0 }];
  });
}

/**
 * What an Account coming into Net worth, or going out of it, did for want of an FX rate over part of
 * the Period: its change in CHF there less what is told elsewhere, which is its Transactions, the
 * FX effect of its other stretches and its own movements. None with a rate all along.
 */
function unratedChange(
  account: Account,
  dates: readonly string[],
  { transactions, others, balanceAt }: BalanceMovements,
  rates: RateTable,
  told: readonly TracedChange[],
): TracedChange[] {
  const isOwn = ({ accountId }: { accountId: string }) => accountId === account.id;
  const booked = transactions.filter(isOwn);
  const movements = [...booked, ...others.filter(isOwn)];
  const steps = accountSteps(account, dates, balanceAt, movements, rates);
  if (!steps.includes(null)) return [];
  const chf = valued(rates, account.currency);
  const balanceOn = (date: string) => chf(balanceAt({ account, date }), date) ?? 0;
  const elsewhere = [
    ...booked.map(({ amountMinor, date }) => chf(amountMinor, date) ?? 0),
    ...steps.map((step) => step ?? 0),
    ...told.filter((change) => change.account.id === account.id).map((c) => c.amountMinor),
  ];
  const amountMinor = balanceOn(dates.at(-1)!) - balanceOn(dates[0]!) - sum(elsewhere);
  return [{ kind: 'noFxRate', account, amountMinor }];
}

/**
 * What Transfers in transit did, on the Account whose side is booked within the Period: money
 * still to arrive at its end, and money already on its way at its start, at the FX rate of the day
 * it was booked. What it gained or lost on the way is not in transit. Once arrived, a Transfer with
 * a side that has no FX rate moves Net worth by its other side alone, whole: that is the unrated
 * Account's doing, as no slippage can be measured.
 */
function transferChanges(
  accounts: ReadonlyMap<string, Account>,
  { before, within, after }: TransferOver,
  chf: Valued,
): TracedChange[] {
  const account = accounts.get(within[0]!.accountId)!;
  if (after.length > 0) {
    return [{ kind: 'inTransit', account, amountMinor: sum(within.map((side) => chf(side) ?? 0)) }];
  }
  const unrated = [...before, ...within].find((side) => chf(side) === null);
  if (unrated) {
    const rated = sum(within.map((side) => chf(side) ?? 0));
    return [{ kind: 'noFxRate', account: accounts.get(unrated.accountId)!, amountMinor: rated }];
  }
  return [{ kind: 'inTransit', account, amountMinor: -sum(before.map((side) => chf(side) ?? 0)) }];
}

/**
 * What Other balance changes (GLOSSARY) come from over the reading, as far as it can be told, by
 * kind of cause and Account. Whatever they leave of the Profit and loss's row is not traced.
 */
export async function traceBalanceChanges(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<TracedChange[]> {
  const accounts = await listAccounts(ctx);
  const dates = netWorthTrendDates(reading);
  const span: DateSpan = { from: dates[0]!, to: dates.at(-1)! };
  const [movements, transfers] = await Promise.all([
    loadBalanceMovements(ctx, accounts, dates),
    transfersOver(ctx, span),
  ]);
  const earliest = transfers
    .flatMap(({ before }) => before)
    .reduce((min, { date }) => (date < min ? date : min), span.from);
  const rates = await loadRateTable(ctx, { from: earliest, to: span.to });
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const chf: Valued = ({ accountId, date, amountMinor }) =>
    valued(rates, byId.get(accountId)!.currency)(amountMinor, date);
  const told = movementChanges(byId, movements.others, chf);
  const foreign = accounts.filter(({ currency }) => currency !== BASE_CURRENCY);
  return merged([
    ...told,
    ...foreign.flatMap((account) => unratedChange(account, dates, movements, rates, told)),
    ...transfers.flatMap((transfer) => transferChanges(byId, transfer, chf)),
  ]);
}

/** One change per kind and Account, none at zero. */
function merged(changes: readonly TracedChange[]): TracedChange[] {
  const byCause = Map.groupBy(changes, ({ kind, account }) => `${kind}|${account.id}`);
  return [...byCause.values()]
    .map((same) => ({ ...same[0]!, amountMinor: sum(same.map((change) => change.amountMinor)) }))
    .filter(({ amountMinor }) => amountMinor !== 0);
}

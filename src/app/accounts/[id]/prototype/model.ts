/** PROTOTYPE: throwaway. What the variants derive from the Ledger the page already reads. */
import { addDays } from '@/lib/dates';
import type {
  Ledger,
  LedgerRow,
  LedgerStatementBalanceRow,
  LedgerTransactionRow,
} from '@/server/services/accounts/ledger';

export const VARIANTS = [
  { key: '', name: 'Current page' },
  { key: 'A', name: 'Playhead' },
  { key: 'B', name: 'Bento' },
  { key: 'C', name: 'Month desk' },
] as const;
export type VariantKey = 'A' | 'B' | 'C';

/** The variant `?variant=` names; none in production, so a stray merge ships nothing. */
export function variantOf(param: string | string[] | undefined): VariantKey | null {
  if (process.env.NODE_ENV === 'production') return null;
  return param === 'A' || param === 'B' || param === 'C' ? param : null;
}

export interface Day {
  date: string;
  /** The balance at the end of the day. */
  balance: number;
  moneyIn: number;
  moneyOut: number;
}

export const isTransaction = (row: LedgerRow): row is LedgerTransactionRow =>
  row.kind === 'transaction';
export const isStatement = (row: LedgerRow): row is LedgerStatementBalanceRow =>
  row.kind === 'statementBalance';

/** Every day from the opening balance's to the closing balance's. */
export function daysOf(ledger: Ledger): Day[] {
  const byDate = Map.groupBy(ledger.rows, (row) => row.date);
  const days: Day[] = [];
  let balance = ledger.opening.balanceMinor;
  for (let date = ledger.opening.date; date <= ledger.closing.date; date = addDays(date, 1)) {
    const rows = byDate.get(date) ?? [];
    for (const row of rows) if ('balanceAfterMinor' in row) balance = row.balanceAfterMinor;
    const amounts = rows.filter(isTransaction).map((row) => row.amountMinor);
    days.push({
      date,
      balance,
      moneyIn: amounts.filter((minor) => minor > 0).reduce((sum, minor) => sum + minor, 0),
      moneyOut: amounts.filter((minor) => minor < 0).reduce((sum, minor) => sum + minor, 0),
    });
  }
  return days;
}

/** Path width; heights are the caller's. */
export const W = 1000;
/** A fixed point count, so one Period's path morphs into another's. */
const SAMPLES = 240;

export function scaleOf(days: readonly Day[], height: number, pad = 4) {
  const balances = days.map((day) => day.balance);
  const low = Math.min(0, ...balances);
  const high = Math.max(1, ...balances);
  return (minor: number) => height - pad - ((minor - low) / (high - low)) * (height - 2 * pad);
}

export function balancePaths(days: readonly Day[], height: number) {
  const y = scaleOf(days, height);
  const points = Array.from({ length: SAMPLES }, (_, index) => {
    const share = index / (SAMPLES - 1);
    const day = days[Math.round(share * (days.length - 1))]!;
    return `${(share * W).toFixed(1)} ${y(day.balance).toFixed(1)}`;
  });
  const line = `M${points.join('L')}`;
  return { line, area: `${line}L${W} ${y(0).toFixed(1)}L0 ${y(0).toFixed(1)}Z` };
}

/** Money in above the middle and money out below it, on one linear scale, in fixed buckets. */
export function flowPaths(days: readonly Day[], height: number) {
  const buckets = Array.from({ length: SAMPLES }, () => ({ moneyIn: 0, moneyOut: 0 }));
  days.forEach((day, index) => {
    const at = Math.min(SAMPLES - 1, Math.floor((index / days.length) * SAMPLES));
    buckets[at]!.moneyIn += day.moneyIn;
    buckets[at]!.moneyOut += day.moneyOut;
  });
  const most = Math.max(1, ...buckets.flatMap((b) => [b.moneyIn, -b.moneyOut]));
  const middle = height / 2;
  const bars = (minorOf: (bucket: (typeof buckets)[number]) => number) =>
    buckets
      .map((bucket, index) => {
        const minor = minorOf(bucket);
        const size = minor === 0 ? 0 : Math.max(1.5, (Math.abs(minor) / most) * middle);
        const x = (((index + 0.5) / SAMPLES) * W).toFixed(1);
        return `M${x} ${middle}L${x} ${(middle - Math.sign(minor) * size).toFixed(1)}`;
      })
      .join('');
  return { moneyIn: bars((b) => b.moneyIn), moneyOut: bars((b) => b.moneyOut) };
}

export interface Total {
  name: string;
  minor: number;
  rows: LedgerTransactionRow[];
}

/** Money out summed by name, largest first; Transfers are not spending. */
export function spendingBy(ledger: Ledger, nameOf: (row: LedgerTransactionRow) => string): Total[] {
  const spent = ledger.rows
    .filter(isTransaction)
    .filter((row) => row.amountMinor < 0 && row.classification.kind !== 'transfer');
  return [...Map.groupBy(spent, nameOf)]
    .map(([name, rows]) => ({
      name,
      rows,
      minor: rows.reduce((sum, row) => sum + row.amountMinor, 0),
    }))
    .toSorted((a, b) => a.minor - b.minor);
}

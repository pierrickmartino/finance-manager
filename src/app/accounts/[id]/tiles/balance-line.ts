import { addDays } from '@/lib/dates';
import type { Ledger } from '@/server/services/accounts/ledger';

/** The line's drawing box; the SVG stretches it to its container. */
export const LINE_WIDTH = 1000;
export const LINE_HEIGHT = 200;
/** Always this many points, so the line of one Period can turn into another's. */
export const LINE_POINTS = 240;
/** Room at the top and the foot for the stroke. */
const PADDING = 4;

type LedgerBalances = Pick<Ledger, 'opening' | 'closing' | 'rows'>;

/** The balance at the end of each day, from the opening balance's day to the closing balance's. */
export function dailyBalances({ opening, closing, rows }: LedgerBalances): number[] {
  const closings = new Map(
    rows.flatMap((row) =>
      'balanceAfterMinor' in row ? [[row.date, row.balanceAfterMinor] as const] : [],
    ),
  );
  const balances: number[] = [];
  let balance = opening.balanceMinor;
  for (let date = opening.date; date <= closing.date; date = addDays(date, 1)) {
    balance = closings.get(date) ?? balance;
    balances.push(balance);
  }
  return balances;
}

/** A line and its area down (or up) to zero, as SVG paths: zero is always on the scale. */
export interface BalanceLine {
  line: string;
  area: string;
}

export function balanceLine(balances: readonly number[]): BalanceLine {
  const low = balances.reduce((least, minor) => Math.min(least, minor), 0);
  const high = balances.reduce((most, minor) => Math.max(most, minor), 0);
  const height = LINE_HEIGHT - 2 * PADDING;
  const y = (minor: number) => (PADDING + ((high - minor) / (high - low || 1)) * height).toFixed(1);
  const points = Array.from({ length: LINE_POINTS }, (_, index) => {
    const share = index / (LINE_POINTS - 1);
    const minor = balances[Math.round(share * (balances.length - 1))] ?? 0;
    return `${(share * LINE_WIDTH).toFixed(1)} ${y(minor)}`;
  });
  const line = `M${points.join('L')}`;
  return { line, area: `${line}L${LINE_WIDTH} ${y(0)}L0 ${y(0)}Z` };
}

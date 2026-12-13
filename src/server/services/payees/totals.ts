import type { PeriodPreset } from '@/lib/analytics/period';
import {
  readIntervalTotals,
  type IntervalTotal,
  type TotalInterval,
} from '../analytics/interval-totals';
import type { ServiceContext } from '../context';

/**
 * Payee totals (GLOSSARY): each Payee's net signed amount in CHF over the Payees page's Period,
 * per Interval of it, read as `readIntervalTotals` reads them: a Split line under its own Payee or
 * its Transaction's (ADR-0004, ADR-0006), Unclassified amounts kept.
 */

/** One Interval of a Payee total's Period, oldest first. */
export type PayeeTotalInterval = TotalInterval;

/** One Payee's total over the Period. */
export interface PayeeTotal extends IntervalTotal {
  payeeId: string;
}

/**
 * Every Payee's total over `preset` on `today` (a Swiss calendar day), in no particular order. A
 * Payee with nothing in the Period comes back with a null total, every Interval at 0 and no
 * Transactions.
 */
export async function listPayeeTotals(
  ctx: ServiceContext,
  today: string,
  preset: PeriodPreset,
): Promise<PayeeTotal[]> {
  const payees = await ctx.db.query<{ id: string }>('SELECT id::text AS id FROM payee');
  const ids = payees.rows.map(({ id }) => id);
  const totals = await readIntervalTotals(ctx, today, preset, 'payee', ids);
  return totals.map((total, i) => ({ payeeId: ids[i]!, ...total }));
}

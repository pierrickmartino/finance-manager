import type { ServiceContext } from '../context';
import { loadRateTable } from '../fx';
import type { DateSpan } from '../reporting/periods';
import { sum } from './figures';

/**
 * What each cross-currency Transfer gained or lost against the FX rate on its date, part of the
 * FX effect (GLOSSARY: FX effect; ADR-0041). Both sides are valued in CHF at their own dates'
 * rates (ADR-0002) and their sum is the slippage: CHF 1,000.00 out and EUR 1,020.00 in, worth
 * CHF 990.00 that day, is −CHF 10.00. A side is a whole Transaction or a Split line alike
 * (ADR-0005). A Transfer between Accounts of one Currency has none.
 *
 * The slippage falls on the later side's date, when the money has arrived: until then it is in
 * transit, a change of balance outside the FX effect.
 */

export interface Slippage {
  /** The later side's booking date. */
  date: string;
  /** CHF minor units: positive when the Transfer beat the day's rate. */
  amountMinor: number;
}

interface SideRow {
  transferId: string;
  date: string;
  amountMinor: number;
  currency: string;
}

/** SQL: every side of every Transfer, a whole Transaction or a Split line. */
export const TRANSFER_SIDES = `SELECT t.transfer_id, t.booking_date, t.amount_minor, t.account_id, a.currency
       FROM "transaction" t JOIN account a ON a.id = t.account_id
       WHERE t.transfer_id IS NOT NULL
       UNION ALL
       SELECT l.transfer_id, t.booking_date, l.amount_minor, t.account_id, a.currency
       FROM split_line l
       JOIN "transaction" t ON t.id = l.transaction_id
       JOIN account a ON a.id = t.account_id
       WHERE l.transfer_id IS NOT NULL`;

/** Both sides of every cross-currency Transfer whose later side is after `from`, up to `to`. */
async function crossCurrencySides(ctx: ServiceContext, { from, to }: DateSpan): Promise<SideRow[]> {
  const result = await ctx.db.query<SideRow>(
    `WITH side AS (
       ${TRANSFER_SIDES}
     ),
     crossing AS (
       SELECT transfer_id FROM side GROUP BY transfer_id
       HAVING count(DISTINCT currency) > 1 AND max(booking_date) > $1 AND max(booking_date) <= $2
     )
     SELECT transfer_id AS "transferId", booking_date AS date, amount_minor AS "amountMinor",
       currency
     FROM side WHERE transfer_id IN (SELECT transfer_id FROM crossing)`,
    [from, to],
  );
  return result.rows;
}

/**
 * The slippage of every cross-currency Transfer completed after `from`, up to `to`. A Transfer
 * with a side lacking any FX rate is left out.
 */
export async function measureTransferSlippage(
  ctx: ServiceContext,
  span: DateSpan,
): Promise<Slippage[]> {
  const sides = await crossCurrencySides(ctx, span);
  if (sides.length === 0) return [];
  const earliest = sides.reduce((min, side) => (side.date < min ? side.date : min), span.to);
  const rates = await loadRateTable(ctx, { from: earliest, to: span.to });
  const byTransfer = Map.groupBy(sides, (side) => side.transferId);
  return [...byTransfer.values()].flatMap((pair) => {
    const values = pair.map(
      (side) => rates.toChf(side.amountMinor, side.currency, side.date)?.amountMinor ?? null,
    );
    if (values.includes(null)) return [];
    const date = pair.reduce((max, side) => (side.date > max ? side.date : max), pair[0]!.date);
    return [{ date, amountMinor: sum(values as number[]) }];
  });
}

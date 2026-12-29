import type { ServiceContext } from '../context';
import type { DateSpan } from '../reporting/periods';
import { TRANSFER_SIDES } from './transfer-slippage';

/** One side of a Transfer, in its Account's Currency. */
export interface TransferSide {
  accountId: string;
  date: string;
  amountMinor: number;
}

/** A Transfer with a side booked within a stretch, by where its two sides fall. */
export interface TransferOver {
  /** Booked by the stretch's start: that money was in transit then. */
  before: TransferSide[];
  /** Booked within it, never empty. */
  within: TransferSide[];
  /** Booked after its end: money within is in transit still. */
  after: TransferSide[];
}

/** Every Transfer with a side booked after `from`, up to `to`. */
export async function transfersOver(
  ctx: ServiceContext,
  { from, to }: DateSpan,
): Promise<TransferOver[]> {
  const result = await ctx.db.query<TransferSide & { transferId: string }>(
    `WITH side AS (
       ${TRANSFER_SIDES}
     )
     SELECT transfer_id AS "transferId", account_id AS "accountId", booking_date AS date,
       amount_minor AS "amountMinor"
     FROM side
     WHERE transfer_id IN (
       SELECT transfer_id FROM side WHERE booking_date > $1 AND booking_date <= $2)`,
    [from, to],
  );
  return [...Map.groupBy(result.rows, ({ transferId }) => transferId).values()].map((sides) => ({
    before: sides.filter(({ date }) => date <= from),
    within: sides.filter(({ date }) => date > from && date <= to),
    after: sides.filter(({ date }) => date > to),
  }));
}

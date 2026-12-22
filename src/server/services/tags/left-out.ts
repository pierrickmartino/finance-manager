import type { ServiceContext } from '../context';
import type { DateSpan } from '../reporting/periods';
import { rowTags } from '../reporting/sql';

/** What a Tag total leaves out over the Period, for the detail pane to say so. */
export interface TagLeftOut {
  /** The Period's first and last days (inclusive), which both counts cover. */
  dates: DateSpan;
  /** Tagged Transfer sides: whole Transactions and Split lines alike, each side one. */
  transferSideCount: number;
  /** Transactions with no FX rate on or before their booking date, a split one counted once. */
  unconvertedCount: number;
}

/**
 * How many Transfer sides booked in `dates` carry the Tag: a whole Transaction by its own Tags, a
 * Split line by its own or its Transaction's (ADR-0004), as the reporting engine reads the Tags of
 * the amounts it counts. The engine drops Transfer sides (ADR-0005), so they are counted here.
 */
export async function countTaggedTransferSides(
  ctx: ServiceContext,
  tagId: string,
  { from, to }: DateSpan,
): Promise<number> {
  const result = await ctx.db.query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM "transaction" t
     LEFT JOIN split_line sl ON sl.transaction_id = t.id
     WHERE (t.transfer_id IS NOT NULL OR sl.transfer_id IS NOT NULL)
       AND t.booking_date BETWEEN $1::date AND $2::date
       AND $3::uuid IN ${rowTags('t.id', 'sl.id')}`,
    [from, to, tagId],
  );
  return result.rows[0]!.count;
}

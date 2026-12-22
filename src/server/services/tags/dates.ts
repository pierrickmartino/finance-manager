import type { ServiceContext } from '../context';

/** The booking dates of a Tag's earliest and latest Transactions, of all time. */
export interface TagDates {
  firstDate: string;
  lastDate: string;
}

/**
 * One Tag's dates, whatever the Period, over every Transaction carrying it, itself or on a Split
 * line; null when unused.
 */
export async function getTagDates(ctx: ServiceContext, tagId: string): Promise<TagDates | null> {
  const { rows } = await ctx.db.query<{ firstDate: string | null; lastDate: string | null }>(
    `SELECT min(booking_date) AS "firstDate", max(booking_date) AS "lastDate"
     FROM "transaction"
     WHERE id IN (SELECT transaction_id FROM transaction_tag WHERE tag_id = $1
                  UNION
                  SELECT sl.transaction_id FROM split_line_tag slt
                  JOIN split_line sl ON sl.id = slt.split_line_id WHERE slt.tag_id = $1)`,
    [tagId],
  );
  const { firstDate = null, lastDate = null } = rows[0] ?? {};
  return firstDate && lastDate ? { firstDate, lastDate } : null;
}

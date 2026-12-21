import type { ServiceContext } from '../context';
import { findTag } from './model';

/** Money a Tag's Transactions and Split lines moved in one Currency. */
export interface TagCurrencyTotal {
  currency: string;
  /** Sum of the outflows (≤ 0). */
  outMinor: number;
  /** Sum of the inflows (≥ 0). */
  inMinor: number;
}

/** What a Tag's Transactions and Split lines add up to, for its detail pane. */
export interface TagActivity {
  /** One entry per Currency, by Currency code. */
  totals: TagCurrencyTotal[];
  /** Booking dates of its earliest and latest Transaction; null when unused. */
  firstDate: string | null;
  lastDate: string | null;
  /** Its most used Categories (at most three), most used first, then by name. */
  topCategories: { name: string; transactionCount: number }[];
}

const TOP_CATEGORY_COUNT = 3;

/**
 * The amounts counting under Tag `$1`, as `tagged`: each unsplit Transaction carrying it, and
 * each Split line carrying it or whose Transaction does (once when both do).
 */
const TAGGED = `
  WITH tagged AS (
    SELECT t.id AS transaction_id, t.booking_date, t.currency,
           coalesce(sl.amount_minor, t.amount_minor) AS amount_minor,
           coalesce(sl.category_id, t.category_id) AS category_id
    FROM "transaction" t
    LEFT JOIN split_line sl ON sl.transaction_id = t.id
    WHERE t.id IN (SELECT transaction_id FROM transaction_tag WHERE tag_id = $1)
       OR sl.id IN (SELECT split_line_id FROM split_line_tag WHERE tag_id = $1)
  )`;

/** Per-Currency totals, period and top Categories of one Tag's Transactions and Split lines. */
export async function getTagActivity(ctx: ServiceContext, tagId: string): Promise<TagActivity> {
  await findTag(ctx.db, tagId);
  const [totals, categories] = await Promise.all([
    ctx.db.query<TagCurrencyTotal & { firstDate: string; lastDate: string }>(
      `${TAGGED}
       SELECT currency,
              coalesce(sum(amount_minor) FILTER (WHERE amount_minor < 0), 0)::bigint
                AS "outMinor",
              coalesce(sum(amount_minor) FILTER (WHERE amount_minor > 0), 0)::bigint
                AS "inMinor",
              min(booking_date) AS "firstDate", max(booking_date) AS "lastDate"
       FROM tagged
       GROUP BY currency ORDER BY currency`,
      [tagId],
    ),
    ctx.db.query<{ name: string; transactionCount: number }>(
      `${TAGGED}
       SELECT c.name, count(DISTINCT tagged.transaction_id)::int AS "transactionCount"
       FROM tagged
       JOIN category c ON c.id = tagged.category_id
       GROUP BY c.id, c.name ORDER BY "transactionCount" DESC, lower(c.name), c.id
       LIMIT $2`,
      [tagId, TOP_CATEGORY_COUNT],
    ),
  ]);
  const firstDates = totals.rows.map((row) => row.firstDate).sort();
  const lastDates = totals.rows.map((row) => row.lastDate).sort();
  return {
    totals: totals.rows.map(({ currency, outMinor, inMinor }) => ({ currency, outMinor, inMinor })),
    firstDate: firstDates[0] ?? null,
    lastDate: lastDates.at(-1) ?? null,
    topCategories: categories.rows,
  };
}

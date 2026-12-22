import type { ServiceContext } from '../context';

/** The date of the Account's latest Transaction; null while it has none. */
export async function latestTransactionDate(
  ctx: ServiceContext,
  accountId: string,
): Promise<string | null> {
  const result = await ctx.db.query<{ latest: string | null }>(
    'SELECT max(booking_date) AS latest FROM "transaction" WHERE account_id = $1',
    [accountId],
  );
  return result.rows[0]?.latest ?? null;
}

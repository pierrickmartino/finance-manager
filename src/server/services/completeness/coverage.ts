import type { Queryable } from '../../db/client';

/** A run of days, first and last day included, as ISO dates. */
export interface DaySpan {
  from: string;
  to: string;
}

/** One committed Import of an Account: what it covers and the balance it closes on. */
export interface ImportCoverage {
  accountId: string;
  /** Its statement start, or else its earliest Transaction date; null when it has neither. */
  from: string | null;
  /** Its statement end, or else its latest Transaction date; null when it covers nothing. */
  to: string | null;
  closingBalanceMinor: number | null;
  importedAt: Date;
  /**
   * It ended its Account's Dormant state and opened on the balance the Account already had: the
   * days right before it are no Gap.
   */
  followsQuietDays: boolean;
}

/**
 * Each committed Import, with its coverage: its statement period, a
 * missing start or end falling back to that Import's earliest or latest Transaction date. Undone
 * Imports cover nothing, so they are left out. Accounts whose Import format was removed keep
 * their Imports here, so their closing balances are still checked for a mismatch.
 */
const SELECT_COVERAGE = `
  SELECT i.account_id AS "accountId",
         coalesce(i.statement_from, t.first) AS "from",
         coalesce(i.statement_to, t.last) AS "to",
         i.closing_balance_minor AS "closingBalanceMinor",
         i.imported_at AS "importedAt",
         i.follows_quiet_days AS "followsQuietDays"
  FROM import i
  JOIN account a ON a.id = i.account_id
  CROSS JOIN LATERAL (
    SELECT min(booking_date) AS first, max(booking_date) AS last
    FROM "transaction" WHERE import_id = i.id
  ) t
  WHERE i.undone_at IS NULL`;

/** The committed Imports of every non-archived Account, grouped by Account id. */
export async function loadCoverage(db: Queryable): Promise<Map<string, ImportCoverage[]>> {
  const result = await db.query<ImportCoverage>(`${SELECT_COVERAGE} AND a.archived_at IS NULL`);
  return Map.groupBy(result.rows, (row) => row.accountId);
}

/** The committed Imports of the given Accounts, archived or not, with their coverage. */
export async function loadCoverageOf(
  db: Queryable,
  accountIds: readonly string[],
): Promise<ImportCoverage[]> {
  const result = await db.query<ImportCoverage>(
    `${SELECT_COVERAGE} AND i.account_id = ANY($1::uuid[])`,
    [accountIds],
  );
  return result.rows;
}

/** The committed Imports of one Account, archived or not, with their coverage. */
export function loadAccountCoverage(db: Queryable, accountId: string): Promise<ImportCoverage[]> {
  return loadCoverageOf(db, [accountId]);
}

/**
 * The data start of an Account's Imports: the first day any of them covers; null if none covers
 * any. An Import with no start of its own (no statement start and no Transactions) starts at its
 * end.
 */
export function dataStartOf(imports: readonly ImportCoverage[]): string | null {
  return imports.reduce<string | null>((start, { from, to }) => {
    const first = from ?? to;
    return first !== null && (start === null || first < start) ? first : start;
  }, null);
}

/** The data end of an Account's Imports: the last day any of them covers; null if none covers any. */
export function dataEndOf(imports: readonly ImportCoverage[]): string | null {
  return imports.reduce<string | null>(
    (end, { to }) => (to !== null && (end === null || to > end) ? to : end),
    null,
  );
}

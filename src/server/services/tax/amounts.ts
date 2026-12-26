import type { CategoryGroupType } from '@/lib/categories';
import type { TaxYearDates } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import type { TaxRates, UsedRate } from './rates';

/** What one Transaction or Split line adds to the Tax file, in its Account's Currency. */
export interface NativeTaxAmount {
  transactionId: string;
  /** The Split line's id; null when the whole Transaction counts. */
  lineId: string | null;
  bookingDate: string;
  accountId: string;
  /** Null for a Transfer side, which has no Category. */
  categoryId: string | null;
  categoryType: CategoryGroupType | null;
  /** The Tranche it names, if any. */
  trancheId: string | null;
  /** Minor units of `currency`, signed as booked: money out is negative in every section. */
  amountMinor: number;
  currency: string;
}

/**
 * One row of the Tax file: every total, Drill-down and export adds up the same rows, so they
 * cannot disagree.
 */
export interface TaxAmount extends NativeTaxAmount {
  /** The rate used, or null when there is none yet. */
  rate: UsedRate | null;
  /** CHF minor units, rounded to the centime; null without a rate: left out and said, never 0. */
  chfMinor: number | null;
}

/** The amount of a row of `AMOUNT_ROWS`. */
export const AMOUNT_MINOR = 'coalesce(sl.amount_minor, t.amount_minor)';

/** The columns of a `NativeTaxAmount`, read from `AMOUNT_ROWS`. */
export const AMOUNT_COLUMNS = `
  t.id AS "transactionId", sl.id AS "lineId", t.booking_date AS "bookingDate",
  t.account_id AS "accountId", c.id AS "categoryId", g.type AS "categoryType",
  CASE WHEN sl.id IS NULL THEN t.tranche_id ELSE sl.tranche_id END AS "trancheId",
  ${AMOUNT_MINOR} AS "amountMinor", t.currency::text AS currency`;

/**
 * One row per whole Transaction, or per Split line in place of a split one (ADR-0004), with its own
 * Category if it has one.
 */
export const AMOUNT_ROWS = `
  "transaction" t
  LEFT JOIN split_line sl ON sl.transaction_id = t.id
  LEFT JOIN category c ON c.id = coalesce(sl.category_id, t.category_id)
  LEFT JOIN category_group g ON g.id = c.group_id`;

/**
 * The amounts with a Category booked in the year, oldest first: whole Transactions, or the Split
 * lines in place of a split one (ADR-0004), each under its own Category. A Transfer side is never
 * one of them (ADR-0005).
 */
export async function loadCategorisedAmounts(
  ctx: ServiceContext,
  { from, to }: Pick<TaxYearDates, 'from' | 'to'>,
): Promise<NativeTaxAmount[]> {
  const result = await ctx.db.query<NativeTaxAmount>(
    `SELECT ${AMOUNT_COLUMNS}
     FROM ${AMOUNT_ROWS}
     WHERE c.id IS NOT NULL AND t.transfer_id IS NULL AND sl.transfer_id IS NULL
       AND t.booking_date BETWEEN $1 AND $2
     ORDER BY t.booking_date, t.id, sl.id`,
    [from, to],
  );
  return result.rows;
}

/** Values an amount in CHF at the rate for what moved in the year. */
export function toTaxAmount(amount: NativeTaxAmount, rates: TaxRates): TaxAmount {
  return {
    ...amount,
    ...rates.convertFlow(amount.amountMinor, amount.currency, amount.bookingDate),
  };
}

/** One total of the Tax file, at any level. */
export interface TaxTotal {
  /** CHF minor units, signed as booked: a cost is negative, and a refund reduces it. */
  chfMinor: number;
  /** Amounts left out of `chfMinor`, having no FX rate yet. */
  unconvertedCount: number;
}

/** Adds up amounts already rounded to the centime, and counts those with no rate to convert. */
export function sumInChf(amounts: readonly Pick<TaxAmount, 'chfMinor'>[]): TaxTotal {
  return {
    chfMinor: amounts.reduce((sum, { chfMinor }) => sum + (chfMinor ?? 0), 0),
    unconvertedCount: amounts.filter(({ chfMinor }) => chfMinor === null).length,
  };
}

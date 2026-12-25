import { z } from 'zod';
import { BASE_CURRENCY } from '@/lib/currency';
import { TAX_FX_RATE_NAMES } from '@/lib/tax/fx-rates';
import { FIRST_TAX_YEAR } from '@/lib/tax/year';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, parseInput } from '../errors';
import { currencyCode } from '../fx/constants';

/**
 * The Tax FX rates of one Currency for one Tax year (GLOSSARY): CHF for one unit of it, as exact
 * decimal text. Null for one not entered.
 */
export interface TaxFxRates {
  currency: string;
  /** For what moved in the year. */
  average: string | null;
  /** The 31 December rate, for balances and debts. */
  yearEnd: string | null;
}

/** Four digits, as no year of a file has more. */
const LAST_TAX_YEAR = 9999;
/** The digits the database keeps after the point. */
const MAX_DECIMALS = 10;
/** Far above any Currency's value in CHF: a rate beyond it is a typing mistake. */
const RATE_LIMIT = 1000;

/** One rate, named in what a refusal says, as its field is. */
const rateInput = (name: string) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^\\d+(\\.\\d{1,${MAX_DECIMALS}})?$`), {
      error: `The ${name} must be a number greater than zero, with at most ${MAX_DECIMALS} decimals`,
      abort: true,
    })
    .refine((rate) => Number(rate) > 0, { error: `The ${name} must be greater than zero` })
    .refine((rate) => Number(rate) < RATE_LIMIT, {
      error: `The ${name} must be less than ${RATE_LIMIT}`,
    })
    .nullable()
    .optional();

const taxFxRatesInput = z.object({
  year: z.int().min(FIRST_TAX_YEAR).max(LAST_TAX_YEAR),
  currency: currencyCode.refine((currency) => currency !== BASE_CURRENCY, {
    error: `${BASE_CURRENCY} has no Tax FX rate`,
  }),
  average: rateInput(TAX_FX_RATE_NAMES.average),
  yearEnd: rateInput(TAX_FX_RATE_NAMES.yearEnd),
});

/** A rate given is entered or corrected, null removes it, and one left out stays as it is. */
export type TaxFxRatesInput = z.input<typeof taxFxRatesInput>;

interface StoredRates extends TaxFxRates {
  id: string;
}

const RATE_COLUMNS = `id, currency::text, trim_scale(average_rate)::text AS average,
  trim_scale(year_end_rate)::text AS "yearEnd"`;

/** Enters, corrects or removes the rates of one Currency for one Tax year, each on its own. */
export async function setTaxFxRates(ctx: ServiceContext, input: TaxFxRatesInput): Promise<void> {
  const { year, currency, ...given } = parseInput(taxFxRatesInput, input);
  try {
    await mutate(ctx, async ({ tx, history }) => {
      const found = await tx.query<StoredRates>(
        `SELECT ${RATE_COLUMNS} FROM tax_fx_rate
         WHERE tax_year = $1 AND currency = $2 FOR UPDATE`,
        [year, currency],
      );
      const before = found.rows[0] ?? null;
      const average = given.average === undefined ? (before?.average ?? null) : given.average;
      const yearEnd = given.yearEnd === undefined ? (before?.yearEnd ?? null) : given.yearEnd;
      const after = await storeRates(tx, before, { year, currency, average, yearEnd });
      const id = after?.id ?? before?.id;
      if (id === undefined) return;
      const snapshot = (rates: StoredRates | null) =>
        rates && { taxYear: year, currency, average: rates.average, yearEnd: rates.yearEnd };
      await history.record('tax_fx_rate', id, snapshot(before), snapshot(after));
      if (after?.average !== before?.average || after?.yearEnd !== before?.yearEnd) {
        // An entry holds only the rate that changed, not what it is a rate of.
        await history.summarize(`Tax FX rates of ${currency} for ${year}`);
      }
    });
  } catch (error: unknown) {
    if (isUniqueViolation(error, 'tax_fx_rate_year_currency_unique')) {
      throw new ConflictError(`The ${currency} rates were just changed elsewhere: try again`);
    }
    throw error;
  }
}

/** Writes both rates over what was stored; with neither left there is no row, hence null. */
async function storeRates(
  tx: Queryable,
  before: StoredRates | null,
  { year, currency, average, yearEnd }: TaxFxRates & { year: number },
): Promise<StoredRates | null> {
  if (average === null && yearEnd === null) {
    if (before) await tx.query('DELETE FROM tax_fx_rate WHERE id = $1', [before.id]);
    return null;
  }
  const result = before
    ? await tx.query<StoredRates>(
        `UPDATE tax_fx_rate SET average_rate = $1, year_end_rate = $2, updated_at = now()
         WHERE id = $3 RETURNING ${RATE_COLUMNS}`,
        [average, yearEnd, before.id],
      )
    : await tx.query<StoredRates>(
        `INSERT INTO tax_fx_rate (average_rate, year_end_rate, tax_year, currency)
         VALUES ($1, $2, $3, $4) RETURNING ${RATE_COLUMNS}`,
        [average, yearEnd, year, currency],
      );
  return result.rows[0]!;
}

/** The Tax FX rates entered for a Tax year, by Currency. */
export async function loadTaxFxRates(
  ctx: ServiceContext,
  year: number,
): Promise<ReadonlyMap<string, TaxFxRates>> {
  const result = await ctx.db.query<StoredRates>(
    `SELECT ${RATE_COLUMNS} FROM tax_fx_rate WHERE tax_year = $1`,
    [year],
  );
  return new Map(
    result.rows.map(({ currency, average, yearEnd }) => [currency, { currency, average, yearEnd }]),
  );
}

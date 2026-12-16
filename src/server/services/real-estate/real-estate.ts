import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import {
  ConflictError,
  isForeignKeyViolation,
  isUniqueViolation,
  NotFoundError,
  parseInput,
} from '../errors';
import type { Valuation } from './valuations';

/** Land or a building the household owns, named by the user (ADR-0045). Valued in CHF only. */
export interface RealEstate {
  id: string;
  name: string;
}

/** A Real Estate with its value on a date. */
export interface RealEstateValue extends RealEstate {
  /** The latest Valuation on or before the date, in CHF minor units; zero before the first. */
  valueMinor: number;
  /** The latest Valuation on or before the date is zero: the Real Estate was sold. */
  isSold: boolean;
}

export interface OnDateInput {
  date: string;
}

const MAX_NAME_LENGTH = 100;
export const REAL_ESTATE_NOT_FOUND = 'Real Estate not found';
const realEstateId = z.uuid();

const realEstateInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Real Estate name is required')
    .max(MAX_NAME_LENGTH, `Real Estate name must be at most ${MAX_NAME_LENGTH} characters`),
});

export type RealEstateInput = z.input<typeof realEstateInput>;

export const onDateInput = z.object({
  date: z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' }),
});

/** Runs a write that may reuse another Real Estate's name, mapping that to a user message. */
async function withUniqueName<T>(name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error: unknown) {
    if (isUniqueViolation(error, 'real_estate_name_unique')) {
      throw new ConflictError(`A Real Estate named "${name}" already exists`);
    }
    throw error;
  }
}

export async function findRealEstate(db: Queryable, id: string, lock = false): Promise<RealEstate> {
  if (!realEstateId.safeParse(id).success) throw new NotFoundError(REAL_ESTATE_NOT_FOUND);
  const result = await db.query<RealEstate>(
    `SELECT id, name FROM real_estate WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  const found = result.rows[0];
  if (!found) throw new NotFoundError(REAL_ESTATE_NOT_FOUND);
  return found;
}

export async function createRealEstate(
  ctx: ServiceContext,
  input: RealEstateInput,
): Promise<RealEstate> {
  const { name } = parseInput(realEstateInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const result = await tx.query<RealEstate>(
        'INSERT INTO real_estate (name) VALUES ($1) RETURNING id, name',
        [name],
      );
      const created = result.rows[0]!;
      await history.record('real_estate', created.id, null, { name: created.name });
      return created;
    }),
  );
}

export async function renameRealEstate(
  ctx: ServiceContext,
  id: string,
  input: RealEstateInput,
): Promise<RealEstate> {
  const { name } = parseInput(realEstateInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const before = await findRealEstate(tx, id, true);
      const result = await tx.query<RealEstate>(
        'UPDATE real_estate SET name = $1, updated_at = now() WHERE id = $2 RETURNING id, name',
        [name, id],
      );
      const after = result.rows[0]!;
      await history.record('real_estate', id, { name: before.name }, { name: after.name });
      return after;
    }),
  );
}

/**
 * Deletes a Real Estate with its Valuations. A Mortgage naming it holds a foreign key on it
 * (ON DELETE RESTRICT), so the delete is refused while one does: no Mortgage loses its Real Estate.
 */
export async function deleteRealEstate(ctx: ServiceContext, id: string): Promise<void> {
  await mutate(ctx, async ({ tx, history }) => {
    const before = await findRealEstate(tx, id, true);
    const valuations = await tx.query<Valuation>(
      `DELETE FROM valuation WHERE real_estate_id = $1
       RETURNING id, real_estate_id AS "realEstateId", date, amount_minor AS "amountMinor"`,
      [id],
    );
    for (const { id: valuationId, ...valuation } of valuations.rows) {
      await history.record('valuation', valuationId, valuation, null);
    }
    await refuseIfReferenced(before, () => tx.query('DELETE FROM real_estate WHERE id = $1', [id]));
    await history.record('real_estate', id, { name: before.name }, null);
  });
}

/** Runs the delete of a Real Estate, mapping a row still referencing it to a user message. */
async function refuseIfReferenced<T>(realEstate: RealEstate, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error: unknown) {
    if (isForeignKeyViolation(error)) {
      throw new ConflictError(
        `"${realEstate.name}" can't be deleted while a Mortgage names it. Change the Real Estate of every Mortgage naming it first.`,
      );
    }
    throw error;
  }
}

/**
 * A scalar subquery: the amount of the latest Valuation of Real Estate `r` on or before the SQL
 * date expression `date`, NULL before its first. The one place a value on a date is read.
 */
const latestValuationOn = (date: string): string => `(
  SELECT amount_minor FROM valuation
  WHERE real_estate_id = r.id AND date <= ${date}
  ORDER BY date DESC
  LIMIT 1
)`;

// Each Real Estate with its value on $1: zero before its first Valuation, sold at a zero one.
const SELECT_VALUES = `
  SELECT r.id, r.name,
         COALESCE(v.amount_minor, 0)::bigint AS "valueMinor",
         COALESCE(v.amount_minor = 0, false) AS "isSold"
  FROM real_estate r
  CROSS JOIN LATERAL (SELECT ${latestValuationOn('$1')} AS amount_minor) v`;

/**
 * The value of every Real Estate together on each of `dates`, in CHF minor units, in the order
 * asked: each one's latest Valuation on or before the date, zero before its first. What Real
 * Estate adds to Net worth on each date (ADR-0045).
 */
export async function realEstateTotalsOn(
  db: Queryable,
  dates: readonly string[],
): Promise<number[]> {
  if (dates.length === 0) return [];
  const result = await db.query<{ n: number; totalMinor: number }>(
    `SELECT d.n::int AS n, coalesce(sum(v.amount_minor), 0)::bigint AS "totalMinor"
     FROM unnest($1::date[]) WITH ORDINALITY AS d(date, n)
     CROSS JOIN real_estate r
     CROSS JOIN LATERAL (SELECT ${latestValuationOn('d.date')} AS amount_minor) v
     GROUP BY d.n`,
    [dates],
  );
  const byIndex = new Map(result.rows.map((row) => [row.n - 1, row.totalMinor]));
  return dates.map((_, index) => byIndex.get(index) ?? 0);
}

/**
 * The ids of every Real Estate with a value above zero at some time from `from` to `to`, both
 * included: valued above zero on `from`, or by a Valuation dated after it up to `to`. Sorted.
 */
export async function realEstateValuedBetween(
  db: Queryable,
  from: string,
  to: string,
): Promise<string[]> {
  const result = await db.query<{ id: string }>(
    `SELECT r.id FROM real_estate r
     WHERE ${latestValuationOn('$1')} > 0
     OR EXISTS (
       SELECT 1 FROM valuation
       WHERE real_estate_id = r.id AND date > $1 AND date <= $2 AND amount_minor > 0
     )
     ORDER BY r.id`,
    [from, to],
  );
  return result.rows.map((row) => row.id);
}

/** A Real Estate with its value on `date`. */
export async function findRealEstateValue(
  db: Queryable,
  id: string,
  date: string,
): Promise<RealEstateValue> {
  if (!realEstateId.safeParse(id).success) throw new NotFoundError(REAL_ESTATE_NOT_FOUND);
  const result = await db.query<RealEstateValue>(`${SELECT_VALUES} WHERE r.id = $2`, [date, id]);
  const found = result.rows[0];
  if (!found) throw new NotFoundError(REAL_ESTATE_NOT_FOUND);
  return found;
}

/** Every Real Estate, by name, with its value on the date. */
export async function listRealEstate(
  ctx: ServiceContext,
  input: OnDateInput,
): Promise<RealEstateValue[]> {
  const { date } = parseInput(onDateInput, input);
  const result = await ctx.db.query<RealEstateValue>(
    `${SELECT_VALUES} ORDER BY lower(r.name), r.name, r.id`,
    [date],
  );
  return result.rows;
}

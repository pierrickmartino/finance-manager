import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, NotFoundError, parseInput } from '../errors';
import type { HistorySnapshot } from '../history';
import { findRealEstate } from './real-estate';

/** What a Real Estate is worth on a date, entered by hand, in CHF minor units. */
export interface Valuation {
  id: string;
  realEstateId: string;
  date: string;
  amountMinor: number;
}

const valuationInput = z.object({
  date: z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' }),
  amountMinor: z
    .number({ error: 'Valuation is required' })
    .int('Valuation must be in minor units')
    .min(0, 'A Valuation cannot be negative')
    .refine((value) => Number.isSafeInteger(value), 'Valuation is too large'),
});

export type ValuationInput = z.input<typeof valuationInput>;

const VALUATION_NOT_FOUND = 'Valuation not found';
const valuationId = z.uuid();

export const VALUATION_COLUMNS = `id, real_estate_id AS "realEstateId", date, amount_minor AS "amountMinor"`;

function snapshot(value: Valuation): HistorySnapshot {
  return { realEstateId: value.realEstateId, date: value.date, amountMinor: value.amountMinor };
}

async function findValuation(db: Queryable, id: string, lock = false): Promise<Valuation> {
  if (!valuationId.safeParse(id).success) throw new NotFoundError(VALUATION_NOT_FOUND);
  const result = await db.query<Valuation>(
    `SELECT ${VALUATION_COLUMNS} FROM valuation WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  const found = result.rows[0];
  if (!found) throw new NotFoundError(VALUATION_NOT_FOUND);
  return found;
}

/** Runs a write that may put a second Valuation on a date, mapping that to a user message. */
async function withOnePerDate<T>(date: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error: unknown) {
    if (isUniqueViolation(error, 'valuation_real_estate_date_unique')) {
      const message = `This Real Estate already has a Valuation on ${date}`;
      throw new ConflictError(message);
    }
    throw error;
  }
}

/** Records what the Real Estate is worth on a date: at most one Valuation per date. */
export async function recordValuation(
  ctx: ServiceContext,
  realEstateId: string,
  input: ValuationInput,
): Promise<Valuation> {
  const values = parseInput(valuationInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    await findRealEstate(tx, realEstateId);
    const result = await withOnePerDate(values.date, () =>
      tx.query<Valuation>(
        `INSERT INTO valuation (real_estate_id, date, amount_minor) VALUES ($1, $2, $3)
         RETURNING ${VALUATION_COLUMNS}`,
        [realEstateId, values.date, values.amountMinor],
      ),
    );
    const created = result.rows[0]!;
    await history.record('valuation', created.id, null, snapshot(created));
    return created;
  });
}

/** Changes a Valuation's date or amount: still at most one Valuation per date. */
export async function updateValuation(
  ctx: ServiceContext,
  id: string,
  input: ValuationInput,
): Promise<Valuation> {
  const values = parseInput(valuationInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    const before = await findValuation(tx, id, true);
    const result = await withOnePerDate(values.date, () =>
      tx.query<Valuation>(
        `UPDATE valuation SET date = $1, amount_minor = $2 WHERE id = $3
         RETURNING ${VALUATION_COLUMNS}`,
        [values.date, values.amountMinor, id],
      ),
    );
    const after = result.rows[0]!;
    await history.record('valuation', id, snapshot(before), snapshot(after));
    return after;
  });
}

export async function deleteValuation(ctx: ServiceContext, id: string): Promise<void> {
  await mutate(ctx, async ({ tx, history }) => {
    const before = await findValuation(tx, id, true);
    await tx.query('DELETE FROM valuation WHERE id = $1', [id]);
    await history.record('valuation', id, snapshot(before), null);
  });
}

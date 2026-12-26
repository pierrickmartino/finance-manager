import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, NotFoundError, parseInput } from '../errors';
import { findRealEstate } from '../real-estate';

/** A debt secured on one of the household's Real Estate, named by the user. */
export interface Mortgage {
  id: string;
  name: string;
}

const MAX_NAME_LENGTH = 100;
const MORTGAGE_NOT_FOUND = 'Mortgage not found';
const mortgageId = z.uuid();

const nameInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Mortgage name is required')
    .max(MAX_NAME_LENGTH, `Mortgage name must be at most ${MAX_NAME_LENGTH} characters`),
});

const realEstateInput = z.object({
  realEstateId: z.uuid({ error: 'Choose the Real Estate the Mortgage is secured on' }),
});

const mortgageInput = nameInput.extend(realEstateInput.shape);

/** What creating a Mortgage takes: its name and the Real Estate it is secured on. */
export type MortgageInput = z.input<typeof mortgageInput>;
/** A Mortgage's new name. */
export type MortgageNameInput = z.input<typeof nameInput>;
/** The Real Estate a Mortgage is secured on, as changed. */
export type MortgageRealEstateInput = z.input<typeof realEstateInput>;

/** Runs a write that may reuse another Mortgage's name, mapping that to a user message. */
async function withUniqueName<T>(name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error: unknown) {
    if (isUniqueViolation(error, 'mortgage_name_unique')) {
      throw new ConflictError(`A Mortgage named "${name}" already exists`);
    }
    throw error;
  }
}

/** A Mortgage as stored, with the Real Estate it is secured on; null for one created before it named one. */
export interface MortgageRecord extends Mortgage {
  realEstateId: string | null;
}

export async function findMortgage(
  db: Queryable,
  id: string,
  lock = false,
): Promise<MortgageRecord> {
  if (!mortgageId.safeParse(id).success) throw new NotFoundError(MORTGAGE_NOT_FOUND);
  const result = await db.query<MortgageRecord>(
    `SELECT id, name, real_estate_id AS "realEstateId" FROM mortgage WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  const mortgage = result.rows[0];
  if (!mortgage) throw new NotFoundError(MORTGAGE_NOT_FOUND);
  return mortgage;
}

/** Creates a Mortgage secured on a Real Estate: a new Mortgage always names one. */
export async function createMortgage(ctx: ServiceContext, input: MortgageInput): Promise<Mortgage> {
  const { name, realEstateId } = parseInput(mortgageInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      // Locked so it can't be deleted before the Mortgage names it.
      await findRealEstate(tx, realEstateId, true);
      const result = await tx.query<Mortgage>(
        'INSERT INTO mortgage (name, real_estate_id) VALUES ($1, $2) RETURNING id, name',
        [name, realEstateId],
      );
      const mortgage = result.rows[0]!;
      await history.record('mortgage', mortgage.id, null, { name: mortgage.name, realEstateId });
      return mortgage;
    }),
  );
}

/** Changes the Real Estate a Mortgage is secured on, or links one created before it had one. */
export async function changeMortgageRealEstate(
  ctx: ServiceContext,
  id: string,
  input: MortgageRealEstateInput,
): Promise<void> {
  const { realEstateId } = parseInput(realEstateInput, input);
  await mutate(ctx, async ({ tx, history }) => {
    const before = await findMortgage(tx, id, true);
    await findRealEstate(tx, realEstateId, true);
    await tx.query('UPDATE mortgage SET real_estate_id = $1 WHERE id = $2', [realEstateId, id]);
    await history.record('mortgage', id, { realEstateId: before.realEstateId }, { realEstateId });
  });
}

export async function renameMortgage(
  ctx: ServiceContext,
  id: string,
  input: MortgageNameInput,
): Promise<Mortgage> {
  const { name } = parseInput(nameInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const before = await findMortgage(tx, id, true);
      const result = await tx.query<Mortgage>(
        'UPDATE mortgage SET name = $1 WHERE id = $2 RETURNING id, name',
        [name, id],
      );
      const after = result.rows[0]!;
      await history.record('mortgage', id, { name: before.name }, { name: after.name });
      return after;
    }),
  );
}

/** One Mortgage by its id, for its name alone; `getMortgageSummary` reads its figures. */
export async function getMortgage(ctx: ServiceContext, id: string): Promise<Mortgage> {
  const { name } = await findMortgage(ctx.db, id);
  return { id, name };
}

/** Every Mortgage, by name. */
export async function listMortgages(ctx: ServiceContext): Promise<Mortgage[]> {
  const result = await ctx.db.query<Mortgage>(
    'SELECT id, name FROM mortgage ORDER BY lower(name), name, id',
  );
  return result.rows;
}

/** Every Mortgage naming no Real Estate, as the migration that linked them left each, by name. */
export async function listMortgagesWithoutRealEstate(ctx: ServiceContext): Promise<Mortgage[]> {
  const result = await ctx.db.query<Mortgage>(
    `SELECT id, name FROM mortgage WHERE real_estate_id IS NULL ORDER BY lower(name), name, id`,
  );
  return result.rows;
}

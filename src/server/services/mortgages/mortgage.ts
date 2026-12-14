import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, NotFoundError, parseInput } from '../errors';

/** A debt secured on one of the household's homes, named by the user. */
export interface Mortgage {
  id: string;
  name: string;
}

const MAX_NAME_LENGTH = 100;
const MORTGAGE_NOT_FOUND = 'Mortgage not found';
const mortgageId = z.uuid();

const mortgageInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Mortgage name is required')
    .max(MAX_NAME_LENGTH, `Mortgage name must be at most ${MAX_NAME_LENGTH} characters`),
});

export type MortgageInput = z.input<typeof mortgageInput>;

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

export async function findMortgage(db: Queryable, id: string, lock = false): Promise<Mortgage> {
  if (!mortgageId.safeParse(id).success) throw new NotFoundError(MORTGAGE_NOT_FOUND);
  const result = await db.query<Mortgage>(
    `SELECT id, name FROM mortgage WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  const mortgage = result.rows[0];
  if (!mortgage) throw new NotFoundError(MORTGAGE_NOT_FOUND);
  return mortgage;
}

export async function createMortgage(ctx: ServiceContext, input: MortgageInput): Promise<Mortgage> {
  const { name } = parseInput(mortgageInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const result = await tx.query<Mortgage>(
        'INSERT INTO mortgage (name) VALUES ($1) RETURNING id, name',
        [name],
      );
      const mortgage = result.rows[0]!;
      await history.record('mortgage', mortgage.id, null, { name: mortgage.name });
      return mortgage;
    }),
  );
}

export async function renameMortgage(
  ctx: ServiceContext,
  id: string,
  input: MortgageInput,
): Promise<Mortgage> {
  const { name } = parseInput(mortgageInput, input);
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

/** Every Mortgage, by name. */
export async function listMortgages(ctx: ServiceContext): Promise<Mortgage[]> {
  const result = await ctx.db.query<Mortgage>(
    'SELECT id, name FROM mortgage ORDER BY lower(name), name, id',
  );
  return result.rows;
}

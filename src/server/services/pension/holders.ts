import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, NotFoundError, parseInput } from '../errors';

/** The person a 3a Account belongs to, named by the user (ADR-0047). A label, not a login. */
export interface Holder {
  id: string;
  name: string;
}

const MAX_NAME_LENGTH = 100;
const HOLDER_NOT_FOUND = 'Holder not found';
const holderId = z.uuid();

const holderInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Holder name is required')
    .max(MAX_NAME_LENGTH, `Holder name must be at most ${MAX_NAME_LENGTH} characters`),
});

export type HolderInput = z.input<typeof holderInput>;

/** Runs a write that may reuse another Holder's name, mapping that to a user message. */
async function withUniqueName<T>(name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error: unknown) {
    if (isUniqueViolation(error, 'holder_name_unique')) {
      throw new ConflictError(`A Holder named "${name}" already exists`);
    }
    throw error;
  }
}

/** Reads a Holder; `lock` keeps it from being changed or deleted until the transaction ends. */
export async function findHolder(db: Queryable, id: string, lock = false): Promise<Holder> {
  if (!holderId.safeParse(id).success) throw new NotFoundError(HOLDER_NOT_FOUND);
  const result = await db.query<Holder>(
    `SELECT id, name FROM holder WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
    [id],
  );
  const found = result.rows[0];
  if (!found) throw new NotFoundError(HOLDER_NOT_FOUND);
  return found;
}

export async function createHolder(ctx: ServiceContext, input: HolderInput): Promise<Holder> {
  const { name } = parseInput(holderInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const result = await tx.query<Holder>(
        'INSERT INTO holder (name) VALUES ($1) RETURNING id, name',
        [name],
      );
      const created = result.rows[0]!;
      await history.record('holder', created.id, null, { name: created.name });
      return created;
    }),
  );
}

export async function renameHolder(
  ctx: ServiceContext,
  id: string,
  input: HolderInput,
): Promise<Holder> {
  const { name } = parseInput(holderInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const before = await findHolder(tx, id, true);
      const result = await tx.query<Holder>(
        'UPDATE holder SET name = $1, updated_at = now() WHERE id = $2 RETURNING id, name',
        [name, id],
      );
      const after = result.rows[0]!;
      await history.record('holder', id, { name: before.name }, { name: after.name });
      return after;
    }),
  );
}

/**
 * Deletes a Holder nothing names. Refused while a 3a Account names it, so no Account loses its
 * Holder by accident; the refusal names each one, as an archived one is easily forgotten. The
 * Holder's lock keeps a new one from naming it meanwhile, and its foreign key backs this up.
 */
export async function deleteHolder(ctx: ServiceContext, id: string): Promise<void> {
  await mutate(ctx, async ({ tx, history }) => {
    const before = await findHolder(tx, id, true);
    const accounts = await tx.query<{ name: string }>(
      'SELECT name FROM account WHERE holder_id = $1 ORDER BY lower(name), name, id',
      [id],
    );
    if (accounts.rows.length > 0) {
      const names = accounts.rows.map(({ name }) => `"${name}"`).join(', ');
      throw new ConflictError(
        `"${before.name}" can't be deleted while a 3a Account names this Holder: ${names}. Change or clear the Holder there first.`,
      );
    }
    await tx.query('DELETE FROM holder WHERE id = $1', [id]);
    await history.record('holder', id, { name: before.name }, null);
  });
}

/** Every Holder, by name. */
export async function listHolders(ctx: ServiceContext): Promise<Holder[]> {
  const result = await ctx.db.query<Holder>(
    'SELECT id, name FROM holder ORDER BY lower(name), name, id',
  );
  return result.rows;
}

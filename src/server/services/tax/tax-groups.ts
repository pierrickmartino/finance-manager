import { z } from 'zod';
import type { CategoryGroupType } from '@/lib/categories';
import type { Queryable } from '@/server/db/client';
import { CATEGORY_ORDER, findCategory, GROUP_ORDER } from '../categories/model';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, NotFoundError, parseInput } from '../errors';

/** A heading of the Tax file, named by the user, gathering the Categories marked with it. */
export interface TaxGroup {
  id: string;
  name: string;
}

/** A Category and the Tax group it is marked with, for every Tax year. */
export interface CategoryMark {
  id: string;
  name: string;
  groupName: string;
  groupType: CategoryGroupType;
  /** Null for a Category with no Tax group. */
  taxGroupId: string | null;
}

const MAX_NAME_LENGTH = 100;
const TAX_GROUP_NOT_FOUND = 'Tax group not found';
const taxGroupId = z.uuid();

const taxGroupInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tax group name is required')
    .max(MAX_NAME_LENGTH, `Tax group name must be at most ${MAX_NAME_LENGTH} characters`),
});
const markInput = z.object({ taxGroupId: z.uuid('Choose a Tax group').nullable() });

export type TaxGroupInput = z.input<typeof taxGroupInput>;
export type CategoryMarkInput = z.input<typeof markInput>;

/** Runs a write that may reuse another Tax group's name, mapping that to a user message. */
async function withUniqueName<T>(name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error: unknown) {
    if (isUniqueViolation(error, 'tax_group_name_unique')) {
      throw new ConflictError(`A Tax group named "${name}" already exists`);
    }
    throw error;
  }
}

/** Reads a Tax group and keeps it from being changed or deleted until the transaction ends. */
async function lockTaxGroup(tx: Queryable, id: string): Promise<TaxGroup> {
  if (!taxGroupId.safeParse(id).success) throw new NotFoundError(TAX_GROUP_NOT_FOUND);
  const result = await tx.query<TaxGroup>(
    'SELECT id, name FROM tax_group WHERE id = $1 FOR UPDATE',
    [id],
  );
  const found = result.rows[0];
  if (!found) throw new NotFoundError(TAX_GROUP_NOT_FOUND);
  return found;
}

export async function createTaxGroup(ctx: ServiceContext, input: TaxGroupInput): Promise<TaxGroup> {
  const { name } = parseInput(taxGroupInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const result = await tx.query<TaxGroup>(
        'INSERT INTO tax_group (name) VALUES ($1) RETURNING id, name',
        [name],
      );
      const created = result.rows[0]!;
      await history.record('tax_group', created.id, null, { name: created.name });
      return created;
    }),
  );
}

export async function renameTaxGroup(
  ctx: ServiceContext,
  id: string,
  input: TaxGroupInput,
): Promise<TaxGroup> {
  const { name } = parseInput(taxGroupInput, input);
  return withUniqueName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const before = await lockTaxGroup(tx, id);
      const result = await tx.query<TaxGroup>(
        'UPDATE tax_group SET name = $1, updated_at = now() WHERE id = $2 RETURNING id, name',
        [name, id],
      );
      const after = result.rows[0]!;
      await history.record('tax_group', id, { name: before.name }, { name: after.name });
      return after;
    }),
  );
}

/**
 * Deletes a Tax group. Its Categories stay and only lose their mark, each recorded in the same
 * Batch: the foreign key alone would clear them without a trace.
 */
export async function deleteTaxGroup(ctx: ServiceContext, id: string): Promise<void> {
  await mutate(ctx, async ({ tx, history }) => {
    const before = await lockTaxGroup(tx, id);
    const cleared = await tx.query<{ id: string }>(
      `UPDATE category SET tax_group_id = NULL
       WHERE tax_group_id = $1 RETURNING id`,
      [id],
    );
    await history.recordMany(
      'category',
      cleared.rows.map((category) => ({
        entityId: category.id,
        before: { taxGroupId: id },
        after: { taxGroupId: null },
      })),
    );
    await tx.query('DELETE FROM tax_group WHERE id = $1', [id]);
    await history.record('tax_group', id, { name: before.name }, null);
  });
}

/**
 * Marks a Category with a Tax group in place of any it had, or removes its mark (null). One mark
 * serves every Tax year. The Tax group is locked before the Category, as deleting one does.
 */
export async function markCategory(
  ctx: ServiceContext,
  categoryId: string,
  input: CategoryMarkInput,
): Promise<void> {
  const next = parseInput(markInput, input).taxGroupId;
  await mutate(ctx, async ({ tx, history }) => {
    if (next !== null) await lockTaxGroup(tx, next);
    await findCategory(tx, categoryId, true);
    const result = await tx.query<{ taxGroupId: string | null }>(
      'SELECT tax_group_id AS "taxGroupId" FROM category WHERE id = $1',
      [categoryId],
    );
    const before = result.rows[0]!.taxGroupId;
    if (before === next) return;
    await tx.query('UPDATE category SET tax_group_id = $1 WHERE id = $2', [next, categoryId]);
    await history.record('category', categoryId, { taxGroupId: before }, { taxGroupId: next });
  });
}

/** Every Tax group, by name. */
export async function listTaxGroups(ctx: ServiceContext): Promise<TaxGroup[]> {
  const result = await ctx.db.query<TaxGroup>(
    'SELECT id, name FROM tax_group ORDER BY lower(name), name, id',
  );
  return result.rows;
}

/** Every Category with its mark, in the Categories page's order. */
export async function listCategoryMarks(ctx: ServiceContext): Promise<CategoryMark[]> {
  const result = await ctx.db.query<CategoryMark>(
    `SELECT c.id, c.name, g.name AS "groupName", g.type AS "groupType",
            c.tax_group_id AS "taxGroupId"
     FROM category c JOIN category_group g ON g.id = c.group_id
     ORDER BY ${GROUP_ORDER}, ${CATEGORY_ORDER}`,
  );
  return result.rows;
}

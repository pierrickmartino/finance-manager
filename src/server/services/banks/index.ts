import { z } from 'zod';
import { normalizeWebsite } from '@/lib/banks/website';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, NotFoundError, parseInput } from '../errors';

export interface Bank {
  id: string;
  name: string;
  /** Its website's bare host name (`ubs.com`), where its logo comes from; null when none. */
  website: string | null;
}

const MAX_NAME_LENGTH = 100;
const BANK_NOT_FOUND = 'Bank not found';
const BANK_COLUMNS = 'id, name, website';

/** A website as typed: its bare host name, null when blank (undefined or omitted: none). */
const websiteInput = z
  .string()
  .max(2048, 'Website is too long')
  .nullish()
  .transform((typed, issue) => {
    const website = normalizeWebsite(typed ?? '');
    if (website !== undefined) return website;
    issue.addIssue({ code: 'custom', message: 'Website must be a web address, like ubs.com' });
    return z.NEVER;
  });

const createBankInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Bank name is required')
    .max(MAX_NAME_LENGTH, `Bank name must be at most ${MAX_NAME_LENGTH} characters`),
  website: websiteInput,
});

export type CreateBankInput = z.input<typeof createBankInput>;

export async function createBank(ctx: ServiceContext, input: CreateBankInput): Promise<Bank> {
  const { name, website } = parseInput(createBankInput, input);
  try {
    return await mutate(ctx, async ({ tx, history }) => {
      const result = await tx.query<Bank>(
        `INSERT INTO bank (name, website) VALUES ($1, $2) RETURNING ${BANK_COLUMNS}`,
        [name, website],
      );
      const bank = result.rows[0]!;
      await history.record('bank', bank.id, null, { name: bank.name, website: bank.website });
      return bank;
    });
  } catch (error: unknown) {
    if (isUniqueViolation(error, 'bank_name_unique')) {
      throw new ConflictError(`A Bank named "${name}" already exists`);
    }
    throw error;
  }
}

const bankId = z.uuid();
const updateWebsiteInput = z.object({ website: websiteInput });

export type UpdateBankWebsiteInput = z.input<typeof updateWebsiteInput>;

/** Sets a Bank's website, or clears it when blank. */
export async function updateBankWebsite(
  ctx: ServiceContext,
  id: string,
  input: UpdateBankWebsiteInput,
): Promise<Bank> {
  if (!bankId.safeParse(id).success) throw new NotFoundError(BANK_NOT_FOUND);
  const { website } = parseInput(updateWebsiteInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    const before = await tx.query<Bank>(
      `SELECT ${BANK_COLUMNS} FROM bank WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const bank = before.rows[0];
    if (!bank) throw new NotFoundError(BANK_NOT_FOUND);
    const after = await tx.query<Bank>(
      `UPDATE bank SET website = $1 WHERE id = $2 RETURNING ${BANK_COLUMNS}`,
      [website, id],
    );
    const updated = after.rows[0]!;
    await history.record(
      'bank',
      id,
      { name: bank.name, website: bank.website },
      { name: updated.name, website: updated.website },
    );
    return updated;
  });
}

export async function listBanks(ctx: ServiceContext): Promise<Bank[]> {
  const result = await ctx.db.query<Bank>(
    `SELECT ${BANK_COLUMNS} FROM bank ORDER BY lower(name), name`,
  );
  return result.rows;
}

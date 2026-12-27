import { z } from 'zod';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, isUniqueViolation, NotFoundError, parseInput } from '../errors';
import { forgetUnusedLogos } from '../logos/cleanup';
import { websiteInput } from '../website';

export interface Bank {
  id: string;
  name: string;
  /** Its website's bare host name (`ubs.com`), where its logo comes from; null when none. */
  website: string | null;
}

const MAX_NAME_LENGTH = 100;
const BANK_NOT_FOUND = 'Bank not found';
const BANK_COLUMNS = 'id, name, website';

const bankName = z
  .string()
  .trim()
  .min(1, 'Bank name is required')
  .max(MAX_NAME_LENGTH, `Bank name must be at most ${MAX_NAME_LENGTH} characters`);

const createBankInput = z.object({ name: bankName, website: websiteInput });

/** Maps the name uniqueness violation to a user message. */
async function uniqueBankName<T>(name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error: unknown) {
    if (isUniqueViolation(error, 'bank_name_unique')) {
      throw new ConflictError(`A Bank named "${name}" already exists`);
    }
    throw error;
  }
}

export type CreateBankInput = z.input<typeof createBankInput>;

export async function createBank(ctx: ServiceContext, input: CreateBankInput): Promise<Bank> {
  const { name, website } = parseInput(createBankInput, input);
  return uniqueBankName(name, () =>
    mutate(ctx, async ({ tx, history }) => {
      const result = await tx.query<Bank>(
        `INSERT INTO bank (name, website) VALUES ($1, $2) RETURNING ${BANK_COLUMNS}`,
        [name, website],
      );
      const bank = result.rows[0]!;
      await history.record('bank', bank.id, null, { name: bank.name, website: bank.website });
      return bank;
    }),
  );
}

const bankId = z.uuid();
const updateBankInput = z.object({ name: bankName.optional(), website: websiteInput });

export type UpdateBankInput = z.input<typeof updateBankInput>;

/** Changes a Bank's name and its website, cleared when blank. What `input` leaves out stays. */
export async function updateBank(
  ctx: ServiceContext,
  id: string,
  input: UpdateBankInput,
): Promise<Bank> {
  if (!bankId.safeParse(id).success) throw new NotFoundError(BANK_NOT_FOUND);
  const changes = parseInput(updateBankInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    const before = await tx.query<Bank>(
      `SELECT ${BANK_COLUMNS} FROM bank WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const bank = before.rows[0];
    if (!bank) throw new NotFoundError(BANK_NOT_FOUND);
    const name = changes.name ?? bank.name;
    const website = input.website === undefined ? bank.website : changes.website;
    const after = await uniqueBankName(name, () =>
      tx.query<Bank>(
        `UPDATE bank SET name = $1, website = $2 WHERE id = $3 RETURNING ${BANK_COLUMNS}`,
        [name, website, id],
      ),
    );
    const updated = after.rows[0]!;
    await forgetUnusedLogos(tx, [bank.website]);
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

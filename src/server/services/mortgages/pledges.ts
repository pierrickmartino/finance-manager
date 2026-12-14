import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, NotFoundError, parseInput, ValidationError } from '../errors';
import { findMortgage } from './mortgage';

/** A Pledged 3a (GLOSSARY): a whole 3a Account pledged to one Mortgage. */
export interface Pledge {
  accountId: string;
  mortgageId: string;
}

/** A 3a Account pledged to a Mortgage, as the Mortgage reads it. */
export interface PledgedAccount {
  accountId: string;
  accountName: string;
  bankName: string;
  currency: string;
}

/** A 3a Account that could be pledged. */
export interface PledgeCandidate {
  id: string;
  name: string;
  bankName: string;
  currency: string;
}

const ACCOUNT_NOT_FOUND = 'Account not found';
const accountId = z.uuid();

const pledgeInput = z.object({
  accountId: z.string({ error: 'Choose a 3a Account' }).min(1, 'Choose a 3a Account'),
});

export type PledgeInput = z.input<typeof pledgeInput>;

/**
 * Pledges a whole 3a Account to the Mortgage. A 3a is pledged to at most one Mortgage. No money
 * moves and Net worth stays as it is: the 3a's balance now counts in the Mortgage's Net debt, and
 * money moved into it as Indirect amortisation.
 */
export async function pledgeAccount(
  ctx: ServiceContext,
  mortgageId: string,
  input: PledgeInput,
): Promise<Pledge> {
  const values = parseInput(pledgeInput, input);
  if (!accountId.safeParse(values.accountId).success) throw new NotFoundError(ACCOUNT_NOT_FOUND);
  return mutate(ctx, async ({ tx, history }) => {
    await findMortgage(tx, mortgageId);
    const account = await tx.query<{ kind: string; mortgageName: string | null }>(
      `SELECT a.kind, m.name AS "mortgageName"
       FROM account a
       LEFT JOIN pledge p ON p.account_id = a.id
       LEFT JOIN mortgage m ON m.id = p.mortgage_id
       WHERE a.id = $1 FOR UPDATE OF a`,
      [values.accountId],
    );
    const found = account.rows[0];
    if (!found) throw new NotFoundError(ACCOUNT_NOT_FOUND);
    if (found.kind !== '3a') throw new ValidationError('Only a 3a Account can be pledged');
    if (found.mortgageName !== null) {
      throw new ConflictError(`This 3a is already pledged to "${found.mortgageName}"`);
    }
    await tx.query('INSERT INTO pledge (account_id, mortgage_id) VALUES ($1, $2)', [
      values.accountId,
      mortgageId,
    ]);
    const pledge: Pledge = { accountId: values.accountId, mortgageId };
    await history.record('pledge', values.accountId, null, { ...pledge });
    return pledge;
  });
}

/** Releases the pledge of a 3a Account: it no longer counts in any Mortgage. */
export async function unpledgeAccount(ctx: ServiceContext, id: string): Promise<void> {
  if (!accountId.safeParse(id).success) throw new NotFoundError('Pledge not found');
  await mutate(ctx, async ({ tx, history }) => {
    const result = await tx.query<Pledge>(
      `DELETE FROM pledge WHERE account_id = $1
       RETURNING account_id AS "accountId", mortgage_id AS "mortgageId"`,
      [id],
    );
    const pledge = result.rows[0];
    if (!pledge) throw new NotFoundError('Pledge not found');
    await history.record('pledge', id, { ...pledge }, null);
  });
}

/** The 3a Accounts pledged to the Mortgage, by Bank and name. */
export async function loadPledgedAccounts(
  db: Queryable,
  mortgageId: string,
): Promise<PledgedAccount[]> {
  const result = await db.query<PledgedAccount>(
    `SELECT a.id AS "accountId", a.name AS "accountName", b.name AS "bankName", a.currency
     FROM pledge p
     JOIN account a ON a.id = p.account_id
     JOIN bank b ON b.id = a.bank_id
     WHERE p.mortgage_id = $1
     ORDER BY lower(b.name), lower(a.name), a.id`,
    [mortgageId],
  );
  return result.rows;
}

/** The active 3a Accounts pledged to no Mortgage yet, by Bank and name. */
export async function listPledgeCandidates(ctx: ServiceContext): Promise<PledgeCandidate[]> {
  const result = await ctx.db.query<PledgeCandidate>(
    `SELECT a.id, a.name, b.name AS "bankName", a.currency
     FROM account a
     JOIN bank b ON b.id = a.bank_id
     WHERE a.kind = '3a' AND a.archived_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM pledge p WHERE p.account_id = a.id)
     ORDER BY lower(b.name), lower(a.name), a.id`,
  );
  return result.rows;
}

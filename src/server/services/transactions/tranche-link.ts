import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import type { CategoryGroupType } from '../categories';
import { ValidationError } from '../errors';
import { TRANCHE_NAME } from '../mortgages/tranches';

/**
 * A Transaction or a Split line can name a Tranche (GLOSSARY: Borrowing): Mortgage interest, under
 * an Expense Category, names the Tranche it pays interest for; a line on a Tranche's own loan
 * Account names the Tranche it repays (a Principal repayment, ADR-0043). The link is stored with
 * the classification; Rules and recognition never set it.
 */

/** The Tranche a Transaction or Split line names. */
export interface TrancheRef {
  id: string;
  name: string;
  /** The loan Account holding it. */
  accountId: string;
}

/** The SQL aliases of the rows that name a Tranche: a Transaction (`t`) or a Split line (`sl`). */
export type TrancheOwnerAlias = 't' | 'sl';

/** SQL: the Tranche a row aliased `owner` names, as a TrancheRef, or NULL. */
export const SELECT_TRANCHE_REF = (owner: TrancheOwnerAlias): string =>
  `(SELECT json_build_object('id', tr.id, 'name', ${TRANCHE_NAME}, 'accountId', tr.account_id)
      FROM tranche tr JOIN account a ON a.id = tr.account_id
     WHERE tr.id = ${owner}.tranche_id)`;

/**
 * SQL: whether the Tranche a row aliased `owner` names is held in the Account `accountId` (a
 * column), the Account the row is on: a Principal repayment, whatever its Category.
 */
export const NAMES_OWN_TRANCHE = (owner: string, accountId: string): string =>
  `EXISTS (SELECT 1 FROM tranche own
            WHERE own.id = ${owner}.tranche_id AND own.account_id = ${accountId})`;

/**
 * What a Tranche may be named on: a line on its own loan Account, or Mortgage interest in an
 * Expense Category, in the Tranche's Currency.
 */
export interface TrancheNaming {
  /** The Account of the Transaction the line is on. */
  accountId: string;
  /** The Category group type the line ends up under; null without a Category. */
  groupType: CategoryGroupType | null;
  /** The Currency of the Transaction paying. */
  currency: string;
  /** "Transaction" or "Split line", for the refusal. */
  what: string;
}

const trancheId = z.uuid();

/**
 * The Tranche id to store: `id` checked against what it is named on, or null for none. A line on
 * the Tranche's own loan Account may name it whatever its Category; any other line only as
 * Mortgage interest, in an Expense Category and the Tranche's Currency.
 */
export async function resolveTrancheId(
  db: Queryable,
  id: string | null | undefined,
  { accountId, groupType, currency, what }: TrancheNaming,
): Promise<string | null> {
  if (id == null) return null;
  const notTranche = new ValidationError('Choose a Tranche of a Mortgage');
  if (!trancheId.safeParse(id).success) throw notTranche;
  const result = await db.query<{ accountId: string; currency: string }>(
    `SELECT tr.account_id AS "accountId", a.currency
       FROM tranche tr JOIN account a ON a.id = tr.account_id
      WHERE tr.id = $1`,
    [id],
  );
  const tranche = result.rows[0];
  if (!tranche) throw notTranche;
  if (tranche.accountId === accountId) return id;
  if (groupType !== 'expense') {
    throw new ValidationError(
      `Only a ${what} in an Expense Category, or on the Tranche's loan Account, can name a Tranche`,
    );
  }
  if (tranche.currency !== currency) {
    throw new ValidationError("Mortgage interest must be paid in its Tranche's Currency");
  }
  return id;
}

/** The Category group type of each Category id (those that exist). */
export async function groupTypesOf(
  db: Queryable,
  categoryIds: readonly (string | null)[],
): Promise<Map<string, CategoryGroupType>> {
  const ids = categoryIds.filter((id): id is string => id !== null);
  if (ids.length === 0) return new Map();
  const result = await db.query<{ id: string; type: CategoryGroupType }>(
    `SELECT c.id, g.type FROM category c JOIN category_group g ON g.id = c.group_id
      WHERE c.id = ANY($1::uuid[])`,
    [ids],
  );
  return new Map(result.rows.map((row) => [row.id, row.type]));
}

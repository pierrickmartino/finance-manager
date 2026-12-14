import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import type { CategoryGroupType } from '../categories';
import { ValidationError } from '../errors';

/**
 * Mortgage interest (GLOSSARY: Borrowing): a Transaction or a Split line under an Expense
 * Category can name the Tranche it pays interest for. The link is stored with the
 * classification; Rules and recognition never set it.
 */

/** The Tranche a Transaction or Split line names: its loan Account. */
export interface TrancheRef {
  id: string;
  name: string;
}

/** The SQL aliases of the rows that name a Tranche: a Transaction (`t`) or a Split line (`sl`). */
export type TrancheOwnerAlias = 't' | 'sl';

/** SQL: the Tranche a row aliased `owner` names, as a TrancheRef, or NULL. */
export const SELECT_TRANCHE_REF = (owner: TrancheOwnerAlias): string =>
  `(SELECT json_build_object('id', ta.id, 'name', ta.name)
      FROM tranche tr JOIN account ta ON ta.id = tr.account_id
     WHERE tr.account_id = ${owner}.tranche_id)`;

/** What a Tranche may be named on: an Expense Category, in the Tranche's Currency. */
export interface TrancheNaming {
  /** The Category group type the line ends up under; null without a Category. */
  groupType: CategoryGroupType | null;
  /** The Currency of the Transaction paying. */
  currency: string;
  /** "Transaction" or "Split line", for the refusal. */
  what: string;
}

const trancheId = z.uuid();

/**
 * The Tranche id to store: `id` checked against what it is named on, or null for none. Refuses a
 * line outside an Expense Category, an Account that is no Tranche, and another Currency.
 */
export async function resolveTrancheId(
  db: Queryable,
  id: string | null | undefined,
  { groupType, currency, what }: TrancheNaming,
): Promise<string | null> {
  if (id == null) return null;
  if (groupType !== 'expense') {
    throw new ValidationError(`Only a ${what} in an Expense Category can name a Tranche`);
  }
  const notTranche = new ValidationError('Choose a Tranche of a Mortgage');
  if (!trancheId.safeParse(id).success) throw notTranche;
  const result = await db.query<{ currency: string }>(
    `SELECT a.currency FROM tranche tr JOIN account a ON a.id = tr.account_id
      WHERE tr.account_id = $1`,
    [id],
  );
  const tranche = result.rows[0];
  if (!tranche) throw notTranche;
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

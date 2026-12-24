import { z } from 'zod';
import { addDays } from '@/lib/dates';
import type { Queryable } from '@/server/db/client';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, NotFoundError, parseInput, ValidationError } from '../errors';
import type { HistorySnapshot } from '../history';
import { findMortgage, type Mortgage } from './mortgage';
import {
  trancheInput,
  trancheTermsInput,
  type RateType,
  type TrancheInput,
  type TrancheTermsInput,
} from './input';
import { balanceTakenOver, loadRepayments, loadTrancheBases } from './tranche-balances';

/** A Tranche of a Mortgage: a part of a loan Account, with its terms and amount borrowed. */
export interface TrancheTerms {
  id: string;
  /** The loan Account holding it. */
  accountId: string;
  mortgageId: string;
  rateType: RateType;
  /** The fixed rate, or for SARON the bank's margin, in basis points. */
  rateBasisPoints: number;
  startDate: string;
  maturityDate: string | null;
  /** Owed from the start date: positive, in minor units of the Account's Currency. */
  amountBorrowedMinor: number;
  /** The Tranche of the same Account it took over from (a Refinancing); null when none. */
  replacesTrancheId: string | null;
}

export const TRANCHE_COLUMNS = `tr.id, tr.account_id AS "accountId", tr.mortgage_id AS "mortgageId",
  tr.rate_type AS "rateType", tr.rate_basis_points AS "rateBasisPoints",
  tr.start_date AS "startDate", tr.maturity_date AS "maturityDate",
  tr.amount_borrowed_minor AS "amountBorrowedMinor",
  tr.replaces_tranche_id AS "replacesTrancheId"`;

/**
 * SQL: a Tranche's name, for a Tranche aliased `tr` in an Account aliased `a`: the Account's name,
 * and its start date, in the user's format (Settings), when the Account holds several Tranches.
 */
export const TRANCHE_NAME = `CASE
    WHEN EXISTS (SELECT 1 FROM tranche sib WHERE sib.account_id = tr.account_id AND sib.id <> tr.id)
    THEN a.name || ' · ' ||
      to_char(tr.start_date, COALESCE((SELECT date_format FROM settings), 'dd.mm.yyyy'))
    ELSE a.name END`;

function snapshot(terms: TrancheTerms): HistorySnapshot {
  return { ...terms };
}

/** Locks the loan Account and refuses one that is no loan or holds another Mortgage's Tranches. */
async function lockLoanAccount(db: Queryable, accountId: string, mortgageId: string) {
  const account = await db.query<{ kind: string }>(
    'SELECT kind FROM account WHERE id = $1 FOR UPDATE',
    [accountId],
  );
  const found = account.rows[0];
  if (!found) throw new NotFoundError('Account not found');
  if (found.kind !== 'loan') throw new ValidationError('Only a loan Account can hold a Tranche');
  const other = await db.query<{ name: string }>(
    `SELECT m.name FROM tranche tr JOIN mortgage m ON m.id = tr.mortgage_id
      WHERE tr.account_id = $1 AND tr.mortgage_id <> $2 LIMIT 1`,
    [accountId, mortgageId],
  );
  const taken = other.rows[0];
  if (taken) {
    throw new ConflictError(`This Account already holds a Tranche of "${taken.name}"`);
  }
}

const REPLACES_FIELD = 'replacesTrancheId';

/**
 * The amount borrowed by a Tranche that replaces `replacedId` from `startDate` (a Refinancing in
 * the same Account): the one given, else the balance it takes over. Refuses a Tranche to replace
 * that is in another Account or Mortgage, not started before, or already replaced.
 */
async function takeOver(
  db: Queryable,
  replacedId: string,
  replacing: { accountId: string; mortgageId: string; startDate: string },
  amountBorrowedMinor: number | null,
): Promise<number> {
  const refuse = (message: string): never => {
    throw new ValidationError(message, { [REPLACES_FIELD]: message });
  };
  const result = await db.query<TrancheTerms & { isReplaced: boolean }>(
    `SELECT ${TRANCHE_COLUMNS},
            EXISTS (SELECT 1 FROM tranche r WHERE r.replaces_tranche_id = tr.id) AS "isReplaced"
       FROM tranche tr WHERE tr.id = $1 FOR UPDATE`,
    [replacedId],
  );
  const replaced = result.rows[0];
  if (!replaced || replaced.mortgageId !== replacing.mortgageId) {
    return refuse('Choose a Tranche of this Mortgage to replace');
  }
  if (replaced.accountId !== replacing.accountId) {
    return refuse(
      'Only a Tranche in the same loan Account can be replaced: refinance another by a Transfer',
    );
  }
  if (replaced.isReplaced) return refuse('This Tranche is already replaced');
  if (replaced.startDate >= replacing.startDate) {
    return refuse('The start date must be after the start of the Tranche it replaces');
  }
  if (amountBorrowedMinor !== null) return amountBorrowedMinor;
  // What it owes at the end of the day before: from the start date on, a repayment naming no
  // Tranche counts for the replacing one, the only one open then, so it must not count here too.
  const dayBefore = addDays(replacing.startDate, -1);
  const basis = (await loadTrancheBases(db, [replacedId])).get(replacedId)!;
  const repayments = await loadRepayments(db, [replacedId], { from: null, to: dayBefore });
  const owed = -balanceTakenOver(basis, repayments, dayBefore);
  if (owed <= 0) return refuse('The Tranche it replaces owes nothing on that start date');
  return owed;
}

/**
 * Adds a Tranche to the Mortgage, held in a loan Account (ADR-0043): its terms and the amount it
 * borrowed, owed from its start date. The Account's own opening balance and Transactions are left
 * as they are, whatever their dates. An Account holds Tranches of at most one Mortgage. A Tranche
 * that replaces another in the same Account takes over its balance on the start date.
 */
export async function addTranche(
  ctx: ServiceContext,
  mortgageId: string,
  input: TrancheInput,
): Promise<TrancheTerms> {
  const values = parseInput(trancheInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    await findMortgage(tx, mortgageId);
    await lockLoanAccount(tx, values.accountId, mortgageId);
    const amountBorrowedMinor =
      values.replacesTrancheId === null
        ? values.amountBorrowedMinor
        : await takeOver(
            tx,
            values.replacesTrancheId,
            { ...values, mortgageId },
            values.amountBorrowedMinor,
          );
    if (amountBorrowedMinor === null) {
      throw new ValidationError('Amount borrowed is required', {
        amountBorrowedMinor: 'Amount borrowed is required',
      });
    }
    const inserted = await tx.query<TrancheTerms>(
      `INSERT INTO tranche AS tr
         (account_id, mortgage_id, rate_type, rate_basis_points, start_date, maturity_date,
          amount_borrowed_minor, replaces_tranche_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${TRANCHE_COLUMNS}`,
      [
        values.accountId,
        mortgageId,
        values.rateType,
        values.rateBasisPoints,
        values.startDate,
        values.maturityDate,
        amountBorrowedMinor,
        values.replacesTrancheId,
      ],
    );
    const terms = inserted.rows[0]!;
    await history.record('tranche', terms.id, null, snapshot(terms));
    return terms;
  });
}

const TRANCHE_NOT_FOUND = 'Tranche not found';
const trancheId = z.uuid();

/**
 * The Tranche's terms, locked for the edit, with the start dates bounding its own: the start of
 * the Tranche it replaces and of the one replacing it.
 */
async function findTrancheForUpdate(
  db: Queryable,
  id: string,
): Promise<{ terms: TrancheTerms; replacesFrom: string | null; replacedOn: string | null }> {
  if (!trancheId.safeParse(id).success) throw new NotFoundError(TRANCHE_NOT_FOUND);
  const result = await db.query<
    TrancheTerms & { replacesFrom: string | null; replacedOn: string | null }
  >(
    `SELECT ${TRANCHE_COLUMNS},
            (SELECT o.start_date FROM tranche o WHERE o.id = tr.replaces_tranche_id) AS "replacesFrom",
            (SELECT r.start_date FROM tranche r WHERE r.replaces_tranche_id = tr.id) AS "replacedOn"
       FROM tranche tr WHERE tr.id = $1 FOR UPDATE OF tr`,
    [id],
  );
  const found = result.rows[0];
  if (!found) throw new NotFoundError(TRANCHE_NOT_FOUND);
  const { replacesFrom, replacedOn, ...terms } = found;
  return { terms, replacesFrom, replacedOn };
}

/**
 * Edits a Tranche's terms: its rate type, rate, start and Maturity dates and amount borrowed,
 * checked as when it was added. Its Account is left as it is. A Refinancing keeps its order: the
 * start date stays after the one of the Tranche it replaces and before the one replacing it.
 */
export async function updateTrancheTerms(
  ctx: ServiceContext,
  id: string,
  input: TrancheTermsInput,
): Promise<TrancheTerms> {
  const values = parseInput(trancheTermsInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    const before = await findTrancheForUpdate(tx, id);
    const outOfOrder =
      (before.replacesFrom !== null && values.startDate <= before.replacesFrom) ||
      (before.replacedOn !== null && values.startDate >= before.replacedOn);
    if (outOfOrder) {
      const message = 'The start date must stay between the Tranches of its Refinancing';
      throw new ValidationError(message, { startDate: message });
    }
    const updated = await tx.query<TrancheTerms>(
      `UPDATE tranche AS tr
          SET rate_type = $2, rate_basis_points = $3, start_date = $4, maturity_date = $5,
              amount_borrowed_minor = $6
        WHERE id = $1
        RETURNING ${TRANCHE_COLUMNS}`,
      [
        id,
        values.rateType,
        values.rateBasisPoints,
        values.startDate,
        values.maturityDate,
        values.amountBorrowedMinor,
      ],
    );
    const after = updated.rows[0]!;
    await history.record('tranche', id, snapshot(before.terms), snapshot(after));
    return after;
  });
}

const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`;

/**
 * Deletes a Tranche entered by mistake. Its loan Account and Transactions are left as they are.
 * Refused while anything still names it, as a Category with Transactions is: a Transaction or
 * Split line (name another Tranche first), or the Tranche that replaces it in a Refinancing
 * (delete that one first), so nothing loses its Tranche silently.
 */
export async function deleteTranche(ctx: ServiceContext, id: string): Promise<void> {
  await mutate(ctx, async ({ tx, history }) => {
    const { terms, replacedOn } = await findTrancheForUpdate(tx, id);
    if (replacedOn !== null) {
      throw new ConflictError(
        'Another Tranche replaces this one in a Refinancing: delete that one first',
      );
    }
    const named = await tx.query<{ transactions: number; splitLines: number }>(
      `SELECT (SELECT count(*)::int FROM "transaction" WHERE tranche_id = $1) AS transactions,
              (SELECT count(*)::int FROM split_line WHERE tranche_id = $1) AS "splitLines"`,
      [id],
    );
    const { transactions, splitLines } = named.rows[0]!;
    if (transactions + splitLines > 0) {
      const parts = [
        transactions > 0 && plural(transactions, 'Transaction'),
        splitLines > 0 && plural(splitLines, 'Split line'),
      ].filter(Boolean);
      const verb = transactions + splitLines === 1 ? 'names' : 'name';
      throw new ConflictError(
        `${parts.join(' and ')} ${verb} it: name another Tranche for them first`,
      );
    }
    await tx.query('DELETE FROM tranche WHERE id = $1', [id]);
    await history.record('tranche', id, snapshot(terms), null);
  });
}

/** A loan Account that could become a Tranche. */
export interface TrancheCandidate {
  id: string;
  name: string;
  bankName: string;
  currency: string;
}

/**
 * The active loan Accounts that could hold a Tranche of the Mortgage: those holding no other
 * Mortgage's Tranche, by Bank and name.
 */
export async function listTrancheCandidates(
  ctx: ServiceContext,
  mortgageId: string,
): Promise<TrancheCandidate[]> {
  // Not a Mortgage id: no Mortgage owns it (pages read this beside the Mortgage, not after it).
  if (!z.uuid().safeParse(mortgageId).success) return [];
  const result = await ctx.db.query<TrancheCandidate>(
    `SELECT a.id, a.name, b.name AS "bankName", a.currency
     FROM account a
     JOIN bank b ON b.id = a.bank_id
     WHERE a.kind = 'loan' AND a.archived_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM tranche tr
                        WHERE tr.account_id = a.id AND tr.mortgage_id <> $1::uuid)
     ORDER BY lower(b.name), lower(a.name), a.id`,
    [mortgageId],
  );
  return result.rows;
}

/** The Mortgage whose Tranches the Account holds; null when it holds none. */
export async function findMortgageOfTranche(
  ctx: ServiceContext,
  accountId: string,
): Promise<Mortgage | null> {
  // Not an Account id: it holds no Tranche (pages read this beside the Account, not after it).
  if (!z.uuid().safeParse(accountId).success) return null;
  const result = await ctx.db.query<Mortgage>(
    `SELECT DISTINCT m.id, m.name FROM tranche tr JOIN mortgage m ON m.id = tr.mortgage_id
     WHERE tr.account_id = $1`,
    [accountId],
  );
  return result.rows[0] ?? null;
}

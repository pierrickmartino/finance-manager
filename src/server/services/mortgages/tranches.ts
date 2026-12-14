import type { Queryable } from '@/server/db/client';
import { hasTransactions, refuseOpeningAfterTransactions, setOpeningBalance } from '../accounts';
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
import { z } from 'zod';

/** The terms that make a loan Account a Tranche of a Mortgage. */
export interface TrancheTerms {
  accountId: string;
  mortgageId: string;
  rateType: RateType;
  /** The fixed rate, or for SARON the bank's margin, in basis points. */
  rateBasisPoints: number;
  startDate: string;
  maturityDate: string | null;
}

export const TRANCHE_COLUMNS = `tr.account_id AS "accountId", tr.mortgage_id AS "mortgageId",
  tr.rate_type AS "rateType", tr.rate_basis_points AS "rateBasisPoints",
  tr.start_date AS "startDate", tr.maturity_date AS "maturityDate"`;

function snapshot(terms: TrancheTerms): HistorySnapshot {
  return { ...terms };
}

/**
 * Makes a loan Account a Tranche of the Mortgage, with its terms and opening balance (ADR-0042):
 * from then on its balance is computed from that opening balance and its Transactions, and its
 * Balance snapshots are checks. A loan Account belongs to at most one Mortgage.
 */
export async function addTranche(
  ctx: ServiceContext,
  mortgageId: string,
  input: TrancheInput,
): Promise<TrancheTerms> {
  const values = parseInput(trancheInput, input);
  return mutate(ctx, async (scope) => {
    const { tx, history } = scope;
    await findMortgage(tx, mortgageId);
    const account = await tx.query<{ kind: string; mortgageName: string | null }>(
      `SELECT a.kind, m.name AS "mortgageName"
       FROM account a
       LEFT JOIN tranche tr ON tr.account_id = a.id
       LEFT JOIN mortgage m ON m.id = tr.mortgage_id
       WHERE a.id = $1 FOR UPDATE OF a`,
      [values.accountId],
    );
    const found = account.rows[0];
    if (!found) throw new NotFoundError('Account not found');
    if (found.kind !== 'loan') throw new ValidationError('Only a loan Account can be a Tranche');
    if (found.mortgageName !== null) {
      throw new ConflictError(`This Account is already a Tranche of "${found.mortgageName}"`);
    }
    const opening = await resolveOpening(tx, values);
    await refuseOpeningAfterTransactions(tx, values.accountId, opening.date);
    await setOpeningBalance(scope, values.accountId, opening);
    const inserted = await tx.query<TrancheTerms>(
      `INSERT INTO tranche AS tr
         (account_id, mortgage_id, rate_type, rate_basis_points, start_date, maturity_date)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${TRANCHE_COLUMNS}`,
      [
        values.accountId,
        mortgageId,
        values.rateType,
        values.rateBasisPoints,
        values.startDate,
        values.maturityDate,
      ],
    );
    const terms = inserted.rows[0]!;
    await history.record('tranche', terms.accountId, null, snapshot(terms));
    return terms;
  });
}

const TRANCHE_NOT_FOUND = 'Tranche not found';
const trancheId = z.uuid();

/** The Tranche's terms and its Account's opening date, locked for the edit. */
async function findTrancheForUpdate(
  db: Queryable,
  accountId: string,
): Promise<{ terms: TrancheTerms; openingDate: string | null }> {
  if (!trancheId.safeParse(accountId).success) throw new NotFoundError(TRANCHE_NOT_FOUND);
  const result = await db.query<TrancheTerms & { openingDate: string | null }>(
    `SELECT ${TRANCHE_COLUMNS}, a.opening_date AS "openingDate"
       FROM tranche tr JOIN account a ON a.id = tr.account_id
      WHERE tr.account_id = $1 FOR UPDATE OF tr`,
    [accountId],
  );
  const found = result.rows[0];
  if (!found) throw new NotFoundError(TRANCHE_NOT_FOUND);
  const { openingDate, ...terms } = found;
  return { terms, openingDate };
}

/**
 * Edits a Tranche's terms: its rate type, rate, start and Maturity dates, checked as when it was
 * added. Its opening balance and Transactions stay as they are, so its balance does not change;
 * its start date must stay on or before its opening date.
 */
export async function updateTrancheTerms(
  ctx: ServiceContext,
  accountId: string,
  input: TrancheTermsInput,
): Promise<TrancheTerms> {
  const values = parseInput(trancheTermsInput, input);
  return mutate(ctx, async ({ tx, history }) => {
    const before = await findTrancheForUpdate(tx, accountId);
    if (before.openingDate !== null && before.openingDate < values.startDate) {
      const message = `The start date must not be after the opening date (${before.openingDate})`;
      throw new ValidationError(message, { startDate: message });
    }
    const updated = await tx.query<TrancheTerms>(
      `UPDATE tranche AS tr
          SET rate_type = $2, rate_basis_points = $3, start_date = $4, maturity_date = $5
        WHERE account_id = $1
        RETURNING ${TRANCHE_COLUMNS}`,
      [accountId, values.rateType, values.rateBasisPoints, values.startDate, values.maturityDate],
    );
    const after = updated.rows[0]!;
    await history.record('tranche', accountId, snapshot(before.terms), snapshot(after));
    return after;
  });
}

interface Opening {
  amountMinor: number;
  date: string;
}

/**
 * The Tranche's opening balance. A loan Account that so far had only Balance snapshots is
 * converted (ADR-0042): its earliest snapshot becomes the opening balance on that date, and
 * the later ones stay as checks. Any other loan Account takes the opening balance given.
 */
async function resolveOpening(
  db: Queryable,
  values: z.output<typeof trancheInput>,
): Promise<Opening> {
  const earliest = await earliestSnapshotOfSnapshotOnly(db, values.accountId);
  if (earliest === null) {
    if (values.openingBalanceMinor === null) {
      throw new ValidationError('Opening balance is required', {
        openingBalanceMinor: 'Opening balance is required',
      });
    }
    return {
      amountMinor: values.openingBalanceMinor,
      date: values.openingDate ?? values.startDate,
    };
  }
  if (values.openingBalanceMinor !== null || values.openingDate !== null) {
    throw new ValidationError(
      `This loan's earliest Balance snapshot (${earliest.date}) is its opening balance: leave the opening balance and date blank`,
    );
  }
  if (earliest.date < values.startDate) {
    throw new ValidationError(
      `The start date must not be after this loan's earliest Balance snapshot (${earliest.date})`,
    );
  }
  if (earliest.amountMinor >= 0) {
    throw new ValidationError(
      `This loan's earliest Balance snapshot (${earliest.date}) must be negative to open the Tranche`,
    );
  }
  return earliest;
}

/** The earliest Balance snapshot of an Account with no Transactions; null otherwise. */
async function earliestSnapshotOfSnapshotOnly(
  db: Queryable,
  accountId: string,
): Promise<Opening | null> {
  if (await hasTransactions(db, accountId)) return null;
  const result = await db.query<Opening>(
    `SELECT balance_minor AS "amountMinor", date
     FROM balance_snapshot WHERE account_id = $1
     ORDER BY date LIMIT 1`,
    [accountId],
  );
  return result.rows[0] ?? null;
}

/** A loan Account that could become a Tranche. */
export interface TrancheCandidate {
  id: string;
  name: string;
  bankName: string;
  currency: string;
}

/** The active loan Accounts in no Mortgage yet, by Bank and name. */
export async function listTrancheCandidates(ctx: ServiceContext): Promise<TrancheCandidate[]> {
  const result = await ctx.db.query<TrancheCandidate>(
    `SELECT a.id, a.name, b.name AS "bankName", a.currency
     FROM account a
     JOIN bank b ON b.id = a.bank_id
     WHERE a.kind = 'loan' AND a.archived_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM tranche tr WHERE tr.account_id = a.id)
     ORDER BY lower(b.name), lower(a.name), a.id`,
  );
  return result.rows;
}

/** The Mortgage the Account is a Tranche of; null when it is not a Tranche. */
export async function findMortgageOfTranche(
  ctx: ServiceContext,
  accountId: string,
): Promise<Mortgage | null> {
  const result = await ctx.db.query<Mortgage>(
    `SELECT m.id, m.name FROM tranche tr JOIN mortgage m ON m.id = tr.mortgage_id
     WHERE tr.account_id = $1`,
    [accountId],
  );
  return result.rows[0] ?? null;
}

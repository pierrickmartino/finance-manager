import { refuseOpeningAfterTransactions, setOpeningBalance } from '../accounts';
import { mutate, type ServiceContext } from '../context';
import { ConflictError, NotFoundError, parseInput, ValidationError } from '../errors';
import type { HistorySnapshot } from '../history';
import { findMortgage, type Mortgage } from './mortgage';
import { trancheInput, type RateType, type TrancheInput } from './input';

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
    const openingDate = values.openingDate ?? values.startDate;
    await refuseOpeningAfterTransactions(tx, values.accountId, openingDate);
    await setOpeningBalance(scope, values.accountId, {
      amountMinor: values.openingBalanceMinor,
      date: openingDate,
    });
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

import { listAccounts } from '../accounts';
import { nativeBalancesAt } from '../accounts/balances';
import type { ServiceContext } from '../context';
import { loadRateTable } from '../fx';
import { getRealEstate, type OnDateInput, type RealEstateDetail } from '../real-estate';
import { balanceInChf, sumOrNull } from './chf';

/** A Mortgage secured on a Real Estate, with its Outstanding balance on the date. */
export interface SecuredMortgage {
  id: string;
  name: string;
  /** What it owes at the end of the date in CHF (negative); null when a balance has no rate. */
  outstandingBalanceMinor: number | null;
}

/**
 * A Real Estate read on a date: its value then, the Mortgages secured on it with their
 * Outstanding balances, its Equity and Loan-to-value, and every Valuation, newest first.
 */
export interface RealEstateSummary extends RealEstateDetail {
  /** The Mortgages naming it, by name. */
  mortgages: SecuredMortgage[];
  /** Its value less its Mortgages' Outstanding balances; null when one of them is unknown. */
  equityMinor: number | null;
  /**
   * Its Mortgages' Outstanding balance as a share of its value (0.75: 75%); null with no value
   * on the date, or when an Outstanding balance is unknown.
   */
  loanToValue: number | null;
}

/**
 * The Mortgages naming the Real Estate, by name, each with its Outstanding balance on `date`:
 * the CHF balance of each loan Account holding its Tranches, every Account read at once.
 */
async function loadSecuredMortgages(
  ctx: ServiceContext,
  realEstateId: string,
  date: string,
): Promise<SecuredMortgage[]> {
  const [result, accounts, rates] = await Promise.all([
    ctx.db.query<{ id: string; name: string; accountIds: string[] }>(
      `SELECT m.id, m.name,
              coalesce(array_agg(DISTINCT tr.account_id) FILTER (WHERE tr.account_id IS NOT NULL), '{}')
                AS "accountIds"
         FROM mortgage m
         LEFT JOIN tranche tr ON tr.mortgage_id = m.id
        WHERE m.real_estate_id = $1
        GROUP BY m.id
        ORDER BY lower(m.name), m.name, m.id`,
      [realEstateId],
    ),
    listAccounts(ctx),
    loadRateTable(ctx, { from: date, to: date }),
  ]);
  const loanAccountIds = new Set(result.rows.flatMap((row) => row.accountIds));
  const loanAccounts = accounts.filter((account) => loanAccountIds.has(account.id));
  const balances = await nativeBalancesAt(
    ctx.db,
    loanAccounts.map((account) => ({ account, date })),
  );
  const chfByAccount = new Map(
    loanAccounts.map((account, index) => [
      account.id,
      balanceInChf(rates, balances[index]!, account.currency, date),
    ]),
  );
  return result.rows.map(({ id, name, accountIds }) => ({
    id,
    name,
    outstandingBalanceMinor: sumOrNull(accountIds.map((accountId) => chfByAccount.get(accountId)!)),
  }));
}

/** Equity and Loan-to-value from the value and the Mortgages' Outstanding balances (negative). */
export function equityAndLoanToValue(
  valueMinor: number,
  mortgages: readonly Pick<SecuredMortgage, 'outstandingBalanceMinor'>[],
): Pick<RealEstateSummary, 'equityMinor' | 'loanToValue'> {
  const owedMinor = sumOrNull(mortgages.map((mortgage) => mortgage.outstandingBalanceMinor));
  if (owedMinor === null) return { equityMinor: null, loanToValue: null };
  return {
    equityMinor: valueMinor + owedMinor,
    // 0 - owed, not -owed: no Mortgage reads as 0, never -0.
    loanToValue: valueMinor === 0 ? null : (0 - owedMinor) / valueMinor,
  };
}

/** A Real Estate on a date with the Mortgages secured on it, its Equity and Loan-to-value. */
export async function getRealEstateSummary(
  ctx: ServiceContext,
  id: string,
  input: OnDateInput,
): Promise<RealEstateSummary> {
  const detail = await getRealEstate(ctx, id, input);
  const mortgages = await loadSecuredMortgages(ctx, id, detail.date);
  return { ...detail, mortgages, ...equityAndLoanToValue(detail.valueMinor, mortgages) };
}

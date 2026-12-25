import type { ServiceContext } from '../context';
import type { Mortgage } from '../mortgages';
import { sumInChf, type TaxTotal } from './amounts';
import type { TaxYearAmounts } from './year-amounts';

/** The Mortgage interest (GLOSSARY) booked in the Tax year for one Mortgage, over its Tranches. */
export interface MortgageInterestTotal extends Mortgage, TaxTotal {}

/** Totals Mortgage interest per Mortgage, by name, leaving out those with none. */
export function readMortgageInterest({ names, counted }: TaxYearAmounts): MortgageInterestTotal[] {
  return names.mortgages.flatMap(({ id, name }) => {
    const own = counted.byMortgage.get(id);
    return own ? [{ id, name, ...sumInChf(own) }] : [];
  });
}

export interface MortgageWithTranches extends Mortgage {
  trancheIds: string[];
}

/** Every Mortgage by name, with its Tranches, repaid ones too. */
export async function loadMortgagesWithTranches(
  ctx: ServiceContext,
): Promise<MortgageWithTranches[]> {
  const result = await ctx.db.query<MortgageWithTranches>(
    `SELECT m.id, m.name,
            coalesce(array_agg(tr.id::text) FILTER (WHERE tr.id IS NOT NULL), '{}') AS "trancheIds"
     FROM mortgage m
     LEFT JOIN tranche tr ON tr.mortgage_id = m.id
     GROUP BY m.id
     ORDER BY lower(m.name), m.id`,
  );
  return result.rows;
}

import type { ServiceContext } from '../context';
import type { Mortgage } from '../mortgages';
import { sumInChf, type TaxAmount } from './amounts';
import type { TaxTotal } from './breakdown';

/** The Mortgage interest (GLOSSARY) booked in the Tax year for one Mortgage, over its Tranches. */
export interface MortgageInterestTotal extends Mortgage, TaxTotal {}

/** Totals Mortgage interest per Mortgage, by name, leaving out those with none. */
export async function readMortgageInterest(
  ctx: ServiceContext,
  amounts: readonly TaxAmount[],
): Promise<MortgageInterestTotal[]> {
  const mortgages = await loadMortgagesWithTranches(ctx);
  return mortgages.flatMap(({ id, name, trancheIds }) => {
    const own = amountsForTranches(amounts, trancheIds);
    return own.length > 0 ? [{ id, name, ...sumInChf(own) }] : [];
  });
}

/** The amounts that pay interest for one of these Tranches. */
export function amountsForTranches(
  amounts: readonly TaxAmount[],
  trancheIds: readonly string[],
): TaxAmount[] {
  return amounts.filter(({ trancheId }) => trancheId !== null && trancheIds.includes(trancheId));
}

/** Every Mortgage by name, with its Tranches, repaid ones too. */
export async function loadMortgagesWithTranches(
  ctx: ServiceContext,
): Promise<(Mortgage & { trancheIds: string[] })[]> {
  const result = await ctx.db.query<Mortgage & { trancheIds: string[] }>(
    `SELECT m.id, m.name,
            coalesce(array_agg(tr.id::text) FILTER (WHERE tr.id IS NOT NULL), '{}') AS "trancheIds"
     FROM mortgage m
     LEFT JOIN tranche tr ON tr.mortgage_id = m.id
     GROUP BY m.id
     ORDER BY lower(m.name), m.id`,
  );
  return result.rows;
}

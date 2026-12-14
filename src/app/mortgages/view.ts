import { plural } from '@/lib/reporting/drill-summary';
import type { TrancheSummary } from '@/server/services/mortgages';

const MONTHS_PER_YEAR = 12;

/** Where the Mortgages pages live. */
export const MORTGAGES_PATH = '/mortgages';

export const mortgageHref = (id: string): string => `${MORTGAGES_PATH}/${id}`;

/**
 * A Tranche's time left on `date` until its Maturity date: years and months, "Under a month" in
 * its last month, "Matured" from its Maturity date on.
 */
export function timeLeftLabel(
  tranche: Pick<TrancheSummary, 'maturityDate' | 'monthsLeft'>,
  date: string,
): string {
  const { maturityDate, monthsLeft } = tranche;
  if (maturityDate === null || monthsLeft === null) return 'No Maturity date';
  if (maturityDate <= date) return 'Matured';
  if (monthsLeft === 0) return 'Under a month';
  const years = Math.floor(monthsLeft / MONTHS_PER_YEAR);
  const months = monthsLeft % MONTHS_PER_YEAR;
  const parts = [years > 0 && plural(years, 'year'), months > 0 && plural(months, 'month')];
  return parts.filter(Boolean).join(' ');
}

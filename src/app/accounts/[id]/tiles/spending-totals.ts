import type { LedgerSpendingLine } from '@/server/services/accounts/ledger-spending';

/** What an Account spent under one Category or Payee. */
export interface SpendingTotal {
  /** Tells it from every other total, a namesake included. */
  key: string;
  name: string;
  /** Net of its refunds: spending is below zero. */
  minor: number;
  /** Its lines, newest first. */
  lines: LedgerSpendingLine[];
}

/** The spending summed by key, the most spent first. */
function totalsBy(
  lines: readonly LedgerSpendingLine[],
  keyOf: (line: LedgerSpendingLine) => string,
  nameOf: (line: LedgerSpendingLine) => string,
): SpendingTotal[] {
  return [...Map.groupBy(lines, keyOf)]
    .map(([key, keyed]) => ({
      key,
      name: nameOf(keyed[0]!),
      minor: keyed.reduce((sum, line) => sum + line.amountMinor, 0),
      lines: keyed.toReversed(),
    }))
    .toSorted((a, b) => a.minor - b.minor);
}

/** By Category, Unclassified as one more; Categories sharing a name say their group too. */
export function categoryTotals(lines: readonly LedgerSpendingLine[]): SpendingTotal[] {
  const totals = totalsBy(
    lines,
    ({ categoryId }) => categoryId ?? 'unclassified',
    ({ categoryName }) => categoryName ?? 'Unclassified',
  );
  return totals.map((total) => {
    const groupName = total.lines[0]?.groupName;
    const hasNamesake = totals.some(({ key, name }) => key !== total.key && name === total.name);
    return hasNamesake && groupName ? { ...total, name: `${total.name} (${groupName})` } : total;
  });
}

/** By Payee, or the bank's description where there is none, as the Ledger names its rows. */
export function payeeTotals(lines: readonly LedgerSpendingLine[]): SpendingTotal[] {
  const nameOf = ({ name }: LedgerSpendingLine) => name || '(no description)';
  return totalsBy(lines, nameOf, nameOf);
}

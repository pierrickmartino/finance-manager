import { dayInWords } from '@/lib/analytics/period';
import type {
  LedgerClassification,
  LedgerMode,
  LedgerMonth,
  LedgerRow,
} from '@/server/services/accounts/ledger';

/** A Ledger row's classification in words: "Groceries", "Split (3)", "Transfer · to Savings". */
export function classificationText(classification: LedgerClassification): string {
  switch (classification.kind) {
    case 'category':
      return classification.name;
    case 'split':
      return `Split (${classification.lineCount})`;
    case 'transfer':
      return `Transfer · ${classification.direction} ${classification.accountName}`;
    case 'unclassified':
      return 'Unclassified';
  }
}

/**
 * What sets a partial month apart beside its name (GLOSSARY: Period): where a first month
 * starting after the 1st starts ("from 12 Sep"), and "to date" for a last month ending today.
 * Null for a whole month.
 */
export function monthNote(
  month: Pick<LedgerMonth, 'period' | 'isPartialStart' | 'isToDate'>,
): string | null {
  const notes = [
    month.isPartialStart ? `from ${dayInWords(month.period.from)}` : null,
    month.isToDate ? 'to date' : null,
  ].filter((note) => note !== null);
  return notes.length > 0 ? notes.join(', ') : null;
}

/**
 * Whether the Ledger has money in and money out to show: only Transactions move money. A
 * snapshot-only Ledger's changes move its balance, not money in or out, so its Period and months
 * show balances alone.
 */
export function showsMoneyInOut(mode: LedgerMode): boolean {
  return mode === 'transactions';
}

/** A month of the Ledger as shown: a month with rows, or a run of months without any, folded. */
export type LedgerMonthGroup =
  { kind: 'month'; month: LedgerMonth } | { kind: 'quiet'; first: LedgerMonth; last: LedgerMonth };

/**
 * The Ledger's months, each run of months without rows folded into one quiet group, so a long
 * Period with little data reads as its data, not as a column of zeros.
 */
export function foldQuietMonths(months: readonly LedgerMonth[]): LedgerMonthGroup[] {
  return months.reduce<LedgerMonthGroup[]>((groups, month) => {
    if (month.rows.length > 0) return [...groups, { kind: 'month', month }];
    const previous = groups.at(-1);
    if (previous?.kind === 'quiet') {
      return [...groups.slice(0, -1), { ...previous, last: month }];
    }
    return [...groups, { kind: 'quiet', first: month, last: month }];
  }, []);
}

/**
 * The Account's opening balance when it opens within the rows (its `accountOpening` row), else
 * null. It counts in the balance, not as money in, so the summary shows it as its own figure.
 */
export function accountOpeningMinor(rows: readonly LedgerRow[]): number | null {
  const opening = rows.find((row) => row.kind === 'accountOpening');
  return opening ? opening.amountMinor : null;
}

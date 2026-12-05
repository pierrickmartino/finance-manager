import { dayInWords } from '@/lib/analytics/period';
import type {
  LedgerClassification,
  LedgerMode,
  LedgerMonth,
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

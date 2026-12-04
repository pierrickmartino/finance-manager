import type { LedgerClassification } from '@/server/services/accounts/ledger';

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

/** Transfer and Unclassified stand out, as in the Transactions list; other kinds stay plain. */
export function classificationClass({ kind }: LedgerClassification): string {
  if (kind === 'transfer') return 'text-info';
  return kind === 'unclassified' ? 'text-warning' : '';
}

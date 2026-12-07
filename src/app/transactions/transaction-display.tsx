import { bankNameSource, readableBankName } from '@/lib/transactions/bank-name';
import type { TransactionListItem } from '@/server/services/transactions';

type Named = Pick<
  TransactionListItem,
  'payee' | 'counterpartyName' | 'rawDescription' | 'isManual'
>;

/**
 * The name a Transaction goes by: its Payee; else, for an imported one, the bank's text made
 * readable (`readableBankName`); else, for a Manual transaction, its text as typed.
 */
export function transactionName(transaction: Named): string {
  if (transaction.payee) return transaction.payee.name;
  const text = bankText(transaction);
  if (!text) return '(no description)';
  return transaction.isManual ? text : readableBankName(text);
}

/** The bank's text a Transaction without a Payee is named from, as the bank wrote it. */
export function bankText({
  counterpartyName,
  rawDescription,
}: Pick<TransactionListItem, 'counterpartyName' | 'rawDescription'>): string {
  return bankNameSource(counterpartyName, rawDescription);
}

/** What decides whether the list can hold more than one Account. */
export interface AccountScope {
  /** How many Accounts exist. */
  accountCount: number;
  /** The list's Account filter: an Account's id, or '' for every Account. */
  accountFilter: string;
}

/**
 * Whether rows name their Account: only when the list can hold more than one, so neither when
 * exactly one Account exists nor when the Account filter names one.
 */
export function isAccountNameShown({ accountCount, accountFilter }: AccountScope): boolean {
  return accountCount > 1 && accountFilter === '';
}

/**
 * The raw bank description a row shows after its Category: only when the row is named by its
 * Payee, since a row without one already goes by the bank's text. Null when there is none.
 */
export function rowDescription({
  payee,
  rawDescription,
}: Pick<TransactionListItem, 'payee' | 'rawDescription'>): string | null {
  if (!payee) return null;
  const text = rawDescription.trim();
  return text === '' ? null : text;
}

/** Income stands out; expenses stay neutral (they are most rows). */
export function amountClass(amountMinor: number): string {
  return amountMinor > 0 ? 'text-positive' : '';
}

type Classified = Pick<TransactionListItem, 'transferId' | 'category' | 'splitLines'>;

/** "Split (3)" for a split Transaction (ADR-0004); null when it is not split. */
export function splitLabel({ splitLines }: Pick<TransactionListItem, 'splitLines'>): string | null {
  return splitLines.length > 0 ? `Split (${splitLines.length})` : null;
}

/** The badge of a split Transaction with at least one Transfer line (ADR-0005). */
export const PARTLY_TRANSFER = 'Partly Transfer';

/** A Split line as far as its Transfer goes: the Transfer it is a side of, if any. */
export interface TransferSideLine {
  transferId: string | null;
}

/** What tells whether a Transaction is partly a Transfer: its Split lines. */
export interface WithSplitLines {
  splitLines: readonly TransferSideLine[];
}

/** Whether a Split line of the Transaction is a Transfer side. */
export function isPartlyTransfer({ splitLines }: WithSplitLines): boolean {
  return splitLines.some((line) => line.transferId !== null);
}

/** How a Transaction is classified, first match wins: Transfer, Split, Category, else none. */
export type ClassificationKind = 'transfer' | 'split' | 'category' | 'unclassified';

export function classificationKind(transaction: Classified): ClassificationKind {
  if (transaction.transferId) return 'transfer';
  if (transaction.splitLines.length > 0) return 'split';
  return transaction.category ? 'category' : 'unclassified';
}

/** "Groceries", "Transfer", "Split (n)" or "Unclassified" as plain text. */
export function categoryText(transaction: Classified): string {
  switch (classificationKind(transaction)) {
    case 'transfer':
      return 'Transfer';
    case 'split':
      return splitLabel(transaction) ?? 'Split';
    case 'category':
      return transaction.category?.name ?? 'Unclassified';
    case 'unclassified':
      return 'Unclassified';
  }
}

/** Colours that make Transfer and Unclassified stand out; other kinds stay plain. */
const KIND_CLASS: Partial<Record<ClassificationKind, string>> = {
  transfer: 'text-info',
  unclassified: 'text-warning',
};

/**
 * The colour of a classification's words, in the Transactions list and the Ledger alike:
 * Transfer and Unclassified stand out; other kinds stay plain ('').
 */
export function classificationKindClass(kind: ClassificationKind): string {
  return KIND_CLASS[kind] ?? '';
}

/**
 * "Groceries", "Transfer", "Split (n)" or "Unclassified", coloured so Transfer and Unclassified
 * stand out, with a "Partly Transfer" badge on a split Transaction with a Transfer line.
 */
export function CategoryLabel({ transaction }: { transaction: TransactionListItem }) {
  const className = classificationKindClass(classificationKind(transaction));
  const text = categoryText(transaction);
  const label = className ? <span className={className}>{text}</span> : <>{text}</>;
  if (!isPartlyTransfer(transaction)) return label;
  return (
    <>
      {label}{' '}
      <span className="rounded-md bg-info-tint px-2 py-0.5 text-xs whitespace-nowrap text-info">
        {PARTLY_TRANSFER}
      </span>
    </>
  );
}

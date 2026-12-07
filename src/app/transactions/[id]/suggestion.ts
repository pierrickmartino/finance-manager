import type { ClassificationSuggestion } from '@/server/services/transactions';

/** What the Classification form offers to fill in with one click (F13). */
export interface OfferedSuggestion {
  /** A Payee for a Transaction that has none; null to leave the Payee alone. */
  payeeName: string | null;
  /** A Category for one that has none; null to leave it alone. */
  category: { id: string; name: string } | null;
  /** Where it comes from: look-alike Transactions, or the bank's own name for it. */
  source: 'history' | 'bank';
}

interface OfferInput {
  /** What look-alike Transactions were given; null when not looked up. */
  suggestion: ClassificationSuggestion | null;
  hasPayee: boolean;
  hasCategory: boolean;
  isSplit: boolean;
  /** The Transaction's readable name from its bank text (`transactionName`). */
  readableName: string;
  payeeNames: readonly string[];
}

/** The name the list gives a Transaction whose bank text is blank: no Payee to make of it. */
const NO_NAME = '(no description)';

/**
 * What to offer: the Payee and Category look-alikes were most often given, only for what is
 * still missing (a split Transaction's Categories are its lines'). Without a look-alike Payee,
 * the bank's readable name, written as an existing Payee is when one matches it. Null when
 * there is nothing to offer.
 */
export function offeredSuggestion({
  suggestion,
  hasPayee,
  hasCategory,
  isSplit,
  readableName,
  payeeNames,
}: OfferInput): OfferedSuggestion | null {
  const category = hasCategory || isSplit ? null : (suggestion?.category ?? null);
  const fromHistory = hasPayee ? null : (suggestion?.payeeName ?? null);
  const canUseName = !hasPayee && readableName.trim() !== '' && readableName !== NO_NAME;
  const fromBank =
    fromHistory === null && canUseName
      ? (payeeNames.find((name) => name.toLowerCase() === readableName.toLowerCase()) ??
        readableName)
      : null;
  const payeeName = fromHistory ?? fromBank;
  if (payeeName === null && category === null) return null;
  return {
    payeeName,
    category,
    source: fromBank !== null && category === null ? 'bank' : 'history',
  };
}

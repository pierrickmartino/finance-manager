import { daysBetween } from '@/lib/dates';
import type { Queryable } from '@/server/db/client';
import { ValidationError } from '../errors';
import { beforeOpeningRefusal } from '../transactions/manual';
import { SELECT_TRANSACTION, TRANSACTION_ORDER, type Transaction } from '../transactions/model';
import type { ParsedEntry } from './parsers';

/**
 * Manual matches (ADR-0049): the Manual transactions a file's row may be, and the user's choice
 * to link the row to one, add it as new or skip it.
 */

/** Typed dates are often a day or so off, so a match may be this many days from the row. */
export const MANUAL_MATCH_MAX_DAYS = 5;

/** The choice for one row: link it to that Manual transaction, add it as new, or skip it. */
export type ManualMatchDecision = { link: string } | 'add' | 'skip';
/** The user's choice per row with Manual matches, keyed by the row's Fingerprint. */
export type ManualMatchDecisions = Readonly<Record<string, ManualMatchDecision>>;

/**
 * Per entry, the Account's Manual transactions with its exact amount and a date within
 * MANUAL_MATCH_MAX_DAYS, nearest date first.
 */
export async function findManualMatches(
  db: Queryable,
  accountId: string,
  entries: readonly ParsedEntry[],
): Promise<Transaction[][]> {
  if (entries.length === 0) return [];
  const result = await db.query<Transaction>(
    `${SELECT_TRANSACTION}
     WHERE t.account_id = $1 AND t.is_manual AND t.amount_minor = ANY($2::bigint[])
     ORDER BY ${TRANSACTION_ORDER}`,
    [accountId, entries.map((entry) => entry.amountMinor)],
  );
  const byAmount = Map.groupBy(result.rows, (transaction) => transaction.amountMinor);
  return entries.map((entry) => {
    const distance = (transaction: Transaction): number =>
      Math.abs(daysBetween(entry.bookingDate, transaction.bookingDate));
    return (byAmount.get(entry.amountMinor) ?? [])
      .filter((transaction) => distance(transaction) <= MANUAL_MATCH_MAX_DAYS)
      .toSorted((a, b) => distance(a) - distance(b));
  });
}

/** An entry and the Manual transaction the user links it to. */
export interface ChosenLink<Entry> {
  entry: Entry;
  transaction: Transaction;
}

/** What `resolveLinks` needs of an entry. */
interface MatchedEntry {
  fingerprint: string;
  bookingDate: string;
  manualMatches: readonly Transaction[];
}

/**
 * The links the user chose, checked against the entries' current Manual matches. Refused: a
 * Manual transaction that is gone or no longer matches its row, one chosen for two rows, and a
 * row dated before the Account's opening balance, which already includes it.
 */
export function resolveLinks<Entry extends MatchedEntry>(
  entries: readonly Entry[],
  decisions: ManualMatchDecisions,
  account: { openingDate: string | null },
): ChosenLink<Entry>[] {
  const links = entries.flatMap((entry): ChosenLink<Entry>[] => {
    const decision = decisions[entry.fingerprint];
    if (typeof decision !== 'object') return [];
    const transaction = entry.manualMatches.find((match) => match.id === decision.link);
    if (!transaction) {
      throw new ValidationError(
        `The Manual transaction chosen for the row of ${entry.bookingDate} is gone or no longer matches it. Reload the page and choose again`,
      );
    }
    const refusal = beforeOpeningRefusal(account, entry.bookingDate);
    if (refusal) {
      throw new ValidationError(`The row of ${entry.bookingDate} can't be linked. ${refusal}`);
    }
    return [{ entry, transaction }];
  });
  const rows = Map.groupBy(links, (link) => link.transaction.id);
  const shared = links.find((link) => rows.get(link.transaction.id)!.length > 1);
  if (shared) {
    throw new ValidationError(
      `The Manual transaction of ${shared.transaction.bookingDate} is linked to more than one row. Link it to one row only`,
    );
  }
  return links;
}
